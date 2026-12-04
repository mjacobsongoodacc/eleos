/**
 * Eleos as the "Custom LLM" behind a Vapi assistant, so a free Vapi phone number can run the call.
 *
 *   caller -> Vapi number -> Vapi speech-to-text -> POST /vapi/chat/completions (OpenAI format)
 *          -> PhoneSession decides what to say -> SSE text back -> Vapi voice -> caller
 *
 * Vapi sends the whole conversation every turn. We keep one PhoneSession per call (by call id) and
 * feed it only the newest caller message. If the call id is missing or the server restarted, the
 * session is rebuilt by replaying the caller's earlier messages (questions are not re-asked).
 *
 * Vapi has no keypad or language switch on this setup, so the session runs voice-only, in English.
 * Hang-ups come from the assistant's endCallPhrases; transfers from Vapi's transferCall tool.
 */
import { Hono, type Context } from "hono";
import { timingSafeEqual } from "node:crypto";
import { streamSSE } from "hono/streaming";
import { formSpec } from "../spec/form-1mb.js";
import { handleChat } from "../chat/handler.js";
import { PhoneSession, type ChatFn, type Output } from "./session.js";

export const vapiConfig = {
  /** The API key you give Vapi under Integrations > Custom LLM. Vapi sends it as "Authorization: Bearer ...". */
  secret: process.env.VAPI_LLM_SECRET || "",
  allowUnsigned: process.env.PHONE_ALLOW_UNSIGNED === "true",
  maxCalls: Number(process.env.PHONE_MAX_CALLS || 5),
};

export const VAPI_FEATURES = { keypad: false, spanish: false };

/** Sentences that make Vapi hang up when the assistant says them (assistant.endCallPhrases). Keep in sync with phrases.ts. */
export const VAPI_END_CALL_PHRASES = [
  "Thank you for calling Eleos",
  "so I'll hang up now",
  "reached the time limit for one call",
  "lost track of this call",
];

type Msg = { role: string; content?: unknown };
type VapiCall = { session: PhoneSession; lastSeen: number; userTurns: number };

const textOf = (m: Msg) =>
  typeof m.content === "string" ? m.content : Array.isArray(m.content) ? m.content.map((p: any) => p?.text ?? "").join(" ") : "";

function safeEqual(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function vapiRoutes(opts: { chat?: ChatFn; config?: typeof vapiConfig } = {}) {
  const cfg = opts.config ?? vapiConfig;
  const calls = new Map<string, VapiCall>();
  const vapi = new Hono();

  const sweep = setInterval(() => {
    const stale = Date.now() - 15 * 60_000;
    for (const [id, c] of calls) if (c.lastSeen < stale) calls.delete(id);
  }, 60_000);
  sweep.unref?.();

  async function completions(c: Context) {
    if (!cfg.allowUnsigned) {
      if (!cfg.secret) return c.json({ error: "Set VAPI_LLM_SECRET" }, 503);
      const auth = c.req.header("Authorization") ?? "";
      if (!safeEqual(auth, `Bearer ${cfg.secret}`)) return c.json({ error: "unauthorized" }, 401);
    }
    const body = (await c.req.json().catch(() => null)) as Record<string, any> | null;
    if (!body || !Array.isArray(body.messages)) return c.json({ error: "messages required" }, 400);

    const userMsgs = (body.messages as Msg[]).filter((m) => m.role === "user").map(textOf);
    const callId: string | undefined = body.call?.id ?? body.metadata?.callId ?? body.callId;

    let call = callId ? calls.get(callId) : undefined;
    if (!call || call.userTurns !== userMsgs.length - 1) {
      // New call, unknown call, or turns out of step (server restarted): rebuild from the caller's words.
      if (!call && calls.size >= cfg.maxCalls) return reply(c, body, { text: "Sorry, all of our lines are busy right now. Please call back in a few minutes. Thank you for calling Eleos." });
      call = { session: await replay(userMsgs.slice(0, -1), opts.chat), lastSeen: Date.now(), userTurns: Math.max(0, userMsgs.length - 1) };
      if (callId) calls.set(callId, call);
    }
    call.lastSeen = Date.now();

    let out: Output[] = [];
    const last = userMsgs.at(-1);
    if (last !== undefined) {
      call.userTurns = userMsgs.length;
      out = await call.session.onSpeech(last);
    }
    const text = out.filter((o) => o.type === "say").map((o) => (o as { text: string }).text).join(" ");
    const end = out.find((o) => o.type === "end") as { type: "end"; transfer?: string } | undefined;
    if (end && callId) calls.delete(callId);
    // Nothing to say (e.g. an empty transcript): a single space keeps Vapi from speaking a canned error.
    return reply(c, body, { text: text || " ", transfer: end?.transfer });
  }

  // Vapi may call the configured URL as-is or with /chat/completions appended; serve both.
  vapi.post("/chat/completions", completions);
  vapi.post("/", completions);
  return vapi;
}

/** Rebuild a call's state from what the caller said so far. Questions get a silent stand-in: only state matters. */
async function replay(userMsgs: string[], chat?: ChatFn): Promise<PhoneSession> {
  const silent: ChatFn = async (_spec, req) => ({
    reply: "",
    actions: [],
    privacy: { masked: false, kinds: [], notice: null },
    userMessage: "",
    fieldId: req.fieldId ?? null,
    degraded: false,
    rejected: [],
    addedByCode: [],
  });
  const s = new PhoneSession(formSpec, silent, VAPI_FEATURES);
  for (const m of userMsgs) await s.onSpeech(m);
  s.useChat(chat ?? handleChat);
  return s;
}

/** OpenAI chat.completion, streamed (SSE) when Vapi asks for a stream, which it normally does. */
function reply(c: Context, body: Record<string, any>, r: { text: string; transfer?: string }) {
  const id = `chatcmpl-eleos-${Date.now()}`;
  const created = Math.floor(Date.now() / 1000);
  const model = typeof body.model === "string" ? body.model : "eleos";
  const toolCalls = r.transfer
    ? [{ index: 0, id: `call_${Date.now()}`, type: "function", function: { name: "transferCall", arguments: JSON.stringify({ destination: r.transfer }) } }]
    : undefined;
  const finish = toolCalls ? "tool_calls" : "stop";

  if (body.stream === false) {
    return c.json({
      id, object: "chat.completion", created, model,
      choices: [{ index: 0, message: { role: "assistant", content: r.text, ...(toolCalls ? { tool_calls: toolCalls.map(({ index, ...t }) => t) } : {}) }, finish_reason: finish }],
    });
  }
  return streamSSE(c, async (stream) => {
    const chunk = (delta: object, finish_reason: string | null) =>
      stream.writeSSE({ data: JSON.stringify({ id, object: "chat.completion.chunk", created, model, choices: [{ index: 0, delta, finish_reason }] }) });
    await chunk({ role: "assistant", content: r.text }, null);
    if (toolCalls) await chunk({ tool_calls: toolCalls }, null);
    await chunk({}, finish);
    await stream.writeSSE({ data: "[DONE]" });
  });
}
