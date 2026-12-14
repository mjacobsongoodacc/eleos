/**
 * Agent-assist routes: transcript -> proposed answers -> rep confirms -> filled PDF.
 * Stateless: nothing is stored or logged. Mounted at /api/fill.
 *
 *   GET  /api/fill/assist   the rep's page (paste, record, or load the sample call)
 *   GET  /api/fill/sample   the fake sample transcript
 *   GET  /api/fill/status   which speech-to-text is on (assemblyai | whisper)
 *   POST /api/fill/transcribe multipart "audio"         -> { text, provider, language, translated }
 *                            (AssemblyAI with speaker labels, Medical Mode and translation when ASSEMBLYAI_API_KEY
 *                            is set; Whisper otherwise)
 *   POST /api/fill/extract  { transcript }                 -> Extraction
 *   POST /api/fill/review   { values, confidence? }        -> statuses after the rep edits (no model call)
 *   POST /api/fill/pdf      { values }                     -> the filled, still-editable PDF
 *
 * Vapi transcripts are pulled only from the command line (npm run fill -- --vapi latest), never over HTTP,
 * because this server sits behind a public tunnel for the phone line.
 */
import { Hono } from "hono";
import { readFile } from "node:fs/promises";
import { z } from "zod";
import { extract, review } from "./extract.js";
import { fillPdf } from "./pdf.js";
import { ASSIST_PAGE } from "./assist-page.js";
import { assemblyEnabled, transcribeCall } from "./assemblyai.js";
import { transcribe } from "../model/client.js";
import { filterText } from "../privacy/filter.js";
import { HttpError } from "../chat/handler.js";

const SAMPLE = new URL("../../samples/call-marcus-williams.txt", import.meta.url);
const Value = z.union([z.string().max(500), z.array(z.string().max(100)).max(20), z.null()]);
const Values = z.record(z.string().max(60), Value);

export function fillRoutes() {
  const r = new Hono();

  r.get("/assist", (c) => c.html(ASSIST_PAGE));

  r.get("/status", (c) => c.json({ transcriber: assemblyEnabled() ? "assemblyai" : "whisper", form: "la-bhsf-1a", pages: [1, 2] }));

  r.get("/sample", async (c) => c.text(await readFile(SAMPLE, "utf8")));

  r.post("/transcribe", async (c) => {
    const audio = (await c.req.parseBody())["audio"];
    if (!(audio instanceof File)) throw new HttpError(400, 'Send multipart/form-data with an "audio" file');
    if (audio.size > 25 * 1024 * 1024) throw new HttpError(413, "Audio over 25 MB");
    const out = assemblyEnabled()
      ? { ...(await transcribeCall(audio)), provider: "assemblyai" }
      : { text: await transcribe(audio, "en"), language: "en", translated: false, speakers: 0, provider: "whisper" };
    const f = filterText(out.text);
    return c.json({ ...out, text: f.text, privacy: { masked: f.masked, kinds: f.kinds } });
  });

  r.post("/extract", async (c) => {
    const { transcript } = z.object({ transcript: z.string().min(1).max(60_000) }).parse(await c.req.json());
    return c.json(await extract(transcript));
  });

  r.post("/review", async (c) => {
    const body = z.object({ values: Values, confidence: z.record(z.string(), z.number().min(0).max(1)).optional() }).parse(await c.req.json());
    const proposed = new Map(Object.entries(body.confidence ?? {}).map(([id, confidence]) => [id, { value: body.values[id] ?? null, confidence, evidence: null }]));
    return c.json(review(body.values, proposed));
  });

  r.post("/pdf", async (c) => {
    const { values } = z.object({ values: Values }).parse(await c.req.json());
    const { bytes } = await fillPdf(values);
    return new Response(bytes as unknown as BodyInit, {
      headers: { "Content-Type": "application/pdf", "Content-Disposition": 'inline; filename="BHSF-1A-pages-1-2.pdf"', "Cache-Control": "no-store" },
    });
  });

  return r;
}
