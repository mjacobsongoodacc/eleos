/**
 * Transcript -> filled BHSF Form 1-A (first two printed pages) + a JSON of every field.
 *
 *   npm run fill                                  # the fake sample call in samples/
 *   npm run fill -- path/to/transcript.txt        # any text transcript
 *   npm run fill -- --vapi latest                 # the most recent call on the Vapi line
 *   npm run fill -- --vapi <call id>
 *   npm run fill -- --audio call.m4a              # a recording (AssemblyAI if ASSEMBLYAI_API_KEY is set, else Whisper)
 *
 * Writes api/out/<name>.pdf (editable, open at page 3) and api/out/<name>.json. api/out/ is gitignored:
 * those files hold personal information, so keep them on this machine.
 */
import "dotenv/config";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, resolve } from "node:path";
import { extract, valuesForPdf } from "../src/fill/extract.js";
import { fillPdf } from "../src/fill/pdf.js";
import { vapiTranscript } from "../src/fill/vapi.js";
import { assemblyEnabled, transcribeCall } from "../src/fill/assemblyai.js";
import { transcribe } from "../src/model/client.js";

const args = process.argv.slice(2);
const vapiAt = args.indexOf("--vapi");
const audioAt = args.indexOf("--audio");
let transcript: string;
let name: string;
if (audioAt >= 0) {
  const path = resolve(args[audioAt + 1] ?? "");
  const file = new File([await readFile(path)], basename(path));
  if (assemblyEnabled()) {
    const t = await transcribeCall(file);
    transcript = t.text;
    console.log(`AssemblyAI: ${t.speakers} speakers, language ${t.language}${t.translated ? ", translated to English" : ""}.`);
  } else {
    transcript = await transcribe(file, "en");
    console.log("Whisper (set ASSEMBLYAI_API_KEY for speaker labels, Medical Mode and translation).");
  }
  name = basename(path).replace(/\.[^.]+$/, "");
  await mkdir(new URL("../out/", import.meta.url).pathname, { recursive: true });
  await writeFile(new URL(`../out/${name}.transcript.txt`, import.meta.url).pathname, transcript);
} else if (vapiAt >= 0) {
  const r = await vapiTranscript(args[vapiAt + 1] ?? "latest");
  transcript = r.transcript;
  name = `vapi-${r.id.slice(0, 8)}`;
} else {
  const path = resolve(args[0] ?? new URL("../samples/call-marcus-williams.txt", import.meta.url).pathname);
  transcript = await readFile(path, "utf8");
  name = basename(path).replace(/\.[^.]+$/, "");
}

const started = Date.now();
const result = await extract(transcript);
const values = Object.fromEntries(result.fields.map((f) => [f.id, f.value]));
const { bytes, report } = await fillPdf(valuesForPdf(values));

const outDir = new URL("../out/", import.meta.url).pathname;
await mkdir(outDir, { recursive: true });
await writeFile(`${outDir}${name}.pdf`, bytes);
await writeFile(`${outDir}${name}.json`, JSON.stringify({ ...result, pdf: report }, null, 2));

const icon = { filled: "OK ", confirm: "?? ", missing: "!! ", optional: "-- ", skipped: "   ", paper_only: "PP " } as const;
console.log(`\nRead the call in ${((Date.now() - started) / 1000).toFixed(1)}s with ${result.model}.` +
  (result.privacy.masked ? " An SSN was said on the call: it was removed before the model saw the transcript." : ""));
for (const page of [1, 2] as const) {
  console.log(`\nPrinted page ${page}`);
  for (const f of result.fields.filter((x) => x.page === page && x.status !== "skipped")) {
    const v = Array.isArray(f.value) ? f.value.join(", ") : f.value ?? "";
    const conf = f.value !== null ? ` (${Math.round(f.confidence * 100)}%)` : "";
    const tail = f.status === "missing" ? `  -> ask: "${f.ask}"` : f.status === "paper_only" ? "  -> applicant writes this on paper" : f.note ? `  -> ${f.note}` : "";
    console.log(`  ${icon[f.status]}${f.number.padEnd(4)} ${f.label.slice(0, 58).padEnd(58)} ${v}${conf}${tail}`);
  }
}
const s = result.summary;
console.log(`\n${s.filled} filled, ${s.confirm} to confirm, ${s.missing} missing, ${s.paper_only} paper-only, ${s.skipped} skipped (don't apply).`);
if (report.problems.length) console.log("PDF problems:", report.problems);
console.log(`\nPDF:  ${outDir}${name}.pdf  (the form starts on PDF page 3)\nJSON: ${outDir}${name}.json`);
