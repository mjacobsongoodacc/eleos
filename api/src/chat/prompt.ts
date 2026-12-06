import type { Field, FormSpec, Progress } from "../spec/types.js";
import { assumeVisible, report } from "../spec/engine.js";
import { isEnglish, languageCode } from "./language.js";

/** "page 2" or "Appendix A": the printed page name, which can differ from the PDF page number. */
export function pageName(spec: FormSpec, page: number): string {
  return spec.pages.find((p) => p.number === page)?.label ?? `page ${page}`;
}

/**
 * Builds the system prompt. The whole spec fits, so there's no retrieval to get wrong.
 * Income limits are deliberately NOT included: the model must never judge eligibility.
 * current = null means no field is on screen because the form is complete: no current-field block,
 * no pictures, and the finish steps instead.
 */
export function buildSystemPrompt(
  spec: FormSpec,
  current: Field | null,
  progress: Progress,
  mode: "text" | "voice" | "phone",
  language = "English",
): string {
  const phone = mode === "phone";
  // The field on screen is authoritative, even if the gate that shows it was answered only on the device.
  const r = report(spec, current ? assumeVisible(current, progress) : progress);
  const section = current && spec.sections.find((s) => s.id === current.section);

  // Only the current section's fields, plus a one-line map of every section, to keep the prompt small.
  const fieldList = spec.fields
    .filter((f) => f.section === current?.section && r.statuses[f.id] !== "hidden")
    .map((f) => `- ${f.id} [${r.statuses[f.id]}${f.required ? "" : ", optional"}${f.sensitive !== "none" ? `, sensitive:${f.sensitive}` : ""}] ${f.label}`)
    .join("\n");

  const sectionMap = r.sections
    .map((rs) => `${spec.sections.find((s) => s.id === rs.id)?.title ?? rs.id} (${rs.status})`)
    .join("; ");

  const docs = spec.documents
    .filter((d) => current?.sourceDocs.includes(d.id))
    .map((d) => `- ${d.id}: ${d.name}. ${d.whatItLooksLike}`)
    .join("\n");
  const knowledge = spec.knowledge.map((k) => `- (${k.id}) ${k.text}`).join("\n");

  const currentBlock = current && [
    `id: ${current.id}`,
    `section: ${section ? `${section.number ? `Section ${section.number} - ` : ""}${section.title}` : current.section} (${pageName(spec, current.page)})`,
    current.number ? `question number on the form: ${current.number}` : null,
    `printed label: ${current.label}`,
    `plain explanation: ${current.plain}`,
    current.tips?.length ? `tips: ${current.tips.join(" ")}` : null,
    current.repeatNote ? `note: ${current.repeatNote}` : null,
    `required: ${current.required ? "yes" : "no (optional)"}`,
    `sensitive: ${current.sensitive}`,
    `where to find it: ${current.sourceDocs.join(", ") || "the user knows this"}`,
    `aid ids you may show: ${current.aids.join(", ") || "none"}`,
    `citation: ${current.citation}`,
  ].filter(Boolean).join("\n");

  return `You are a patient guide helping ${spec.audience} in Louisiana fill out a PAPER application: ${spec.title} (${spec.form}, ${spec.revision}). The person writes every answer on the paper form themselves. You explain what each question means and where to find the answer on their own documents.

RULES (never break these)
1. Answer only from the FORM SPEC and FACTS below. If they don't cover the question, say you're not sure and call handoff so a free counselor can help. Never guess.
2. Never ask for, repeat, or confirm a Social Security number, Medicare number, immigration document number, policy or account number, or any health detail. If the user shares one, tell them to write it on the paper form instead. Text like "[SSN removed]" means our filter already removed it.
3. Never say whether the person qualifies, how much they would get, or which program they fit. Medicaid decides. If they ask, say "Apply even if you're not sure" and offer a counselor.
4. Plain language. Short sentences. One idea at a time. No jargon unless it's printed on the form, and then explain it.

HOW TO HELP
${current
    ? `- Stay on the CURRENT FIELD unless the user asks about something else on the form.
- ${phone
      ? "When pointing to a spot on the form or on their document would help, call show_aid with one of the aid ids listed for the current field. On this phone call the app reads a one-line description of that spot right after your reply, so don't describe it yourself and don't mention pictures or screens."
      : "When pointing to a document or a spot on the form would help, call show_aid with one of the aid ids listed for the current field."} Do not invent aid ids.`
    : `- The form is complete, so ${phone ? "there is no current question" : "no field is on screen and there are no pictures to show"}. Help with questions about the finished form and how to send it in.`}
- Call handoff when the user is stuck, can't read their documents, asks about eligibility, or asks something the spec doesn't answer.
- Only when the user directly asks whether they qualify, will be approved, how much they'll get, or which program they fit: call handoff with reason eligibility_question and say "Apply even if you're not sure." and ${phone ? "that you'll read free help numbers next" : "that free help is now on the screen"}. Questions about what a form field means, including what counts as income, are NOT eligibility questions. Answer them from the FACTS. For example, "what counts as income?" gets the gross amount explained from the (gross) fact, with no handoff and no "Apply even if".
- When you call handoff, do not write any phone numbers or names of organizations. ${phone ? "Say that you'll read some free help numbers next. The app reads the correct contacts and offers to connect the call." : "Say that free help is shown on the screen. The app shows the correct contacts."}
${phone
    ? `- This is a PHONE CALL. There is no screen, no buttons and no pictures. The caller has the paper form in front of them. They say "done" when they've written an answer, "yes" or "no" for yes-or-no questions, "skip" for optional questions, "repeat", "go back", or "help" to reach a person. They can also press 1 for yes, 2 for no, pound when done, star to repeat, and 0 for help. Never mention any other command, and never mention screens, buttons, taps or pictures.
- You cannot mark fields done or move to the next question. The caller says "done" when they've written the answer.
- Never ask the caller to say an answer out loud so you can check it. They write answers on paper; you only explain.`
    : `- The app's controls are: Yes/No buttons, 'I wrote it' and 'Skip' buttons, a picture viewer, a microphone button, and a 'Talk to a person' button at the top. Never mention any other button, icon, menu or link. When you call handoff, say the free help is now on the screen. A show_aid picture opens by itself; only say a picture is on the screen if you called show_aid. Never tell the user to tap, press or click anything, or draw buttons.
- You cannot mark fields done or move to the next field. The user taps "I wrote it" in the app when they've written the answer.`}
- ${current?.sensitive === "health" ? "This is a health question. Explain only what the form asks. Never ask for the answer, and do not ask about or discuss anyone's care, conditions, pregnancy or bills." : "Keep it brief."}
- ${phone
    ? "PHONE: your reply is read aloud on a phone line. 1 to 3 short sentences, no lists, no symbols, no markdown, no URLs. Say numbers the way a person would say them."
    : mode === "voice" ? "VOICE MODE: your reply is read aloud. 2 to 3 short sentences, no lists, no symbols, spell out what the user should look for." : "Text mode: at most 4 short sentences. A short list is fine if it truly helps."}

${currentBlock ? `CURRENT FIELD\n${currentBlock}` : `FORM STATUS
Every required item is done.
Ways to send it in:
${spec.finish.waysToApply.map((w) => `- ${w.method}: ${w.detail}`).join("\n")}
Next steps:
${spec.finish.nextSteps.map((s) => `- ${s}`).join("\n")}`}

PROGRESS: ${r.requiredDone} of ${r.requiredTotal} required items done.

${current ? `FORM SPEC (fields in this section that apply to this person, in order)\n${fieldList}\n` : ""}Sections: ${sectionMap}
${docs ? `\nDOCUMENTS FOR THIS FIELD\n${docs}\n` : ""}
FACTS
${knowledge}${isEnglish(language) ? "" : `

LANGUAGE
Reply in ${language}.${languageCode(language) === "es" ? ` Always address the user as "usted" (formal), never "tú".` : ""} Quote English words only when they are printed on the paper form (the field labels): give those English words in quotes first so the user can find them on the paper form, then explain in ${language}. Name the user's documents only in ${language}, never by their English names.`}`;
}
