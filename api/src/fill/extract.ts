/**
 * Transcript -> proposed answers for the first two pages of BHSF Form 1-A.
 *
 * 1. The privacy filter masks SSNs and Medicare numbers in the transcript before the model sees it.
 * 2. The model returns, for each field it heard an answer to: value, confidence, and a short quote.
 * 3. Code checks everything: unknown fields and paper-only fields are dropped, values are normalized
 *    (dates, states, ZIPs, phones), options must match the form, and a quote that isn't actually in the
 *    transcript caps the confidence, so a made-up answer can't arrive looking certain.
 * 4. Code (not the model) decides which fields apply and which are still missing.
 *
 * Nothing here logs or stores the transcript or the answers.
 */
import { z } from "zod";
import { config } from "../config.js";
import { getClient } from "../model/client.js";
import { filterText } from "../privacy/filter.js";
import { applies, FIELDS, FIELD_BY_ID, type FillField, type Values } from "./fields.js";

/** Below this, the rep is asked to confirm with the caller before trusting the value. */
export const CONFIRM_BELOW = 0.85;
/** A quote we can't find in the transcript caps confidence here. */
const UNGROUNDED_CAP = 0.5;

export type FieldStatus =
  | "filled" // value, confident, quote found
  | "confirm" // value, but low confidence: rep should check with the caller
  | "missing" // applies, required, no value heard: rep should ask
  | "optional" // applies, optional, nothing heard
  | "skipped" // doesn't apply because of an earlier answer
  | "paper_only"; // SSN / document numbers: never taken on a call

export type FieldResult = {
  id: string;
  page: 1 | 2;
  number: string;
  label: string;
  kind: FillField["kind"];
  options?: string[];
  value: string | string[] | null;
  confidence: number;
  evidence: string | null;
  status: FieldStatus;
  /** What the rep can say to fill a gap or confirm. */
  ask: string;
  note?: string;
};

export type Extraction = {
  form: "la-bhsf-1a";
  pages: [1, 2];
  model: string;
  privacy: { masked: boolean; kinds: string[] };
  summary: Record<FieldStatus, number>;
  fields: FieldResult[];
};

/** The model call, swappable in tests. Takes messages, returns the raw JSON text. */
export type ModelFn = (system: string, user: string) => Promise<string>;

const Raw = z.object({
  fields: z.record(
    z.string(),
    z.object({
      value: z.union([z.string(), z.array(z.string()), z.null()]).optional(),
      confidence: z.number().optional(),
      evidence: z.union([z.string(), z.null()]).optional(),
    }).passthrough(),
  ),
}).passthrough();

// ---------- prompt ----------

function describe(f: FillField): string {
  const kind =
    f.kind === "yesno" ? `"yes" | "no"` :
    f.kind === "date" ? `date "mm/dd/yyyy"` :
    f.kind === "choice" ? `one of ${JSON.stringify(f.options)}` :
    f.kind === "multi" ? `array, any of ${JSON.stringify(f.options)}` : "string";
  return `- ${f.id} (Q${f.number}): ${f.label} -> ${kind}${f.hint ? `. ${f.hint}` : ""}`;
}

