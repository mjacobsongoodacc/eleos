/**
 * Call audio -> transcript with AssemblyAI, when ASSEMBLYAI_API_KEY is set (otherwise Eleos uses Whisper).
 *
 * What AssemblyAI adds for a call center:
 *   - speaker_labels: who said what, so the model can tell the rep from the caller
 *   - domain "medical-v1": Medical Mode, better medication and medical terms
 *   - language_detection + translation to English: a caller can answer in Spanish (or another supported
 *     language); each line keeps the caller's own words next to the English
 *   - redact_pii (SSN only): the SSN is removed on AssemblyAI's side too, before it reaches us
 *
 * After we read the transcript, we delete it from AssemblyAI (DELETE /v2/transcript/{id}), so nothing
 * stays there. Real applicant audio needs a signed BAA with AssemblyAI first.
 */
import { readFileSync } from "node:fs";
import { parse } from "dotenv";

const BASE = process.env.ASSEMBLYAI_BASE_URL || "https://api.assemblyai.com";
const ENV_FILE = new URL("../../.env", import.meta.url);

/** The key from the environment, or from api/.env as it is now, so adding it needs no server restart. */
export function assemblyKey(): string {
  // Both spellings work: ASSEMBLYAI_API_KEY (as in .env.example) or ASSEMBLY_AI_API_KEY.
  const pick = (env: Record<string, string | undefined>) => env.ASSEMBLYAI_API_KEY || env.ASSEMBLY_AI_API_KEY || "";
  if (pick(process.env)) return pick(process.env);
  try { return pick(parse(readFileSync(ENV_FILE))); } catch { return ""; }
}

type Utterance = { speaker: string; text: string; translated_texts?: Record<string, string> };
type AaiTranscript = {
  id: string;
  status: "queued" | "processing" | "completed" | "error";
  error?: string;
  text?: string;
  language_code?: string;
  utterances?: Utterance[] | null;
  translated_texts?: Record<string, string>;
};

export type CallTranscript = { text: string; language: string | null; translated: boolean; speakers: number };

export const assemblyEnabled = () => Boolean(assemblyKey());

async function aai<T>(path: string, init: RequestInit & { key: string }, fetchFn: typeof fetch): Promise<T> {
  const { key, ...rest } = init;
  const res = await fetchFn(`${BASE}${path}`, { ...rest, headers: { authorization: key, ...(rest.headers ?? {}) } });
  if (!res.ok) throw new Error(`AssemblyAI ${path.replace(/\/[0-9a-f-]{20,}$/i, "/:id")} answered ${res.status}`);
  return (res.status === 204 ? {} : await res.json()) as T;
}

/**
 * Speaker A/B -> Rep/Caller. The rep is the one who asks more questions. With one speaker (someone
 * testing alone), lines are labeled Caller.
 */
export function labelSpeakers(utterances: Utterance[]): Map<string, string> {
  const questions = new Map<string, number>();
  for (const u of utterances) questions.set(u.speaker, (questions.get(u.speaker) ?? 0) + (u.text.match(/\?/g)?.length ?? 0));
  const speakers = [...questions.keys()];
  const names = new Map<string, string>();
  if (speakers.length === 1) { names.set(speakers[0], "Caller"); return names; }
  const rep = speakers.reduce((a, b) => ((questions.get(b) ?? 0) > (questions.get(a) ?? 0) ? b : a));
  for (const s of speakers) names.set(s, s === rep ? "Rep" : speakers.length === 2 ? "Caller" : `Speaker ${s}`);
  return names;
}

export function formatTranscript(t: AaiTranscript): CallTranscript {
  const lang = t.language_code ?? null;
  const foreign = Boolean(lang && !lang.startsWith("en"));
  const utterances = t.utterances ?? [];
  if (!utterances.length) {
    const english = t.translated_texts?.en;
    return { text: english && foreign ? `${english}\n\n[Original, ${lang}]\n${t.text ?? ""}` : t.text ?? "", language: lang, translated: Boolean(english && foreign), speakers: 0 };
  }
  const names = labelSpeakers(utterances);
  let translated = false;
  const lines = utterances.map((u) => {
    const english = u.translated_texts?.en;
    const who = names.get(u.speaker) ?? `Speaker ${u.speaker}`;
    if (foreign && english && english.trim() !== u.text.trim()) {
      translated = true;
      return `${who}: ${english}  [said: "${u.text}"]`;
    }
    return `${who}: ${u.text}`;
  });
  return { text: lines.join("\n"), language: lang, translated, speakers: names.size };
}

export async function transcribeCall(
  audio: Blob,
  opts: { key?: string; fetchFn?: typeof fetch; pollMs?: number; timeoutMs?: number } = {},
): Promise<CallTranscript> {
  const key = opts.key ?? assemblyKey();
  if (!key) throw new Error("Set ASSEMBLYAI_API_KEY in api/.env");
  const f = opts.fetchFn ?? fetch;

  const up = await aai<{ upload_url?: string; audio_url?: string }>("/v2/upload", {
    key, method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: Buffer.from(await audio.arrayBuffer()),
  }, f);
  const audioUrl = up.upload_url ?? up.audio_url;
  if (!audioUrl) throw new Error("AssemblyAI upload returned no URL");

  const job = await aai<AaiTranscript>("/v2/transcript", {
    key, method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      audio_url: audioUrl,
      speaker_labels: true,
      language_detection: true,
      domain: "medical-v1",
      redact_pii: true,
      redact_pii_policies: ["us_social_security_number"],
      redact_pii_sub: "entity_name",
      speech_understanding: { request: { translation: { target_languages: ["en"], match_original_utterance: true } } },
    }),
  }, f);

  const deadline = Date.now() + (opts.timeoutMs ?? 5 * 60_000);
  let t = job;
  try {
    while (t.status !== "completed") {
      if (t.status === "error") throw new Error(`AssemblyAI could not transcribe this audio${t.error ? `: ${t.error}` : ""}`);
      if (Date.now() > deadline) throw new Error("AssemblyAI took too long");
      await new Promise((r) => setTimeout(r, opts.pollMs ?? 2000));
      t = await aai<AaiTranscript>(`/v2/transcript/${job.id}`, { key }, f);
    }
    return formatTranscript(t);
  } finally {
    // Don't leave the call on AssemblyAI's servers.
    await aai(`/v2/transcript/${job.id}`, { key, method: "DELETE" }, f).catch(() => {});
  }
}
