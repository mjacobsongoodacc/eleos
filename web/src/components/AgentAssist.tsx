"use client";

/**
 * Agent assist: a call-center rep's screen. Eleos reads the call, proposes an answer for every field on the
 * first two printed pages of Louisiana's Medicaid application (BHSF Form 1-A), and the rep confirms each one
 * with the caller before downloading the real, still-editable PDF. Talks to the API's /fill routes
 * (api/src/fill/routes.ts). Nothing is saved: the call and answers live only in this page.
 */
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle, ArrowLeft, Check, CheckCheck, Download, FileText, Languages, Loader2, Lock, MessageSquareQuote, Mic,
  Sparkles, Square, Upload, Users,
} from "lucide-react";

const API = (process.env.NEXT_PUBLIC_FILL_API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8787/api").replace(/\/$/, "") + "/fill";

type Status = "filled" | "confirm" | "missing" | "optional" | "skipped" | "paper_only";
type Value = string | string[] | null;
type Field = {
  id: string;
  page: 1 | 2;
  number: string;
  label: string;
  kind: "text" | "date" | "yesno" | "choice" | "multi";
  options?: string[];
  value: Value;
  confidence: number;
  evidence: string | null;
  status: Status;
  ask: string;
  note?: string;
};
type Transcribed = { text: string; provider: "assemblyai" | "whisper"; language: string | null; translated: boolean; speakers: number; privacy: { masked: boolean } };

const STATUS: Record<Status, { label: string; chip: string; row: string }> = {
  filled: { label: "Heard", chip: "bg-mint-soft text-mint-ink", row: "" },
  confirm: { label: "Check", chip: "bg-sun-soft text-[#8a5a00]", row: "bg-sun-soft/40" },
  missing: { label: "Ask", chip: "bg-coral-soft text-private", row: "bg-coral-soft/40" },
  optional: { label: "Optional", chip: "bg-[#f1efe9] text-muted", row: "" },
  skipped: { label: "Skip", chip: "bg-[#f1efe9] text-muted", row: "" },
  paper_only: { label: "On paper", chip: "bg-sky-soft text-[#0b5f8a]", row: "" },
};

const LANG: Record<string, string> = { es: "Spanish", fr: "French", de: "German", vi: "Vietnamese", pt: "Portuguese", zh: "Chinese", ar: "Arabic", ht: "Haitian Creole" };

async function postJson<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${API}${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((j as { error?: string }).error ?? `Server answered ${res.status}`);
  return j as T;
}

const valuesOf = (fields: Field[]) => Object.fromEntries(fields.map((f) => [f.id, f.value]));
const hasValue = (v: Value) => v !== null && v !== "" && (!Array.isArray(v) || v.length > 0);

export default function AgentAssist() {
  const [transcript, setTranscript] = useState("");
  const [fields, setFields] = useState<Field[] | null>(null);
  const [confirmed, setConfirmed] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<null | "reading" | "transcribing" | "pdf">(null);
  const [error, setError] = useState<string | null>(null);
  const [callInfo, setCallInfo] = useState<string | null>(null);
  const [ssnRemoved, setSsnRemoved] = useState(false);
  const [readSeconds, setReadSeconds] = useState<number | null>(null);
  const [onlyNeeds, setOnlyNeeds] = useState(false);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [transcriber, setTranscriber] = useState<string | null>(null);

  useEffect(() => {
    fetch(`${API}/status`).then((r) => r.json()).then((j) => setTranscriber(j.transcriber)).catch(() => setTranscriber(null));
  }, []);

  // ---------- the call ----------
  const loadSample = async () => {
    setError(null);
    try { setTranscript(await (await fetch(`${API}/sample`)).text()); setCallInfo("Sample call loaded. Every person and number in it is made up."); }
    catch { setError(`Can't reach the Eleos API at ${API}. Start it with: cd api && npm run dev`); }
  };

  const transcribe = useCallback(async (blob: Blob, name: string) => {
    if (blob.size > 25 * 1024 * 1024) { setError("That recording is over 25 MB. Try a shorter one."); return; }
    setBusy("transcribing"); setError(null); setCallInfo(null);
    try {
      const form = new FormData();
      form.append("audio", blob, name);
      const res = await fetch(`${API}/transcribe`, { method: "POST", body: form });
      const j = (await res.json()) as Transcribed & { error?: string };
      if (!res.ok) throw new Error(j.error ?? "Transcription failed");
      setTranscript((t) => (t.trim() ? `${t.trim()}\n` : "") + j.text.trim());
      const parts = [j.provider === "assemblyai" ? "AssemblyAI, Medical Mode" : "Whisper"];
      if (j.speakers > 1) parts.push(`${j.speakers} speakers labeled`);
      if (j.translated && j.language) parts.push(`translated from ${LANG[j.language.slice(0, 2)] ?? j.language} to English`);
      setCallInfo(`Transcribed (${parts.join(", ")}).${j.privacy?.masked ? " A Social Security number was removed." : ""} Check it, then read the call.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally { setBusy(null); }
  }, []);

  const readCall = async () => {
    if (!transcript.trim()) { setError("Paste, record or load a call first."); return; }
    setBusy("reading"); setError(null); setPdfUrl(null);
    const t0 = performance.now();
    try {
      const j = await postJson<{ fields: Field[]; privacy: { masked: boolean } }>("/extract", { transcript });
      setFields(j.fields);
      setConfirmed(new Set());
      setSsnRemoved(j.privacy.masked);
      setReadSeconds((performance.now() - t0) / 1000);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally { setBusy(null); }
  };

  // ---------- the rep edits and confirms ----------
  const edit = async (id: string, value: Value) => {
    if (!fields) return;
    const next = fields.map((f) => (f.id === id ? { ...f, value, confidence: 1, note: undefined } : f));
    setFields(next);
    setConfirmed((c) => new Set(c).add(id)); // the rep typed it, so the rep stands behind it
    setPdfUrl(null);
    const confidence: Record<string, number> = {};
    for (const f of next) if (hasValue(f.value)) confidence[f.id] = f.confidence;
    try {
      const j = await postJson<{ fields: Field[] }>("/review", { values: valuesOf(next), confidence });
      const old = new Map(next.map((f) => [f.id, f]));
      setFields(j.fields.map((n) => ({ ...n, evidence: old.get(n.id)?.evidence ?? null, note: old.get(n.id)?.note })));
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  };

  const toggleConfirm = (id: string) => setConfirmed((c) => { const n = new Set(c); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const confirmAllHeard = () => setConfirmed((c) => new Set([...c, ...(fields ?? []).filter((f) => f.status === "filled").map((f) => f.id)]));

  const downloadPdf = async () => {
    if (!fields) return;
    setBusy("pdf"); setError(null);
    try {
      const res = await fetch(`${API}/pdf`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ values: valuesOf(fields) }) });
      if (!res.ok) throw new Error("Couldn't make the PDF");
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
      setPdfUrl(URL.createObjectURL(await res.blob()));
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(null); }
  };

  // ---------- counts ----------
  const shown = useMemo(() => (fields ?? []).filter((f) => f.status !== "skipped"), [fields]);
  const counts = useMemo(() => {
    const c = { filled: 0, confirm: 0, missing: 0, paper_only: 0, answered: 0 };
    for (const f of shown) {
      if (f.status in c) c[f.status as keyof typeof c]++;
      if (f.status === "filled" || f.status === "confirm") c.answered++;
    }
    return c;
  }, [shown]);
  const repConfirmed = shown.filter((f) => (f.status === "filled" || f.status === "confirm") && confirmed.has(f.id)).length;
  const needsRep = (f: Field) => f.status === "missing" || ((f.status === "confirm" || f.status === "filled") && !confirmed.has(f.id));
  const visible = onlyNeeds ? shown.filter(needsRep) : shown;

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 flex h-[4.25rem] items-center gap-3 border-b-2 border-ink bg-white px-3 sm:px-5">
        <Link href="/" className="btn size-11 bg-white p-0 hover:bg-sun-soft" aria-label="Home"><ArrowLeft size={20} aria-hidden /></Link>
        <div className="min-w-0 leading-tight">
          <div className="flex items-center gap-2">
            <span className="font-display text-[1.35rem] font-bold text-accent-ink">Eleos</span>
            <span className="rounded-full border-2 border-ink bg-sun px-2.5 py-0.5 text-[0.8rem] font-bold">Agent assist</span>
          </div>
          <span className="block truncate text-[0.85rem] text-muted">Louisiana Medicaid application · BHSF Form 1-A (rev. 3/1/2026) · printed pages 1 and 2</span>
        </div>
        <div className="ml-auto hidden items-center gap-2 text-[0.85rem] text-muted md:flex">
          <Lock size={15} aria-hidden /> Nothing is saved. SSNs never leave paper.
        </div>
      </header>

      <main className="mx-auto grid max-w-[1400px] gap-5 p-4 sm:p-6 lg:grid-cols-[minmax(340px,0.8fr)_1.2fr]">
        {/* ---------- left: the call ---------- */}
        <section className="card flex flex-col gap-3 p-5 lg:sticky lg:top-[5.5rem] lg:max-h-[calc(100dvh-7rem)]">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-display text-[1.4rem] font-bold">1. The call</h2>
            {transcriber && (
              <span className="text-[0.8rem] text-muted">
                Speech-to-text: {transcriber === "assemblyai" ? "AssemblyAI (speakers, Medical Mode, translation)" : "Whisper"}
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <Recorder disabled={busy !== null} onDone={(b) => transcribe(b, "call.webm")} />
            <label className={`btn cursor-pointer bg-white px-3 py-2 hover:bg-sun-soft ${busy ? "pointer-events-none opacity-45" : ""}`}>
              <Upload size={17} aria-hidden /> Upload audio
              <input type="file" accept="audio/*,video/*" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) transcribe(f, f.name); e.target.value = ""; }} />
            </label>
            <button type="button" onClick={loadSample} disabled={busy !== null} className="btn bg-white px-3 py-2 hover:bg-sun-soft">
              <FileText size={17} aria-hidden /> Sample call
            </button>
          </div>
          <textarea
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            placeholder={"Record the call, upload a recording, or paste a transcript.\n\nRep: What's your full name?\nCaller: Marcus Anthony Williams Jr."}
            className="min-h-[18rem] flex-1 resize-none rounded-2xl border-2 border-line bg-[#fffdf9] p-3 font-mono text-[0.85rem] leading-relaxed outline-none focus:border-accent"
          />
          {busy === "transcribing" && <p className="flex items-center gap-2 text-[0.9rem] text-ink-2"><Loader2 size={16} className="animate-spin" aria-hidden /> Transcribing the call...</p>}
          {callInfo && !busy && <p className="text-[0.9rem] text-ink-2">{callInfo}</p>}
          <button type="button" onClick={readCall} disabled={busy !== null || !transcript.trim()} className="btn bg-accent px-5 py-3 text-[1.1rem] text-white hover:bg-accent-ink">
            {busy === "reading" ? <Loader2 size={20} className="animate-spin" aria-hidden /> : <Sparkles size={20} aria-hidden />}
            {busy === "reading" ? "Reading the call..." : "Read the call and fill the form"}
          </button>
          {error && <p role="alert" className="rounded-xl border-2 border-private bg-private-soft px-3 py-2 text-[0.9rem] text-private">{error}</p>}
        </section>

        {/* ---------- right: answers ---------- */}
        <section className="card p-5">
          <h2 className="font-display text-[1.4rem] font-bold">2. Confirm each answer with the caller</h2>
          {!fields ? (
            <div className="mt-6 grid place-items-center gap-3 rounded-2xl border-2 border-dashed border-line py-16 text-center text-muted">
              <MessageSquareQuote size={36} aria-hidden />
              <p className="max-w-sm">Eleos fills in every answer it hears, shows the words it heard, and tells you what&rsquo;s still left to ask.</p>
            </div>
          ) : (
            <>
              {ssnRemoved && (
                <p className="mt-3 flex items-start gap-2 rounded-xl border-2 border-[#9cd3f2] bg-sky-soft px-3 py-2 text-[0.9rem] text-[#0b4a75]">
                  <Lock size={17} className="mt-0.5 shrink-0" aria-hidden />
                  A Social Security number was said on this call. It was removed before Eleos read the call and won&rsquo;t go on the form. The applicant writes it on paper.
                </p>
              )}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Stat n={counts.answered} label="heard" cls="bg-mint-soft text-mint-ink" />
                <Stat n={counts.confirm} label="to check" cls="bg-sun-soft text-[#8a5a00]" />
                <Stat n={counts.missing} label="still to ask" cls="bg-coral-soft text-private" />
                <Stat n={repConfirmed} label={`of ${counts.answered} confirmed`} cls="bg-accent-soft text-accent-ink" />
                {readSeconds !== null && <span className="text-[0.85rem] text-muted">Read in {readSeconds.toFixed(1)}s</span>}
                <div className="ml-auto flex gap-2">
                  <button type="button" onClick={() => setOnlyNeeds((v) => !v)} aria-pressed={onlyNeeds} className={`btn px-3 py-1.5 text-[0.9rem] ${onlyNeeds ? "bg-ink text-white" : "bg-white hover:bg-sun-soft"}`}>
                    Only what needs me
                  </button>
                  <button type="button" onClick={confirmAllHeard} className="btn bg-white px-3 py-1.5 text-[0.9rem] hover:bg-mint-soft">
                    <CheckCheck size={16} aria-hidden /> Confirm all heard
                  </button>
                </div>
              </div>

              {[1, 2].map((page) => {
                const rows = visible.filter((f) => f.page === page);
                return (
                  <div key={page} className="mt-5">
                    <h3 className="mb-2 font-display text-[1.05rem] font-bold text-ink-2">
                      Printed page {page}: {page === 1 ? "Step 1, about you" : "Step 2, Person 1 (the caller)"}
                    </h3>
                    {rows.length === 0 ? (
                      <p className="rounded-xl bg-mint-soft px-3 py-2 text-[0.9rem] text-mint-ink">Nothing left on this page.</p>
                    ) : (
                      <ul className="divide-y-2 divide-line overflow-hidden rounded-2xl border-2 border-line">
                        {rows.map((f) => (
                          <Row key={f.id} f={f} confirmed={confirmed.has(f.id)} onEdit={edit} onConfirm={toggleConfirm} />
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}

              <div className="sticky bottom-0 -mx-5 -mb-5 mt-5 flex flex-wrap items-center gap-3 rounded-b-[20px] border-t-2 border-line bg-white/95 px-5 py-4 backdrop-blur">
                <button type="button" onClick={downloadPdf} disabled={busy !== null} className="btn bg-mint px-5 py-3 text-[1.05rem] text-white">
                  {busy === "pdf" ? <Loader2 size={19} className="animate-spin" aria-hidden /> : <Download size={19} aria-hidden />} Fill the PDF
                </button>
                <span className="text-[0.9rem] text-muted">
                  {counts.missing > 0
                    ? `${counts.missing} still to ask. You can fill the PDF now and finish later: every field stays editable.`
                    : repConfirmed < counts.answered
                      ? `${counts.answered - repConfirmed} answers not yet confirmed with the caller.`
                      : "Every answer is confirmed with the caller."}
                </span>
                {pdfUrl && (
                  <a href={`${pdfUrl}#page=3`} target="_blank" rel="noreferrer" download="BHSF-1A-pages-1-2.pdf" className="btn ml-auto bg-white px-3 py-2 hover:bg-sun-soft">
                    <Download size={17} aria-hidden /> Download
                  </a>
                )}
              </div>
              {pdfUrl && (
                <iframe title="Filled application" src={`${pdfUrl}#page=3&view=FitH`} className="mt-4 h-[80vh] w-full rounded-2xl border-2 border-ink bg-white" />
              )}
            </>
          )}
        </section>
      </main>
    </div>
  );
}