export function buildPrompt(transcript: string, today = new Date()): { system: string; user: string } {
  const fields = FIELDS.filter((f) => !f.paperOnly);
  const system = [
    "You read a phone call between a call-center representative and a caller applying for Louisiana Medicaid (BHSF Form 1-A).",
    "Fill in answers for the caller (PERSON 1) from what was said. Rules:",
    "1. Use only what the CALLER said, or what the rep read back and the caller confirmed. Never guess or fill from general knowledge.",
    "2. If the caller corrected an answer, use the final answer.",
    "3. Leave a field out entirely if it wasn't answered. Do not output nulls for unanswered fields.",
    "4. For yes/no questions, only answer if the caller actually answered that question, or clearly stated the fact while answering something else (\"Yes, with my husband Luis\" to the tax question also answers 7a: files jointly, spouse Luis). A bare \"No\" or \"Yes\" reply to the rep's question IS an answer: include it, quoting the end of the rep's question plus the reply as evidence, e.g. \"age 18 or older? Caller: No\".",
    "5. evidence = a short exact quote (under 15 words) copied from the transcript that supports the value, preferably the caller's words.",
    "6. confidence from 0 to 1: 0.95 = said clearly, or read back by the rep and confirmed; 0.75 = the caller corrected themselves, hesitated, or the spelling is uncertain (a name or street that wasn't spelled out and could be written more than one way); 0.4 = only implied.",
    "8. Write name suffixes as Jr., Sr., II, III.",
    "9. A line may be an English translation followed by the caller's own words, like: Caller: My name is Rosa  [said: \"Me llamo Rosa\"]. Use the English for meaning and the original for names and spellings. Answers go on the form in English.",
    "7. Social Security numbers and immigration document numbers are never collected; ignore them.",
    `Today is ${today.toISOString().slice(0, 10)}. Turn relative dates ("last Friday") into mm/dd/yyyy.`,
    "",
    "Fields:",
    ...fields.map(describe),
    "",
    'Reply with JSON only: {"fields": {"<field id>": {"value": ..., "confidence": 0.0-1.0, "evidence": "..."}}}',
  ].join("\n");
  return { system, user: `Transcript:\n"""\n${transcript}\n"""` };
}

// ---------- normalization ----------

const STATES: Record<string, string> = {
  alabama: "AL", alaska: "AK", arizona: "AZ", arkansas: "AR", california: "CA", colorado: "CO", connecticut: "CT", delaware: "DE",
  "district of columbia": "DC", florida: "FL", georgia: "GA", hawaii: "HI", idaho: "ID", illinois: "IL", indiana: "IN", iowa: "IA",
  kansas: "KS", kentucky: "KY", louisiana: "LA", maine: "ME", maryland: "MD", massachusetts: "MA", michigan: "MI", minnesota: "MN",
  mississippi: "MS", missouri: "MO", montana: "MT", nebraska: "NE", nevada: "NV", "new hampshire": "NH", "new jersey": "NJ",
  "new mexico": "NM", "new york": "NY", "north carolina": "NC", "north dakota": "ND", ohio: "OH", oklahoma: "OK", oregon: "OR",
  pennsylvania: "PA", "rhode island": "RI", "south carolina": "SC", "south dakota": "SD", tennessee: "TN", texas: "TX", utah: "UT",
  vermont: "VT", virginia: "VA", washington: "WA", "west virginia": "WV", wisconsin: "WI", wyoming: "WY", "puerto rico": "PR",
};
const STATE_CODES = new Set(Object.values(STATES));

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

export function normalizeDate(s: string): string | null {
  const t = s.trim().toLowerCase().replace(/(\d)(st|nd|rd|th)\b/g, "$1").replace(/,/g, " ").replace(/\s+/g, " ");
  let m = t.match(/^(\d{1,2})[/\-. ](\d{1,2})[/\-. ](\d{2}|\d{4})$/);
  let mo: number, d: number, y: number;
  if (m) { mo = +m[1]; d = +m[2]; y = +m[3]; }
  else if ((m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) { y = +m[1]; mo = +m[2]; d = +m[3]; }
  else if ((m = t.match(/^([a-z]+)\.? (\d{1,2}) (\d{4})$/))) { mo = MONTHS.findIndex((x) => x.startsWith(m![1].slice(0, 3))) + 1; d = +m[2]; y = +m[3]; }
  else if ((m = t.match(/^(\d{1,2}) ([a-z]+)\.? (\d{4})$/))) { d = +m[1]; mo = MONTHS.findIndex((x) => x.startsWith(m![2].slice(0, 3))) + 1; y = +m[3]; }
  else return null;
  if (y < 100) y += y > new Date().getFullYear() % 100 ? 1900 : 2000;
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (mo < 1 || mo > 12 || date.getUTCDate() !== d || y < 1900 || y > 2100) return null;
  return `${String(mo).padStart(2, "0")}/${String(d).padStart(2, "0")}/${y}`;
}

export function normalizePhone(s: string): string | null {
  let digits = s.replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("1")) digits = digits.slice(1);
  if (digits.length !== 10) return null;
  return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
}

function normalizeState(s: string): string | null {
  const t = s.trim();
  if (STATE_CODES.has(t.toUpperCase()) && t.length === 2) return t.toUpperCase();
  return STATES[t.toLowerCase().replace(/\./g, "")] ?? null;
}

