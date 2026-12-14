import { Hono } from "hono";
import { cors } from "hono/cors";
import { z } from "zod";
import { config } from "./config.js";
import { getSpec, SPECS } from "./spec/index.js";
import { report, sanitizeProgress, stripClientOnly } from "./spec/engine.js";
import { filterText } from "./privacy/filter.js";
import { ChatRequest, describeError, handleChat, HttpError } from "./chat/handler.js";
import { transcribe } from "./model/client.js";
import { contactsFor, counselors } from "./data/counselors.js";
import { languageCode } from "./chat/language.js";
import { localizeNotice } from "./chat/localize.js";
import { fillRoutes } from "./fill/routes.js";

export const app = new Hono().basePath("/api");

app.use("*", cors({ origin: (origin) => (config.corsOrigins.includes("*") || config.corsOrigins.includes(origin) ? origin : null) }));

// No request logging of bodies anywhere: chat text never hits our logs.
app.onError((err, c) => {
  if (err instanceof HttpError) return c.json({ error: err.message }, err.status);
  if (err instanceof z.ZodError) return c.json({ error: "Invalid request", issues: err.issues }, 400);
  // JSON.parse messages quote the body ("... "my ssn is ..." is not valid JSON"), so never log them.
  if (err instanceof SyntaxError) return c.json({ error: "Invalid JSON" }, 400);
  console.error("[api]", describeError(err));
  return c.json({ error: "Server error" }, 500);
});

app.get("/health", (c) =>
  c.json({ ok: true, provider: config.provider, model: config.model, stt: config.sttModel, mock: config.provider === "mock" }),
);

/** ?form=la-bhsf-1a for the full Medicaid application; no form = the Medicare Savings Program form. */
app.get("/spec", (c) => c.json(getSpec(c.req.query("form"))));

/** The forms on offer, for a form picker. */
app.get("/specs", (c) => c.json(SPECS.map((s) => ({ id: s.id, title: s.title, short: s.short, form: s.form, revision: s.revision }))));

app.get("/counselors", (c) => c.json(c.req.query("form") ? contactsFor(getSpec(c.req.query("form"))) : counselors));

app.post("/progress", async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const spec = getSpec(body?.form);
  const progress = sanitizeProgress(spec, stripClientOnly(spec, body?.progress));
  return c.json({ progress, ...report(spec, progress) });
});

app.post("/filter", async (c) => {
  const { text } = z.object({ text: z.string().max(4000) }).parse(await c.req.json());
  return c.json(filterText(text));
});

app.post("/chat", async (c) => {
  const req = ChatRequest.parse(await c.req.json());
  return c.json(await handleChat(getSpec(req.form), req));
});

app.post("/transcribe", async (c) => {
  const body = await c.req.parseBody();
  const audio = body["audio"];
  if (!(audio instanceof File)) throw new HttpError(400, 'Send multipart/form-data with an "audio" file');
  // Vercel rejects bodies over 4.5 MB before we see them; 4 MB keeps our JSON error in front of that.
  if (audio.size > 4 * 1024 * 1024) throw new HttpError(413, "Audio over 4 MB");
  // No language field: English, as before. A language we have a Whisper hint for: that hint.
  // Anything else (e.g. "Tagalog"): no hint, so Whisper detects it instead of forcing English.
  const language = typeof body["language"] === "string" ? body["language"] : undefined;
  const raw = await transcribe(audio, language === undefined ? "en" : languageCode(language));
  // The filter runs on the transcript, because people read numbers aloud.
  const f = filterText(raw);
  const notice = localizeNotice(f.notice, f.kinds, languageCode(language) ?? "en");
  return c.json({ text: f.text, privacy: { masked: f.masked, kinds: f.kinds, notice } });
});

/** Agent assist: call transcript -> first two pages of the Medicaid application. See src/fill/. */
app.route("/fill", fillRoutes());

export default app;
