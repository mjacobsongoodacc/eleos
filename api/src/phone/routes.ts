/**
 * The call-in line, on Twilio ConversationRelay.
 *
 *   caller -> Twilio number -> POST /phone/incoming  (we answer with TwiML: connect to our WebSocket)
 *          -> Twilio speech-to-text -> WS /phone/relay (words in, text out; PhoneSession decides what to say)
 *          -> Twilio text-to-speech -> caller
 *   end of session -> POST /phone/after (hang up, or transfer to LaSHIP)
 *
 * Needs a long-running Node server (WebSockets), so it's served by src/dev.ts (npm start), not Vercel.
 * Logs carry no call content and no caller numbers: only counts and timings.
 */
import { Hono, type Context } from "hono";
import type { UpgradeWebSocket } from "hono/ws";
import type { WebSocket } from "ws";
import { SPECS } from "../spec/index.js";
import { PHRASES } from "./phrases.js";
import { PhoneSession, TRANSFER_NUMBERS, type ChatFn, type Output } from "./session.js";
import {
  connectTwiml,
  dialTwiml,
  finalTwiml,
  gatherTwiml,
  GATHER_TIMEOUT_S,
  hangupTwiml,
  phoneConfig,
  relayToken,
  sayAndHangupTwiml,
  validTwilioSignature,
  verifyRelayToken,
} from "./twilio.js";

/** Silence before a nudge, and how many nudges before hanging up. Writing an address takes a while. */
const IDLE_S = Number(process.env.PHONE_IDLE_SECONDS || 90);
const IDLE_MS = IDLE_S * 1000;
/** Rough speaking rate, to let a goodbye finish before the call ends. */
const speakMs = (text: string) => Math.min(15_000, 600 + text.length * 70);

let relayCalls = 0;
export const phoneStats = () => ({ relayCalls });

type Opts = { chat?: ChatFn; config?: typeof phoneConfig };