function Stat({ n, label, cls }: { n: number; label: string; cls: string }) {
  return <span className={`rounded-full border-2 border-ink px-3 py-0.5 text-[0.88rem] font-bold ${cls}`}>{n} {label}</span>;
}

function Row({ f, confirmed, onEdit, onConfirm }: { f: Field; confirmed: boolean; onEdit: (id: string, v: Value) => void; onConfirm: (id: string) => void }) {
  const s = STATUS[f.status];
  const canConfirm = f.status === "filled" || f.status === "confirm";
  return (
    <li className={`grid grid-cols-[2.6rem_1fr] gap-x-3 gap-y-1.5 px-3 py-3 sm:grid-cols-[2.6rem_minmax(0,0.9fr)_minmax(0,1.1fr)_auto] ${confirmed ? "bg-mint-soft/40" : s.row}`}>
      <span className="grid size-9 place-items-center rounded-xl border-2 border-ink bg-white font-display text-[0.85rem] font-bold">{f.number}</span>
      <div className="min-w-0">
        <p className="text-[0.95rem] font-bold leading-snug">{f.label}</p>
        <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[0.75rem] font-bold ${s.chip}`}>{confirmed ? "Confirmed" : s.label}</span>
        {f.value !== null && canConfirm && <Confidence c={f.confidence} />}
      </div>
      <div className="col-span-2 min-w-0 sm:col-span-1">
        {f.status === "paper_only" ? (
          <p className="flex items-center gap-2 text-[0.9rem] text-[#0b5f8a]"><Lock size={15} aria-hidden /> The applicant writes this on the paper form. Don&rsquo;t take it on the call.</p>
        ) : (
          <Input key={JSON.stringify(f.value)} f={f} onEdit={onEdit} />
        )}
        {f.evidence && f.status !== "paper_only" && (
          <p className="mt-1 text-[0.82rem] italic text-muted">&ldquo;{f.evidence}&rdquo;</p>
        )}
        {f.status === "missing" && (
          <p className="mt-1 flex items-start gap-1.5 text-[0.85rem] font-bold text-private"><Users size={15} className="mt-0.5 shrink-0" aria-hidden /> Ask: &ldquo;{f.ask}&rdquo;</p>
        )}
        {f.note && f.status !== "paper_only" && (
          <p className="mt-1 flex items-start gap-1.5 text-[0.82rem] text-[#8a5a00]"><AlertTriangle size={14} className="mt-0.5 shrink-0" aria-hidden /> {f.note}</p>
        )}
        {f.evidence?.includes("[said:") && <p className="mt-1 flex items-center gap-1 text-[0.8rem] text-muted"><Languages size={13} aria-hidden /> Translated</p>}
      </div>
      <div className="col-start-2 sm:col-start-auto">
        {canConfirm && (
          <button
            type="button"
            onClick={() => onConfirm(f.id)}
            aria-pressed={confirmed}
            className={`btn px-2.5 py-1.5 text-[0.85rem] ${confirmed ? "bg-mint text-white" : "bg-white hover:bg-mint-soft"}`}
          >
            <Check size={16} aria-hidden /> {confirmed ? "Confirmed" : "Confirm"}
          </button>
        )}
      </div>
    </li>
  );
}

function Confidence({ c }: { c: number }) {
  const pct = Math.round(c * 100);
  const color = c >= 0.85 ? "var(--mint)" : c >= 0.6 ? "var(--sun)" : "var(--coral)";
  return (
    <span className="ml-2 inline-flex items-center gap-1.5 align-middle text-[0.75rem] text-muted" title="How sure Eleos is">
      <span className="h-1.5 w-12 overflow-hidden rounded-full bg-line"><span className="block h-full rounded-full" style={{ width: `${pct}%`, background: color }} /></span>
      {pct}%
    </span>
  );
}

const inputCls = "w-full rounded-xl border-2 border-line bg-white px-2.5 py-1.5 text-[0.95rem] outline-none focus:border-accent";

function Input({ f, onEdit }: { f: Field; onEdit: (id: string, v: Value) => void }) {
  const [draft, setDraft] = useState(typeof f.value === "string" ? f.value : "");

  if (f.kind === "yesno" || f.kind === "choice") {
    const opts = f.kind === "yesno" ? [["yes", "Yes"], ["no", "No"]] : (f.options ?? []).map((o) => [o, o]);
    return (
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={f.label}>
        {opts.map(([v, l]) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={f.value === v}
            onClick={() => onEdit(f.id, f.value === v ? null : v)}
            className={`rounded-xl border-2 px-3 py-1 text-[0.9rem] font-bold ${f.value === v ? "border-ink bg-ink text-white" : "border-line bg-white hover:border-ink"}`}
          >
            {l}
          </button>
        ))}
      </div>
    );
  }
  if (f.kind === "multi") {
    const have = new Set(Array.isArray(f.value) ? f.value : []);
    return (
      <div className="flex flex-wrap gap-1.5">
        {(f.options ?? []).map((o) => (
          <button
            key={o}
            type="button"
            aria-pressed={have.has(o)}
            onClick={() => { const n = new Set(have); if (n.has(o)) n.delete(o); else n.add(o); onEdit(f.id, [...n]); }}
            className={`rounded-xl border-2 px-2 py-0.5 text-[0.8rem] ${have.has(o) ? "border-ink bg-ink text-white" : "border-line bg-white hover:border-ink"}`}
          >
            {o}
          </button>
        ))}
      </div>
    );
  }
  return (
    <input
      type="text"
      value={draft}
      placeholder={f.kind === "date" ? "mm/dd/yyyy" : ""}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => { const v = draft.trim() || null; if (v !== f.value) onEdit(f.id, v); }}
      onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
      className={inputCls}
      aria-label={f.label}
    />
  );
}

function Recorder({ disabled, onDone }: { disabled: boolean; onDone: (b: Blob) => void }) {
  const [rec, setRec] = useState<MediaRecorder | null>(null);
  const [secs, setSecs] = useState(0);
  const [err, setErr] = useState<string | null>(null);
  const chunks = useRef<Blob[]>([]);

  useEffect(() => {
    if (!rec) return;
    const t = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [rec]);

  const start = async () => {
    setErr(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const r = new MediaRecorder(stream, { audioBitsPerSecond: 32000 });
      chunks.current = [];
      r.ondataavailable = (e) => chunks.current.push(e.data);
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        setRec(null);
        onDone(new Blob(chunks.current, { type: chunks.current[0]?.type || "audio/webm" }));
      };
      r.start(1000);
      setSecs(0);
      setRec(r);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't open the microphone");
    }
  };

  return (
    <>
      {rec ? (
        <button type="button" onClick={() => rec.stop()} className="btn bg-coral px-3 py-2 text-white">
          <Square size={15} fill="currentColor" aria-hidden /> Stop · {Math.floor(secs / 60)}:{String(secs % 60).padStart(2, "0")}
        </button>
      ) : (
        <button type="button" onClick={start} disabled={disabled} className="btn bg-white px-3 py-2 text-private hover:bg-coral-soft">
          <Mic size={17} aria-hidden /> Record call
        </button>
      )}
      {err && <span className="basis-full text-[0.85rem] text-private">{err}</span>}
    </>
  );
}
