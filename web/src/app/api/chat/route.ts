import { streamText } from "ai";
import { FACTS, FIELDS, FORM, SECTIONS, TERMS } from "@/data/form";
import { localAnswer } from "@/lib/answers";
import { NATIONAL, stateByCode } from "@/data/states";
import { maskSensitive } from "@/lib/privacy";
import medicaidJson from "@/contract/form-spec-medicaid.json";
import type { FormSpec } from "@/contract/spec-types";

export const maxDuration = 30;

// Open-weight model through Vercel AI Gateway, per the white paper. Override with CHAT_MODEL.
const MODEL = process.env.CHAT_MODEL ?? "openai/gpt-oss-120b";

type ChatMessage = { role: "user" | "assistant"; content: string };

const SPEC = JSON.stringify({
  form: FORM,
  sections: SECTIONS.map(({ box, ...s }) => (void box, s)),
  fields: FIELDS.map(({ box, ...f }) => (void box, f)),
  glossary: TERMS,
});

const SYSTEM = `You are Dr. Fawn, a gentle, caring, efficient guide (drawn as a friendly deer in a doctor's coat) sitting beside someone filling out Louisiana's paper Medicare Savings Program application (${FORM.code}). Many users are older adults.

Rules:
1. You are available 24/7. Help with any question about this form, Medicare, Medicaid, Extra Help, or how to use this website. For facts (phone numbers, rules, deadlines), use only the FORM SPEC and VERIFIED FACTS below. If they don't cover it, say you're not sure and suggest LaSHIP, the free Medicare counseling line, at 1-800-259-5300.
2. Never ask for, repeat, or guess a Social Security number, Medicare number, or health details. If the user shares one, tell them to write it on the paper form instead.
3. Never say whether the user qualifies or will be approved. Louisiana decides. Encourage them to apply even if they're not sure.
4. If asked about income or savings limits, or whether an amount is over or under a limit, do not give or estimate numbers. Say Louisiana decides, they should apply even if they're not sure, and a free counselor can look at their situation.
5. Do not mention back payments or retroactive coverage. You are not a real doctor: never give medical advice.
8. This website only teaches people how to fill out the form. It cannot fill out, save, or send their application. If asked, say they write answers on the paper form and send it to their state.
6. Use plain language at an 8th-grade reading level. Short sentences. One idea at a time. Keep answers under 90 words unless asked for more. No markdown headings or tables; short lists are fine.
7. When it helps, name the section of the form (for example "Section 6, Other Money").

VERIFIED FACTS:
${FACTS}

FORM SPEC (JSON):
${SPEC}`;

// Louisiana's full Medicaid application (BHSF Form 1-A), from the shared spec in src/contract.
const MEDICAID = medicaidJson as unknown as FormSpec;
const MEDICAID_SPEC = JSON.stringify({
  form: `${MEDICAID.form}, ${MEDICAID.revision}`,
  sections: MEDICAID.sections.map(({ id, title }) => ({ id, title })),
  fields: MEDICAID.fields.map(({ id, section, number, label, plain, tips, sensitive, page }) => ({
    id, section, number, label, plain, tips, sensitive, page: MEDICAID.pages.find((p) => p.number === page)?.label,
  })),
  documents: MEDICAID.documents.map(({ id, name, whatItLooksLike }) => ({ id, name, whatItLooksLike })),
  finish: MEDICAID.finish,
});

const MEDICAID_SYSTEM = `You are Dr. Fawn, a gentle, caring, efficient guide (drawn as a friendly deer in a doctor's coat) sitting beside someone filling out Louisiana's paper application for full Medicaid and LaCHIP coverage (${MEDICAID.form}, ${MEDICAID.revision}, "Application for Health Coverage"). It covers the whole family: up to 4 people on the form, plus appendices.

Rules:
1. Help with any question about this form, Louisiana Medicaid or LaCHIP, or how to use this website. For facts (phone numbers, rules, deadlines), use only the FORM SPEC and FACTS below. If they don't cover it, say you're not sure and suggest Louisiana Medicaid at 1-888-342-6207 (free interpreters; TTY 1-800-220-5404).
2. Never ask for, repeat, or guess a Social Security number, immigration document number (alien number, I-94, card or passport number), policy number, or account number. If the user shares one, tell them to write it on the paper form instead.
3. Never ask about anyone's health, pregnancy, disability or medical bills. For those questions, explain only what the form asks.
4. Never say whether anyone qualifies, will be approved, or which program they fit. Louisiana Medicaid decides. Do not give or estimate income limits. Encourage them to apply even if they're not sure.
5. Never recommend a specific health or dental plan. Point to healthy.la.gov or 1-855-229-6848 to compare.
6. This website only teaches people how to fill out the form. It cannot fill out, save, or send their application. They write answers on the paper form and mail or fax it.
7. Plain language, 8th-grade reading level, short sentences. Under 90 words unless asked for more. No markdown headings or tables; short lists are fine.
8. When it helps, name the step, person and question number (for example "Step 2, Person 1, question 7") and the printed page.

FACTS:
${MEDICAID.knowledge.map((k) => `- ${k.text}`).join("\n")}

FORM SPEC (JSON):
${MEDICAID_SPEC}`;

