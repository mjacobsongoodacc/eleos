"use client";

import { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { ArrowLeft, Check, ChevronDown, ChevronUp, Circle, CircleDot, FileText, HeartPulse, Lock, MessageCircleQuestion, Phone, PartyPopper, RotateCcw, Send, Star } from "lucide-react";
import type { Field as SpecField } from "@/contract/spec-types";
import type { Box } from "@/data/form";
import { useI18n } from "@/i18n/I18nProvider";
import { getPrefs } from "@/lib/prefs";
import { speak } from "@/lib/speech";
import {
  MEDICAID, MEDICAID_BOXES, MEDICAID_PAGES, MEDICAID_PDF, medicaidField, medicaidSection, pageLabel, shareableMedicaidProgress, useMedicaidProgress,
} from "@/lib/medicaidProgress";
import { MobileAwareFawn } from "./AskFawn";
import { Badge } from "./ExplainCard";
import HelpDialog from "./HelpDialog";
import { GuideOnlyNotice } from "./StateHelp";
import SwitchFormButton from "./SwitchFormButton";
import TopBar from "./TopBar";
import type { Pick } from "./FormViewer";

const FormViewer = dynamic(() => import("./FormViewer"), { ssr: false });

const BUBBLES = ["bg-coral", "bg-sun", "bg-mint", "bg-sky", "bg-pink", "bg-fawn"];

let counter = 0;
const nonce = () => ++counter;

// Louisiana's full Medicaid application, one question at a time. The engine (shared with the API and
// the phone line) decides what comes next; the person writes every answer on the paper form.
export default function MedicaidApp() {
  const { ui, lang } = useI18n();
  const { progress, engine, answer, markDone, undo, reset, canUndo } = useMedicaidProgress();
  const [viewId, setViewId] = useState<string>();
  const [scrollTarget, setScrollTarget] = useState<{ box: Box; nonce: number }>();
  const [askRequest, setAskRequest] = useState<{ text: string; nonce: number }>();
  const [sheetOpen, setSheetOpen] = useState(true);
  const [helpOpen, setHelpOpen] = useState(false);

  // A tapped field that's no longer on the form (its gate changed) falls back to the next question.
  const shownId = viewId && engine.statuses[viewId] !== "hidden" ? viewId : engine.nextFieldId ?? undefined;
  const field = medicaidField(shownId);
  const section = medicaidSection(field?.section);
  const finish = !field && engine.complete;

  const scrollTo = useCallback((id?: string) => {
    const box = id && MEDICAID_BOXES[id];
    if (box) setScrollTarget({ box, nonce: nonce() });
  }, []);

  // Follow the current question on the PDF.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    scrollTo(shownId);
  }, [shownId, scrollTo]);

  const spokenText = (f: SpecField) => [f.label, f.plain, ...(f.tips ?? [])].join(". ");

  const after = (next: string | null) => {
    setViewId(undefined);
    const f = medicaidField(next ?? undefined);
    if (f && getPrefs().autoRead) speak(spokenText(f), lang.code, f.label);
  };
  const onAnswer = (id: string, v: "yes" | "no") => after(answer(id, v).nextFieldId);
  const onDone = (id: string) => after(markDone(id).nextFieldId);
  const onBack = () => {
    const last = undo();
    if (last) setViewId(undefined);
  };

  const onPick = (p: Pick) => {
    // The visible field whose box holds the tap; the smallest box wins where boxes overlap.
    const hits = MEDICAID.fields.filter((f) => {
      const b = MEDICAID_BOXES[f.id];
      return b && engine.statuses[f.id] !== "hidden" && b.page === p.page && p.x >= b.x0 && p.x <= b.x1 && p.y >= b.y0 && p.y <= b.y1;
    });
    const area = (id: string) => {
      const b = MEDICAID_BOXES[id];
      return (b.x1 - b.x0) * (b.y1 - b.y0);
    };
    const hit = hits.sort((a, b) => area(a.id) - area(b.id))[0];
    if (hit) {
      setViewId(hit.id);
      setSheetOpen(true);
    }
  };

  const ask = (text: string) => setAskRequest({ text, nonce: nonce() });

  const visibleSections = MEDICAID.sections.filter((s) => MEDICAID.fields.some((f) => f.section === s.id && engine.statuses[f.id] !== "hidden"));
  const status = (id: string) => engine.sections.find((s) => s.id === id)?.status;
  const pct = engine.requiredTotal ? Math.round((engine.requiredDone / engine.requiredTotal) * 100) : 0;

  const card = finish ? (
    <MedicaidFinish onStartOver={() => { reset(); setViewId(undefined); }} onPerson={() => setHelpOpen(true)} onBack={canUndo ? onBack : undefined} />
  ) : field ? (
    <QuestionCard
      key={field.id}
      field={field}
      sectionTitle={section?.title ?? ""}
      answer={progress.answers[field.id]}
      done={engine.statuses[field.id] === "done"}
      isCurrent={field.id === engine.nextFieldId}
      onAnswer={onAnswer}
      onDone={onDone}
      onBack={canUndo ? onBack : undefined}
      onBackToCurrent={() => setViewId(undefined)}
      onAsk={() => ask(`What does this question mean, and where do I find the answer? "${field.label}"`)}
      onListen={() => speak(spokenText(field), lang.code, field.label)}
    />
  ) : null;

  const steps = (
    <ol className="space-y-1.5">
      {visibleSections.map((s, idx) => {
        const st = status(s.id);
        const active = section?.id === s.id && !finish;
        const fields = MEDICAID.fields.filter((f) => f.section === s.id && engine.statuses[f.id] !== "hidden");
        return (
          <li key={s.id}>
            <button
              type="button"
              onClick={() => {
                setViewId(fields.find((f) => engine.statuses[f.id] === "todo")?.id ?? fields[0]?.id);
                setSheetOpen(true);
              }}
              aria-current={active ? "step" : undefined}
              className={`flex w-full items-center gap-3 rounded-2xl border-2 px-2.5 py-2 text-start ${active ? "border-ink bg-sun-soft shadow-[0_3px_0_var(--ink)]" : "border-transparent hover:bg-bg"}`}
            >
              <span
                className={`grid size-8 shrink-0 place-items-center rounded-full border-2 border-ink text-[0.9rem] font-bold ${
                  st === "done" ? "bg-mint text-white" : st === "skipped" ? "bg-line text-muted" : BUBBLES[idx % BUBBLES.length]
                }`}
              >
                {st === "done" ? <Star size={15} fill="currentColor" /> : idx + 1}
              </span>
              <span className={`min-w-0 flex-1 text-[0.98rem] leading-snug ${active ? "font-bold" : ""} ${st === "skipped" ? "text-muted" : ""}`}>
                {s.title}
                {st === "skipped" && <span className="block text-[0.82rem] font-bold text-muted">{ui("skipped")}</span>}
              </span>
            </button>
            {active && (
              <ul className="mb-2 ms-6 mt-1 space-y-0.5 border-s-2 border-dashed border-line ps-3">
                {fields.map((f) => {
                  const on = f.id === field?.id;
                  return (
                    <li key={f.id}>
                      <button
                        type="button"
                        onClick={() => setViewId(f.id)}
                        className={`flex w-full items-center gap-2 rounded-lg px-2 py-1 text-start text-[0.9rem] ${on ? "bg-accent text-white" : "text-ink-2 hover:bg-white"}`}
                      >
                        {engine.statuses[f.id] === "done" ? (
                          <Check size={15} strokeWidth={3} className={on ? "" : "text-mint-ink"} aria-label={ui("doneTag")} />
                        ) : f.kind === "gate" ? (
                          <CircleDot size={15} aria-hidden />
                        ) : (
                          <Circle size={15} aria-hidden />
                        )}
                        <span className="truncate">{f.number ? `${f.number}. ` : ""}{f.label}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </li>
        );
      })}
      <li>
        <button
          type="button"
          onClick={() => engine.complete && setViewId(undefined)}
          aria-disabled={!engine.complete}
          title={engine.complete ? undefined : ui("finishLocked")}
          className={`flex w-full items-center gap-3 rounded-2xl border-2 px-2.5 py-2 text-start ${finish ? "border-ink bg-mint-soft" : engine.complete ? "border-transparent hover:bg-bg" : "cursor-not-allowed border-transparent opacity-60"}`}
        >
          <span className="grid size-8 shrink-0 place-items-center rounded-full border-2 border-ink bg-accent text-white">
            {engine.complete ? <Send size={15} /> : <Lock size={14} />}
          </span>
          <span className="text-[0.98rem] font-bold">{ui("finishStep")}</span>
        </button>
      </li>
    </ol>
  );

  return (
    <div className="flex h-dvh flex-col">
      <TopBar />
      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[290px_minmax(0,1fr)_420px]">
        <nav aria-label={ui("steps")} className="hidden min-h-0 overflow-y-auto border-e-2 border-ink bg-white lg:block" dir={lang.rtl ? "rtl" : "ltr"}>
          <div className="px-4 pb-3 pt-5">
            <p className="font-display text-[1.25rem] font-bold">{ui("progress")}</p>
            <div className="mt-2 h-4 overflow-hidden rounded-full border-2 border-ink bg-bg" aria-hidden>
              <div className="h-full rounded-full bg-mint transition-all" style={{ width: `${pct}%` }} />
            </div>
            <p className="mt-1.5 text-[0.95rem] text-ink-2">{ui("sectionsDone", { done: engine.requiredDone, total: engine.requiredTotal })}</p>
          </div>
          <div className="px-2.5 pb-8">{steps}</div>
        </nav>

        <main data-scroller className="min-h-0 overflow-y-auto pb-[62dvh] lg:pb-12">
          <div className="sticky top-0 z-10 border-b-2 border-ink bg-white/95 px-3 py-2 backdrop-blur lg:hidden">
            <p className="truncate text-[0.95rem] font-bold">{finish ? ui("finishStep") : section?.title}</p>
            <div className="mt-1.5 h-2.5 overflow-hidden rounded-full border-2 border-ink bg-bg" aria-hidden>
              <div className="h-full bg-mint transition-all" style={{ width: `${pct}%` }} />
            </div>
          </div>
          <div className="px-3 pt-5 sm:px-5 lg:px-8 lg:pt-7">
            <div className="mx-auto mb-5 max-w-[920px]">
              <h1 className="font-display text-[1.7rem] font-bold leading-tight text-accent-ink lg:text-[2rem]">{ui("mcName")}</h1>
              <p className="mt-1 text-[1rem] text-ink-2">
                {MEDICAID.form}, {MEDICAID.revision} · {ui("formBy")} ·{" "}
                <a href={MEDICAID_PDF} className="font-bold text-accent underline underline-offset-2" target="_blank" rel="noreferrer">
                  {ui("printForm")}
                </a>{" "}
                · <SwitchFormButton />
              </p>
            </div>
            <div className="mx-auto mb-5 max-w-[920px] space-y-3">
              <GuideOnlyNotice />
              {lang.name !== "English" && (
                <Badge className="border-sky bg-sky-soft" icon={<MessageCircleQuestion size={19} className="text-accent" />}>
                  {ui("mcEnglishOnly")}
                </Badge>
              )}
            </div>
            <FormViewer
              pdf={MEDICAID_PDF}
              maxPages={MEDICAID_PAGES}
              hoverAt={(page, x, y) => {
                const f = MEDICAID.fields.find((x2) => {
                  const b = MEDICAID_BOXES[x2.id];
                  return b && engine.statuses[x2.id] !== "hidden" && b.page === page && x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1;
                });
                return f && MEDICAID_BOXES[f.id];
              }}
              highlight={shownId ? MEDICAID_BOXES[shownId] : undefined}
              showTerms={false}
              scrollTarget={scrollTarget}
              onPick={onPick}
              onAskSelection={(text) => ask(`What does this part of the form mean: "${text}"`)}
            />
          </div>
        </main>

        <aside aria-label={ui("whatItAsks")} className="hidden min-h-0 overflow-y-auto border-s-2 border-ink bg-white px-5 pb-40 pt-5 lg:block">
          {card}
        </aside>
      </div>

      <section
        aria-label={ui("whatItAsks")}
        className={`fixed inset-x-0 bottom-0 z-30 flex flex-col rounded-t-[28px] border-t-2 border-ink bg-white shadow-[0_-6px_0_rgb(30_27_58/0.08)] transition-[height] lg:hidden ${sheetOpen ? "h-[60dvh]" : "h-[84px]"}`}
      >
        <button type="button" onClick={() => setSheetOpen((o) => !o)} className="flex w-full shrink-0 items-center gap-3 px-5 pb-2 pt-2.5 text-start" aria-expanded={sheetOpen}>
          <span className="min-w-0 flex-1">
            <span className="mx-auto mb-2 block h-1.5 w-12 rounded-full bg-line" aria-hidden />
            <span className="block truncate pe-20 font-display text-[1.1rem] font-bold">{finish ? ui("finishStep") : field?.label}</span>
          </span>
          {sheetOpen ? <ChevronDown size={22} aria-label={ui("shrinkGuide")} /> : <ChevronUp size={22} aria-label={ui("expandGuide")} />}
        </button>
        {sheetOpen && <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-6 pt-1">{card}</div>}
      </section>

      <MobileAwareFawn
        fieldId={field?.id}
        progress={shareableMedicaidProgress(progress)}
        request={askRequest}
        sheetOpen={sheetOpen}
        form={{ state: "Louisiana", title: MEDICAID.title, formId: MEDICAID.form, specId: MEDICAID.id, line: field?.label.slice(0, 300), topic: section?.title }}
      />
      {helpOpen && <HelpDialog onClose={() => setHelpOpen(false)} />}
    </div>
  );
}

type CardProps = {
  field: SpecField;
  sectionTitle: string;
  answer?: "yes" | "no";
  done: boolean;
  isCurrent: boolean;
  onAnswer: (id: string, v: "yes" | "no") => void;
  onDone: (id: string) => void;
  onBack?: () => void;
  onBackToCurrent: () => void;
  onAsk: () => void;
  onListen: () => void;
};

function QuestionCard({ field, sectionTitle, answer, done, isCurrent, onAnswer, onDone, onBack, onBackToCurrent, onAsk, onListen }: CardProps) {
  const { ui, lang } = useI18n();
  const docs = MEDICAID.documents.filter((d) => field.sourceDocs.includes(d.id));
  const health = field.sensitive === "health";
  return (
    <div className="rise space-y-4" dir={lang.rtl ? "rtl" : "ltr"}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center rounded-full border-2 border-ink bg-sun px-3 py-1 text-[0.88rem] font-bold shadow-[0_2px_0_var(--ink)]">{sectionTitle}</span>
        <span className="text-[0.88rem] font-bold text-muted">
          {field.number ? `${ui("mcQuestion", { n: field.number })} · ` : ""}
          {pageLabel(field.page)}
        </span>
      </div>

      <div>
        <p className="text-[0.82rem] font-bold uppercase tracking-wide text-muted">{field.appOnly ? ui("whatItAsks") : ui("onPaper")}</p>
        <h2 className="mt-1 font-display text-[1.45rem] font-bold leading-snug text-accent-ink">{field.label}</h2>
        <p className="mt-2 text-[1.12rem] leading-relaxed">{field.plain}</p>
        {field.tips?.map((t) => (
          <p key={t} className="mt-2 text-[1rem] leading-relaxed text-ink-2">
            <span className="font-bold">{ui("mcAlsoNote")}:</span> {t}
          </p>
        ))}
        {field.repeatNote && <p className="mt-2 text-[1rem] text-ink-2">{field.repeatNote}</p>}
      </div>

      <div className="flex flex-wrap gap-2">
        {field.kind === "gate" ? (
          (["yes", "no"] as const).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => onAnswer(field.id, v)}
              aria-pressed={answer === v}
              className={`btn min-w-[7rem] px-5 py-3 text-[1.1rem] ${answer === v ? "bg-ink text-white" : v === "yes" ? "bg-mint text-white" : "bg-white"}`}
            >
              {ui(v)}
            </button>
          ))
        ) : (
          <>
            <button type="button" onClick={() => onDone(field.id)} className={`btn px-5 py-3 text-[1.1rem] ${done ? "bg-line" : "bg-mint text-white"}`}>
              <Check size={19} aria-hidden /> {field.kind === "info" ? ui("iveRead") : ui("iWroteIt")}
            </button>
            {!field.required && !done && (
              <button type="button" onClick={() => onDone(field.id)} className="btn bg-white px-5 py-3 text-[1.1rem]">
                {ui("skip")}
              </button>
            )}
          </>
        )}
      </div>

      {(field.sensitive !== "none" || !field.required) && (
        <div className="flex flex-col gap-2">
          {field.sensitive === "id_number" && (
            <Badge className="border-sky bg-sky-soft" icon={<Lock size={19} className="text-accent" />}>{ui("privateBadge")}</Badge>
          )}
          {field.sensitive === "account" && (
            <Badge className="border-sky bg-sky-soft" icon={<Lock size={19} className="text-accent" />}>{ui("privateBadge")}</Badge>
          )}
          {health && (
            <Badge className="border-sky bg-sky-soft" icon={<HeartPulse size={19} className="text-accent" />}>
              {field.clientOnly ? ui("mcDeviceOnly") : ui("mcHealthBadge")}
            </Badge>
          )}
          {!field.required && field.kind !== "gate" && <Badge className="border-line bg-bg" icon={<Circle size={17} />}>{ui("optionalBadge")}</Badge>}
        </div>
      )}

      {docs.length > 0 && (
        <div className="rounded-2xl border-2 border-ink bg-white px-4 py-3">
          <p className="font-display text-[1.05rem] font-bold">{ui("whereToFind")}</p>
          <ul className="mt-1 space-y-1">
            {docs.map((d) => (
              <li key={d.id} className="flex gap-2 text-[1rem] leading-snug">
                <FileText size={18} className="mt-0.5 shrink-0 text-accent" aria-hidden />
                <span>
                  <span className="font-bold">{d.name}.</span> {d.whatItLooksLike}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap gap-2 border-t-2 border-dashed border-line pt-3">
        <button type="button" onClick={onAsk} className="btn bg-white px-3 py-2 text-[0.98rem]">
          <MessageCircleQuestion size={18} aria-hidden /> {ui("askAboutThis")}
        </button>
        <button type="button" onClick={onListen} className="btn bg-white px-3 py-2 text-[0.98rem]">
          {ui("listen")}
        </button>
        {!isCurrent ? (
          <button type="button" onClick={onBackToCurrent} className="btn bg-white px-3 py-2 text-[0.98rem]">
            <ArrowLeft size={18} aria-hidden /> {ui("mcBackToCurrent")}
          </button>
        ) : (
          onBack && (
            <button type="button" onClick={onBack} className="btn bg-white px-3 py-2 text-[0.98rem]">
              <ArrowLeft size={18} aria-hidden /> {ui("mcBack")}
            </button>
          )
        )}
      </div>
    </div>
  );
}

function MedicaidFinish({ onStartOver, onPerson, onBack }: { onStartOver: () => void; onPerson: () => void; onBack?: () => void }) {
  const { ui, lang } = useI18n();
  return (
    <div className="rise space-y-4" dir={lang.rtl ? "rtl" : "ltr"}>
      <span className="grid size-14 place-items-center rounded-2xl border-2 border-ink bg-mint shadow-[0_3px_0_var(--ink)]">
        <PartyPopper size={28} aria-hidden />
      </span>
      <h2 className="font-display text-[1.6rem] font-bold leading-snug text-accent-ink">{ui("doneTitle")}</h2>
      <ul className="space-y-2">
        {MEDICAID.finish.waysToApply.map((w) => {
          const phone = w.method === "Phone" && w.detail.match(/1-\d{3}-\d{3}-\d{4}/)?.[0];
          return (
            <li key={w.method} className="rounded-2xl border-2 border-ink bg-white px-4 py-3">
              <p className="font-display text-[1.1rem] font-bold">{w.method}</p>
              <p className={w.method === "Mail" ? "mt-1 text-[1.2rem] font-bold leading-snug" : "text-[1.02rem] text-ink-2"}>{w.detail}</p>
              {phone && (
                <a href={`tel:${phone.replace(/\D/g, "")}`} className="btn mt-2 bg-accent px-4 py-2 text-white">
                  <Phone size={17} aria-hidden /> {phone}
                </a>
              )}
            </li>
          );
        })}
      </ul>
      <div className="rounded-2xl bg-mint-soft p-4">
        <p className="font-display text-[1.1rem] font-bold">{ui("nextStepsTitle")}</p>
        <ul className="mt-1 list-disc space-y-1 ps-5 text-[1.02rem]">
          {MEDICAID.finish.nextSteps.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
      </div>
      <p className="text-[1.05rem] font-bold">{ui("applyAnyway")}</p>
      <div className="flex flex-wrap gap-2">
        {onBack && (
          <button type="button" onClick={onBack} className="btn bg-white px-4 py-2">
            <ArrowLeft size={18} aria-hidden /> {ui("mcBack")}
          </button>
        )}
        <button type="button" onClick={onPerson} className="btn bg-white px-4 py-2">
          <Phone size={18} aria-hidden /> {ui("talkToPerson")}
        </button>
        <button type="button" onClick={onStartOver} className="btn bg-white px-4 py-2">
          <RotateCcw size={18} aria-hidden /> {ui("startOver")}
        </button>
      </div>
    </div>
  );
}
