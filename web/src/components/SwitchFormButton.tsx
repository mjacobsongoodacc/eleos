"use client";

import { useI18n } from "@/i18n/I18nProvider";
import { setPrefs } from "@/lib/prefs";

/** Back to the choice between Louisiana's two applications. */
export default function SwitchFormButton() {
  const { ui } = useI18n();
  return (
    <button type="button" onClick={() => setPrefs({ laForm: "" })} className="font-bold text-accent underline underline-offset-2">
      {ui("switchForm")}
    </button>
  );
}