function normalizeZip(s: string): string | null {
  const m = s.replace(/\s/g, "").match(/^(\d{5})(?:-?(\d{4}))?$/);
  return m ? (m[2] ? `${m[1]}-${m[2]}` : m[1]) : null;
}

const PHONE_IDS = new Set(["phone", "other_phone"]);
const STATE_IDS = new Set(["home_state", "mail_state", "foster_state"]);
const ZIP_IDS = new Set(["home_zip", "mail_zip"]);

/** Returns the cleaned value, or null with a note when it can't be trusted as written. */
export function normalizeValue(f: FillField, raw: unknown): { value: string | string[] | null; note?: string } {
  if (raw === null || raw === undefined) return { value: null };
  if (f.kind === "multi") {
    const list = (Array.isArray(raw) ? raw : String(raw).split(/[,;]/)).map((x) => String(x).trim()).filter(Boolean);
    const ok = list.map((x) => f.options!.find((o) => o.toLowerCase() === x.toLowerCase())).filter((x): x is string => !!x);
    return { value: [...new Set(ok)], ...(ok.length < list.length ? { note: "Dropped an answer that isn't a box on the form." } : {}) };
  }
  const s = (Array.isArray(raw) ? raw.join(", ") : String(raw)).trim();
  if (!s) return { value: null };
  if (f.kind === "yesno") {
    const v = s.toLowerCase();
    if (["yes", "y", "true"].includes(v)) return { value: "yes" };
    if (["no", "n", "false"].includes(v)) return { value: "no" };
    return { value: null, note: `Heard "${s}", which isn't a yes or no.` };
  }
  if (f.kind === "choice") {
    const o = f.options!.find((x) => x.toLowerCase() === s.toLowerCase());
    return o ? { value: o } : { value: null, note: `Heard "${s}", which isn't one of the boxes.` };
  }
  if (f.kind === "date") {
    const d = normalizeDate(s);
    return d ? { value: d } : { value: s, note: "Couldn't read this as a date. Check the format (mm/dd/yyyy)." };
  }
  if (PHONE_IDS.has(f.id)) {
    const p = normalizePhone(s);
    return p ? { value: p } : { value: s, note: "Not a 10-digit phone number." };
  }
  if (STATE_IDS.has(f.id)) {
    const st = normalizeState(s);
    return st ? { value: st } : { value: s, note: "Not a US state." };
  }
  if (ZIP_IDS.has(f.id)) {
    const z = normalizeZip(s);
    return z ? { value: z } : { value: s, note: "ZIP code should be 5 digits." };
  }
  if (f.id === "name") return { value: s.replace(/,?\s+junior\.?$/i, " Jr.").replace(/,?\s+senior\.?$/i, " Sr.") };
  if (f.id === "email") return { value: s.toLowerCase().replace(/\s+/g, "") };
  if (f.id === "home_parish" || f.id === "mail_parish") return { value: s.replace(/\s+parish$/i, "") };
  return { value: s };
}

// ---------- grounding ----------

const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** True when the quote (or most of its words, in order-insensitive form) is in the transcript. */
export function grounded(evidence: string | null | undefined, transcript: string): boolean {
  if (!evidence) return false;
  const e = squash(evidence);
  const t = squash(transcript);
  if (!e) return false;
  if (t.includes(e)) return true;
  // Allow light paraphrase: 80% of the quote's words appear in the transcript.
  const words = e.split(" ").filter((w) => w.length > 2);
  if (words.length === 0) return false;
  const have = new Set(t.split(" "));
  return words.filter((w) => have.has(w)).length / words.length >= 0.8;
}

// ---------- main ----------

export async function defaultModel(system: string, user: string): Promise<string> {
  if (config.provider === "mock") {
    throw new Error("No model key: set MODEL_API_KEY in api/.env (Groq works) to read transcripts.");
  }
  const body: Record<string, unknown> = {
    model: config.model,
    messages: [{ role: "system", content: system }, { role: "user", content: user }],
    temperature: 0,
    max_tokens: 6000,
    response_format: { type: "json_object" },
  };
  if (config.model.includes("gpt-oss")) body.reasoning_effort = "medium";
  const res = await getClient().chat.completions.create(body as any);
  return (res as any).choices?.[0]?.message?.content ?? "";
}

