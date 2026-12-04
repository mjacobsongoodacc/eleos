"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import specJson from "@/contract/form-spec-medicaid.json";
import boxesJson from "@/data/medicaidBoxes.json";
import { report, stripClientOnly } from "@/contract/engine";
import type { FormSpec, Progress } from "@/contract/spec-types";
import type { Box } from "@/data/form";

// Louisiana's full Medicaid application (BHSF Form 1-A). The spec and engine come from api/contract
// (`npm run sync-contract`); the answer boxes were measured from the PDF by scripts/measure-medicaid-boxes.py.

export const MEDICAID = specJson as unknown as FormSpec;
export const MEDICAID_PDF = "/medicaid-application.pdf";
/** Cover through Appendix E. The voter registration forms after it aren't part of the guide. */
export const MEDICAID_PAGES = 23;
export const MEDICAID_BOXES = boxesJson as Record<string, Box>;

export const medicaidField = (id?: string) => (id ? MEDICAID.fields.find((f) => f.id === id) : undefined);
export const medicaidSection = (id?: string) => (id ? MEDICAID.sections.find((s) => s.id === id) : undefined);
export const pageLabel = (page: number) => MEDICAID.pages.find((p) => p.number === page)?.label ?? `page ${page}`;

/** What may leave the browser: the Appendix D health answer (and what it unlocks) is removed. */
export const shareableMedicaidProgress = (p: Progress) => stripClientOnly(MEDICAID, p) as Progress;

type Saved = Progress & { trail: string[] };
const EMPTY: Saved = { answers: {}, done: [], trail: [] };
const KEY = "eleos-medicaid-progress-v1";

function load(): Saved {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (s && typeof s === "object") return { answers: s.answers ?? {}, done: s.done ?? [], trail: s.trail ?? [] };
  } catch {}
  return EMPTY;
}

/** Progress lives only in this browser's storage. Gate answers are yes/no; nothing the person writes is kept. */
export function useMedicaidProgress() {
  const [saved, setSaved] = useState<Saved>(EMPTY);

  useEffect(() => {
    // Read after mount so the server render and first client render match.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSaved(load());
  }, []);

  const save = useCallback((next: Saved) => {
    setSaved(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {}
    return report(MEDICAID, next);
  }, []);

  const push = (trail: string[], id: string) => [...trail.filter((x) => x !== id), id];

  const answer = useCallback(
    (id: string, value: "yes" | "no") => save({ ...saved, answers: { ...saved.answers, [id]: value }, trail: push(saved.trail, id) }),
    [saved, save],
  );

  const markDone = useCallback(
    (id: string) => save({ ...saved, done: saved.done.includes(id) ? saved.done : [...saved.done, id], trail: push(saved.trail, id) }),
    [saved, save],
  );

  /** Undo the last answer or "I wrote it". Returns the field that was undone. */
  const undo = useCallback(() => {
    const last = saved.trail.at(-1);
    if (!last) return undefined;
    const answers = { ...saved.answers };
    delete answers[last];
    save({ answers, done: saved.done.filter((x) => x !== last), trail: saved.trail.slice(0, -1) });
    return last;
  }, [saved, save]);

  const reset = useCallback(() => save(EMPTY), [save]);

  const progress: Progress = useMemo(() => ({ answers: saved.answers, done: saved.done }), [saved]);
  const engine = useMemo(() => report(MEDICAID, progress), [progress]);
  return { progress, engine, answer, markDone, undo, reset, canUndo: saved.trail.length > 0 };
}