export function phoneRoutes(upgradeWebSocket: UpgradeWebSocket<WebSocket>, opts: Opts = {}) {
  const cfg = opts.config ?? phoneConfig;
  const secret = cfg.authToken || (cfg.allowUnsigned ? "local-dev-only" : "");
  const phone = new Hono();

  /** Twilio posts form-encoded params; check they're really from Twilio before doing anything. */
  async function twilioParams(c: Context): Promise<Record<string, string> | null> {
    const body = await c.req.parseBody();
    const params = Object.fromEntries(Object.entries(body).filter(([, v]) => typeof v === "string")) as Record<string, string>;
    if (cfg.allowUnsigned) return params;
    const url = `${publicUrl(c)}${new URL(c.req.url).pathname}${new URL(c.req.url).search}`;
    return validTwilioSignature(cfg.authToken, url, params, c.req.header("X-Twilio-Signature")) ? params : null;
  }

  /** The URL Twilio called. Behind Railway/ngrok the request URL is internal, so prefer the configured one. */
  function publicUrl(c: Context): string {
    if (cfg.publicUrl) return cfg.publicUrl;
    const proto = c.req.header("X-Forwarded-Proto") ?? new URL(c.req.url).protocol.replace(":", "");
    const host = c.req.header("X-Forwarded-Host") ?? c.req.header("Host") ?? new URL(c.req.url).host;
    return `${proto}://${host}`;
  }

  const twiml = (c: Context, body: string, status: 200 | 403 = 200) => c.body(body, status, { "Content-Type": "text/xml" });

  // ---------- Basic mode: plain <Gather>/<Say> over HTTP, one request per turn ----------
  // For Twilio accounts that can't turn on ConversationRelay (trials can't accept the AI/ML addendum).
  // Same PhoneSession, same model; only the audio path differs. Sessions live in memory, keyed by CallSid.
  type BasicCall = { session: PhoneSession; startedAt: number; lastSeen: number; empties: number; turns: number };
  const basicCalls = new Map<string, BasicCall>();
  const activeCalls = () => relayCalls + basicCalls.size;
  // A finished call stops posting; Gather's timeout keeps a live (silent) one posting every 30 s.
  const sweep = setInterval(() => {
    const stale = Date.now() - (GATHER_TIMEOUT_S + 90) * 1000;
    for (const [sid, call] of basicCalls) if (call.lastSeen < stale) endBasic(sid, call);
  }, 60_000);
  sweep.unref?.();

  function endBasic(sid: string, call: BasicCall) {
    if (!basicCalls.delete(sid)) return;
    const mins = ((Date.now() - call.startedAt) / 60_000).toFixed(1);
    console.log(`[phone] basic call ended after ${mins} min, ${call.turns} turns (${activeCalls()} active)`);
  }

  /** PhoneSession outputs -> TwiML for the next turn. */
  function basicTwiml(c: Context, sid: string, call: BasicCall, out: Output[]): string {
    const texts = out.filter((o) => o.type === "say").map((o) => (o as { text: string }).text);
    const lang = call.session.lang;
    const voice = lang === "es" ? cfg.basicVoiceEs : cfg.basicVoice;
    const end = out.find((o) => o.type === "end") as { type: "end"; transfer?: string } | undefined;
    if (end) {
      endBasic(sid, call);
      return finalTwiml({ texts, lang, voice, transfer: end.transfer && TRANSFER_NUMBERS.has(end.transfer) ? end.transfer : undefined });
    }
    return gatherTwiml({ action: `${publicUrl(c)}/phone/basic/turn`, texts, lang, voice });
  }

  phone.post("/basic", async (c) => {
    if (!secret) return c.text("Phone line not configured: set TWILIO_AUTH_TOKEN", 503);
    const params = await twilioParams(c);
    if (!params) return twiml(c, hangupTwiml(), 403);
    const sid = params.CallSid;
    if (!sid) return twiml(c, hangupTwiml());
    if (activeCalls() >= cfg.maxCalls && !basicCalls.has(sid)) return twiml(c, sayAndHangupTwiml(PHRASES.en.busy));
    const now = Date.now();
    const call: BasicCall = { session: new PhoneSession(SPECS, opts.chat), startedAt: now, lastSeen: now, empties: 0, turns: 0 };
    basicCalls.set(sid, call);
    console.log(`[phone] basic call started (${activeCalls()} active)`);
    return twiml(c, basicTwiml(c, sid, call, [{ type: "say", text: PhoneSession.greeting() }]));
  });

  phone.post("/basic/turn", async (c) => {
    const params = await twilioParams(c);
    if (!params) return twiml(c, hangupTwiml(), 403);
    const sid = params.CallSid ?? "";
    const call = basicCalls.get(sid);
    if (!call) return twiml(c, sayAndHangupTwiml(PHRASES.en.lostCall));
    call.lastSeen = Date.now();
    const s = call.session;

    let out: Output[];
    if (Date.now() - call.startedAt > cfg.maxMinutes * 60_000) {
      out = s.onTimeLimit();
    } else if (params.Digits) {
      call.empties = 0;
      call.turns++;
      out = await s.onDtmf(params.Digits.slice(0, 1));
    } else if (params.SpeechResult?.trim()) {
      call.empties = 0;
      call.turns++;
      out = await s.onSpeech(params.SpeechResult);
    } else {
      // Silence. Gather gives up every 30 s; nudge every 90 s, like the relay line, and hang up after the third nudge.
      call.empties++;
      const every = Math.max(1, Math.round(IDLE_S / GATHER_TIMEOUT_S));
      out = call.empties % every === 0 ? s.onIdle(call.empties / every) : [];
    }
    return twiml(c, basicTwiml(c, sid, call, out));
  });

  phone.post("/incoming", async (c) => {
    if (!secret) return c.text("Phone line not configured: set TWILIO_AUTH_TOKEN", 503);
    const params = await twilioParams(c);
    if (!params) return twiml(c, hangupTwiml(), 403);
    if (!params.CallSid) return twiml(c, hangupTwiml());
    if (activeCalls() >= cfg.maxCalls) return twiml(c, sayAndHangupTwiml(PHRASES.en.busy));
    return twiml(c, connectTwiml({ publicUrl: publicUrl(c), token: relayToken(secret, params.CallSid), greeting: PhoneSession.greeting() }));
  });

  /** ConversationRelay ended. HandoffData is what our session sent with "end". */
  phone.post("/after", async (c) => {
    const params = await twilioParams(c);
    if (!params) return twiml(c, hangupTwiml(), 403);
    let transfer: unknown;
    try {
      transfer = JSON.parse(params.HandoffData ?? "{}").transfer;
    } catch {
      transfer = undefined;
    }
    // Only ever dial the one counselor number the session is allowed to transfer to.
    return twiml(c, typeof transfer === "string" && TRANSFER_NUMBERS.has(transfer) ? dialTwiml(transfer) : hangupTwiml());
  });

  phone.get(
    "/relay",
    upgradeWebSocket((c) => {
      const tokenCallSid = secret ? verifyRelayToken(secret, c.req.query("t")) : null;
      let session: PhoneSession | null = null;
      let queue: Promise<void> = Promise.resolve();
      let idleTimer: NodeJS.Timeout | undefined;
      let limitTimer: NodeJS.Timeout | undefined;
      let idleCount = 0;
      let counted = false;
      let ended = false;
      let startedAt = 0;
      const turns = { speech: 0, dtmf: 0 };

      return {
        onOpen(_evt, ws) {
          if (!tokenCallSid) ws.close(1008, "unauthorized");
        },
        onMessage(evt, ws) {
          if (!tokenCallSid || ended) return;
          let msg: Record<string, unknown>;
          try {
            msg = JSON.parse(String(evt.data));
          } catch {
            return;
          }

          const send = (out: Output[]) => {
            for (const o of out) {
              if (ended) return;
              if (o.type === "say") {
                ws.send(JSON.stringify({ type: "text", token: o.text, last: true }));
                armIdle(o.text);
              } else if (o.type === "language") {
                ws.send(JSON.stringify({ type: "language", ttsLanguage: "es-US", transcriptionLanguage: "es-US" }));
              } else if (o.type === "end") {
                ended = true;
                clearTimeout(idleTimer);
                clearTimeout(limitTimer);
                const last = out.filter((x) => x.type === "say").at(-1);
                const handoffData = JSON.stringify(o.transfer ? { transfer: o.transfer } : {});
                // Let the last sentence finish playing before the session ends.
                setTimeout(() => ws.send(JSON.stringify({ type: "end", handoffData })), last?.type === "say" ? speakMs(last.text) : 0);
              }
            }
          };
          const run = (fn: () => Promise<Output[]> | Output[]) => {
            queue = queue.then(async () => send(await fn())).catch((err) => console.error("[phone] turn failed:", (err as Error)?.name));
          };
          const armIdle = (spoken: string) => {
            clearTimeout(idleTimer);
            idleTimer = setTimeout(() => {
              idleCount++;
              run(() => session!.onIdle(idleCount));
            }, speakMs(spoken) + IDLE_MS);
          };

          switch (msg.type) {
            case "setup":
              // The socket must belong to the call the token was issued for.
              if (msg.callSid !== tokenCallSid || session) {
                ws.close(1008, "unauthorized");
                return;
              }
              session = new PhoneSession(SPECS, opts.chat);
              relayCalls++;
              counted = true;
              startedAt = Date.now();
              armIdle(PhoneSession.greeting());
              limitTimer = setTimeout(() => run(() => session!.onTimeLimit()), cfg.maxMinutes * 60_000);
              console.log(`[phone] call started (${activeCalls()} active)`);
              return;
            case "prompt":
              if (!session || typeof msg.voicePrompt !== "string") return;
              idleCount = 0;
              clearTimeout(idleTimer);
              turns.speech++;
              run(() => session!.onSpeech(msg.voicePrompt as string));
              return;
            case "dtmf":
              if (!session || typeof msg.digit !== "string") return;
              idleCount = 0;
              clearTimeout(idleTimer);
              turns.dtmf++;
              run(() => session!.onDtmf(msg.digit as string));
              return;
            case "error":
              // The description can quote what was said, so log only that an error happened.
              console.error("[phone] ConversationRelay error");
              return;
            default:
              return; // interrupt, info: nothing to do
          }
        },
        onClose() {
          clearTimeout(idleTimer);
          clearTimeout(limitTimer);
          if (counted) {
            relayCalls--;
            counted = false;
            const mins = ((Date.now() - startedAt) / 60_000).toFixed(1);
            console.log(`[phone] call ended after ${mins} min, ${turns.speech} spoken turns, ${turns.dtmf} key presses (${activeCalls()} active)`);
          }
        },
      };
    }),
  );

  return phone;
}