function parseJson(text: string): unknown {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end < start) throw new Error("Model reply had no JSON");
  return JSON.parse(text.slice(start, end + 1));
}

export async function extract(transcript: string, opts: { model?: ModelFn; today?: Date } = {}): Promise<Extraction> {
  const filtered = filterText(transcript);
  const clean = filtered.text;
  const { system, user } = buildPrompt(clean, opts.today);
  const raw = Raw.parse(parseJson(await (opts.model ?? defaultModel)(system, user)));

  const values: Values = {};
  const proposed = new Map<string, { value: string | string[] | null; confidence: number; evidence: string | null; note?: string }>();
  for (const [id, r] of Object.entries(raw.fields)) {
    const f = FIELD_BY_ID.get(id);
    if (!f || f.paperOnly) continue; // unknown or never taken on a call
    const { value, note } = normalizeValue(f, r.value);
    if (value === null || (Array.isArray(value) && value.length === 0 && f.kind !== "multi")) {
      if (note) proposed.set(id, { value: null, confidence: 0, evidence: r.evidence ?? null, note });
      continue;
    }
    let confidence = Math.max(0, Math.min(1, Number.isFinite(r.confidence) ? (r.confidence as number) : 0.5));
    const evidence = typeof r.evidence === "string" && r.evidence.trim() ? r.evidence.trim() : null;
    let n = note;
    if (!grounded(evidence, clean)) {
      confidence = Math.min(confidence, UNGROUNDED_CAP);
      n = n ?? "Couldn't find where the caller said this. Confirm it.";
    }
    if (note) confidence = Math.min(confidence, UNGROUNDED_CAP);
    proposed.set(id, { value, confidence, evidence, ...(n ? { note: n } : {}) });
    values[id] = value;
  }

  return { ...review(values, proposed), model: config.model, privacy: { masked: filtered.masked, kinds: filtered.kinds } };
}

type Proposed = Map<string, { value: string | string[] | null; confidence: number; evidence: string | null; note?: string }>;

/** Turns values (+ the model's confidence, if any) into per-field statuses. Also used when the rep edits. */
export function review(values: Values, proposed: Proposed = new Map()): Omit<Extraction, "model" | "privacy"> {
  const fields: FieldResult[] = FIELDS.map((f) => {
    const p = proposed.get(f.id);
    const base = { id: f.id, page: f.page, number: f.number, label: f.label, kind: f.kind, ...(f.options ? { options: f.options } : {}), ask: f.ask };
    if (!applies(f, values)) return { ...base, value: null, confidence: 0, evidence: null, status: "skipped" as const };
    if (f.paperOnly) {
      return { ...base, value: null, confidence: 0, evidence: null, status: "paper_only" as const,
        note: "The applicant writes this on paper. Never taken on the call." };
    }
    const v = values[f.id] ?? null;
    const has = v !== null && (!Array.isArray(v) || v.length > 0) && v !== "";
    if (!has) {
      return { ...base, value: null, confidence: 0, evidence: p?.evidence ?? null, status: f.required ? ("missing" as const) : ("optional" as const),
        ...(p?.note ? { note: p.note } : {}) };
    }
    const confidence = p?.confidence ?? 1;
    return { ...base, value: v, confidence, evidence: p?.evidence ?? null, status: confidence < CONFIRM_BELOW ? ("confirm" as const) : ("filled" as const),
      ...(p?.note ? { note: p.note } : {}) };
  });
  const summary = { filled: 0, confirm: 0, missing: 0, optional: 0, skipped: 0, paper_only: 0 } as Record<FieldStatus, number>;
  for (const f of fields) summary[f.status]++;
  return { form: "la-bhsf-1a", pages: [1, 2], summary, fields };
}

/** Values to put on the PDF: only fields that apply, never paper-only ones. */
export function valuesForPdf(values: Values): Values {
  const out: Values = {};
  for (const f of FIELDS) {
    if (f.paperOnly || !applies(f, values)) continue;
    const v = values[f.id];
    if (v !== undefined && v !== null && v !== "") out[f.id] = v;
  }
  return out;
}