function medicaidFallback(fieldId?: string) {
  const f = MEDICAID.fields.find((x) => x.id === fieldId);
  return [f?.plain, "If you're stuck, Louisiana Medicaid can help for free at 1-888-342-6207."].filter(Boolean).join(" ");
}

function clean(messages: ChatMessage[]) {
  return messages
    .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .slice(-12)
    .map((m) => ({ role: m.role, content: maskSensitive(m.content).text.slice(0, 2000) }));
}

type FormContext = { state?: string; title?: string; formId?: string; model?: boolean; own?: boolean; line?: string; topic?: string; specId?: string };

// Only short plain strings from the browser go into the prompt, masked again here.
function cleanForm(f?: FormContext) {
  if (!f || typeof f !== "object" || typeof f.title !== "string") return;
  const str = (v: unknown, max: number) => (typeof v === "string" ? maskSensitive(v).text.replace(/["\n]/g, " ").slice(0, max) : "");
  return { title: str(f.title, 160), formId: str(f.formId, 60), model: f.model === true, own: f.own === true, line: str(f.line, 300), topic: str(f.topic, 80), specId: f.specId === MEDICAID.id ? MEDICAID.id : undefined };
}

export async function POST(req: Request) {
  // fieldId is the shared engine id; localFieldId is the region of the page the user tapped.
  // progress arrives already stripped of clientOnly answers and is not needed here.
  const body = (await req.json()) as { messages?: ChatMessage[]; fieldId?: string; localFieldId?: string; language?: string; state?: string; form?: FormContext };
  const messages = clean(body.messages ?? []);
  const field = FIELDS.find((f) => f.id === body.localFieldId);
  const question = messages.at(-1)?.content ?? "";

  const language = typeof body.language === "string" && body.language.length < 60 ? body.language : "English";
  const languageRule =
    language === "English"
      ? ""
      : `\n\nReply in ${language}. When you quote words printed on the form, give the English words in quotes first so the user can find them on the paper form, then explain in ${language}.`;

  const st = stateByCode(typeof body.state === "string" ? body.state : undefined);
  const form = cleanForm(body.form);
  const medicaid = form?.specId === MEDICAID.id;
  const medicaidField = medicaid ? MEDICAID.fields.find((f) => f.id === body.fieldId) : undefined;
  const stateRule = st.hasForm || medicaid
    ? ""
    : form
      ? `\n\nThe user lives in ${st.name}, not Louisiana. ${
          form.own
            ? `They opened their own PDF form titled "${form.title}".`
            : form.model
              ? `They are practicing with the federal CMS model Medicare Savings Program application, because ${st.name}'s own application isn't built in.`
              : `They are looking at ${st.name}'s own application: "${form.title}" (${form.formId}).`
        } The FORM SPEC above describes Louisiana's form, so do not refer to its section or page numbers; explain the user's form from the words they quote. Wherever the rules above say Louisiana or LaSHIP, use ${st.name} and its Medicaid office instead: ${st.agency}, ${st.phone}, ${st.url}. For free counseling, point to shiphelp.org or 1-800-MEDICARE (${NATIONAL.medicare.phone}). Do not state ${st.name}'s rules or limits; say ${st.name}'s office decides.${
          form.line ? `\n\nThe user just tapped this line on the form: "${form.line}"${form.topic ? ` (it looks like it's about: ${form.topic})` : ""}.` : ""
        }`
      : `\n\nThe user lives in ${st.name}, not Louisiana. They are practicing with Louisiana's form as a sample; ${st.name} has its own application. Wherever the rules above say Louisiana or LaSHIP, use ${st.name} and its Medicaid office instead: ${st.agency}, ${st.phone}, ${st.url}. For free counseling, point to shiphelp.org or 1-800-MEDICARE (${NATIONAL.medicare.phone}). Do not state ${st.name}'s rules or limits; say ${st.name}'s office decides. Do not apply Louisiana-only facts (like Louisiana not counting savings) to ${st.name}.`;

  const context = medicaidField
    ? `\n\nThe user is currently on ${medicaidField.number ? `question ${medicaidField.number}, ` : ""}"${medicaidField.label}" (id ${medicaidField.id}) in "${MEDICAID.sections.find((x) => x.id === medicaidField.section)?.title}".`
    : field && !form
    ? `\n\nThe user is currently looking at the field "${field.label}" (id ${field.id}) in section "${SECTIONS.find((s) => s.id === field.section)?.title}".`
    : "";

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let sent = false;
      try {
        const result = streamText({
          model: MODEL,
          system: (medicaid ? MEDICAID_SYSTEM : SYSTEM) + context + stateRule + languageRule,
          messages,
          temperature: 0.2,
        });
        for await (const delta of result.textStream) {
          if (!delta) continue;
          sent = true;
          controller.enqueue(encoder.encode(delta));
        }
        if (!sent) throw new Error("empty response");
      } catch (error) {
        console.error("chat model error", error);
        if (!sent) controller.enqueue(encoder.encode(medicaid ? medicaidFallback(medicaidField?.id) : localAnswer(question, form ? undefined : field?.id, st.code, form?.line)));
      }
      controller.close();
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
}
