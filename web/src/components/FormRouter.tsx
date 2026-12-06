"use client";

import { useEffect, useSyncExternalStore } from "react";
import { FileText, HeartHandshake } from "lucide-react";
import GenericFormApp from "./GenericFormApp";
import GuideApp from "./GuideApp";
import MedicaidApp from "./MedicaidApp";
import { useUsState } from "./StateHelp";
import TopBar from "./TopBar";
import { useI18n } from "@/i18n/I18nProvider";
import { setPrefs, usePrefs } from "@/lib/prefs";

const noop = () => () => {};

// Louisiana has two hand-checked step-by-step guides (Medicare Savings Program and full Medicaid);
// every other state opens its own form.
export default function FormRouter() {
  const st = useUsState();
  const { laForm } = usePrefs();
  // The chosen state lives in this device's storage, so wait for the browser before picking a form.
  const mounted = useSyncExternalStore(noop, () => true, () => false);

  // /form?form=medicaid (or msp) opens that guide directly, e.g. from a link on a flyer.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("form");
    if (q === "medicaid" || q === "msp") setPrefs({ laForm: q });
  }, []);

  if (!mounted) return <div className="h-dvh" />;
  if (st.code !== "LA") return <GenericFormApp key={st.code} />;
  if (laForm === "medicaid") return <MedicaidApp />;
  if (laForm === "msp") return <GuideApp />;
  return <LaFormPicker />;
}

function LaFormPicker() {
  const { ui } = useI18n();
  const choices = [
    { id: "msp" as const, title: ui("pickMspTitle"), body: ui("pickMspBody"), icon: <FileText size={30} aria-hidden />, color: "bg-sky-soft" },
    { id: "medicaid" as const, title: ui("pickMedicaidTitle"), body: ui("pickMedicaidBody"), icon: <HeartHandshake size={30} aria-hidden />, color: "bg-mint-soft" },
  ];
  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar />
      <main className="mx-auto w-full max-w-[860px] px-4 py-8 sm:py-12">
        <h1 className="font-display text-[1.9rem] font-bold leading-tight text-accent-ink sm:text-[2.3rem]">{ui("pickTitle")}</h1>
        <p className="mt-2 text-[1.12rem] text-ink-2">{ui("pickBody")}</p>
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {choices.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setPrefs({ laForm: c.id })}
              className={`flex flex-col items-start gap-3 rounded-3xl border-2 border-ink p-5 text-start shadow-[0_4px_0_var(--ink)] transition-transform hover:-translate-y-0.5 ${c.color}`}
            >
              <span className="grid size-14 place-items-center rounded-2xl border-2 border-ink bg-white">{c.icon}</span>
              <span className="font-display text-[1.45rem] font-bold leading-snug">{c.title}</span>
              <span className="text-[1.05rem] leading-relaxed text-ink-2">{c.body}</span>
              <span className="btn mt-1 bg-accent px-4 py-2 text-white">{ui("mcStart")}</span>
            </button>
          ))}
        </div>
      </main>
    </div>
  );
}
