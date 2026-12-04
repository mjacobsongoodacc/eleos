/**
 * One phone call. The same rule as the web app: code walks the form (engine.ts), the model only
 * explains. Everything here lives in memory for the length of the call and is gone at hang-up.
 * Nothing the caller says is logged or stored.
 *
 * Transport-free on purpose: the Twilio WebSocket (routes.ts) feeds it words and keypad presses
 * and speaks what it returns, so a whole call can be tested without a phone.
 */
import { handleChat, type ChatRequest, type ChatResponse } from "../chat/handler.js";
import { counselors } from "../data/counselors.js";
import { filterText } from "../privacy/filter.js";
import { getField, report } from "../spec/engine.js";
import type { Field, FormSpec, Progress } from "../spec/types.js";
import { dtmfIntent, speechIntent, type Intent } from "./intent.js";
import { e164, PHRASES, speakContacts, speakLabel, type PhoneLang } from "./phrases.js";

export type Output =
  | { type: "say"; text: string }
  | { type: "language"; lang: PhoneLang }
  /** Hang up, or (transfer set) hand the call to a counselor's number. */
  | { type: "end"; transfer?: string };

type Phase = "have_form" | "no_form" | "form" | "offer_transfer" | "finished" | "ended";

export type ChatFn = (spec: FormSpec, req: ChatRequest) => Promise<ChatResponse>;

/** The only number a call can be transferred to: LaSHIP, first on the counselor list. */
export const TRANSFER_TO = e164(counselors[0].phone);

/** End a spoken label with a period so the explanation after it reads as a new sentence. */
const sentence = (t: string) => (/[.?!]$/.test(t) ? t : `${t}.`);

/** The spec's explanations are written for the web app; drop the "don't type it here" lines on a call. */
const phonePlain = (plain: string) =>
  plain
    .split(/(?<=[.;])\s+/)
    .filter((s) => !/\btype\b/i.test(s))
    .join(" ")
    .replace(/;$/, ".");

/** For lines with no keypad: drop "or press pound" and friends. */
export const withoutKeypad = (text: string) =>
  text
    .replace(/,? (?:u |or |y )?(?:press|oprima) (?:pound|\d|la tecla de número)/gi, "")
    .replace(/ ?Para español, oprima 2\./, "")
    .replace("Say yes. Say no.", "Say yes or no.")
    .replace("Diga sí. Diga no.", "Diga sí o no.")
    .replace(/\s{2,}/g, " ");

/** Write fields whose paper answer is a Yes/No checkbox, so "yes" or "no" finishes them. */
const CHECKBOX_FIELDS = new Set(["s1_hispanic", "s3_spouse_hispanic", "s4_other_insurance", "s4_spouse_other_insurance", "s5_self_employed"]);
const isCheckboxQuestion = (f: Field) => CHECKBOX_FIELDS.has(f.id);

export class PhoneSession {
  lang: PhoneLang = "en";
  phase: Phase = "have_form";
  progress: Progress = { answers: {}, done: [] };
  /** Fields finished on this call, in order, so "go back" can undo the last one. */
  private trail: string[] = [];
  private history: ChatRequest["messages"] = [];
  private lastSaid: string;
  private lastSection: string | null = null;
  private announced = 0;
  /** Row fields (Section 8) where the caller said "yes" and is now writing the details. */
  private rowDetails = new Set<string>();
  private returnTo: Phase = "form";
  private askedHaveFormAgain = false;

  constructor(
    private spec: FormSpec,
    private chat: ChatFn = handleChat,
    /** keypad: the line passes key presses through. spanish: the line can switch speech recognition to Spanish. */
    private features: { keypad: boolean; spanish: boolean } = { keypad: true, spanish: true },
  ) {
    this.lastSaid = PhoneSession.greeting(features);
  }

  /** Swap the model call (used after rebuilding a session with a silent stand-in). */
  useChat(chat: ChatFn) {
    this.chat = chat;
  }

  /** Spoken the moment the call connects. */
  static greeting(features = { keypad: true, spanish: true }): string {
    let text = PHRASES.en.welcome;
    if (!features.spanish) text = text.replace(/ ?Para español, oprima 2\./, "");
    return features.keypad ? text : withoutKeypad(text);
  }

  get p() {
    return PHRASES[this.lang];
  }

  get currentField(): Field | null {
    const id = report(this.spec, this.progress).nextFieldId;
    return id ? getField(this.spec, id)! : null;
  }

  async onDtmf(digit: string): Promise<Output[]> {
    // "Para español, oprima 2" in the greeting: 2 means Spanish until the caller has heard "press 2 for no".
    if (digit === "2" && this.phase === "have_form" && this.lang === "en" && !this.askedHaveFormAgain) {
      return this.switchToSpanish();
    }
    const intent = dtmfIntent(digit);
    return intent ? this.handle(intent, "") : [];
  }

  async onSpeech(text: string): Promise<Output[]> {
    return this.handle(speechIntent(text), text);
  }

  /** The caller has been silent. n = how many times in a row. */
  onIdle(n: number): Output[] {
    if (this.phase === "ended") return [];
    if (n < 3) return [this.say(this.p.stillThere, false)];
    return this.end(this.p.idleGoodbye);
  }

  onTimeLimit(): Output[] {
    return this.phase === "ended" ? [] : this.end(this.p.timeLimit);
  }

  private async handle(intent: Intent, text: string): Promise<Output[]> {
    if (this.phase === "ended" || intent === "empty") return [];
    if (intent === "goodbye") return this.end(this.p.goodbye);
    if (intent === "spanish") return this.lang === "en" && this.features.spanish ? this.switchToSpanish() : [this.say(this.lastSaid)];
    if (intent === "repeat") return [this.say(this.lastSaid)];

    switch (this.phase) {
      case "have_form":
        if (intent === "yes" || intent === "done") {
          this.phase = "form";
          return [this.say([this.p.start, await this.announce(this.currentField!)].join(" "))];
        }
        if (intent === "no") {
          this.phase = "no_form";
          return [this.say(this.p.noForm)];
        }
        if (intent === "help") return this.offerHelp();
        this.askedHaveFormAgain = true;
        return [this.say(this.p.haveFormAgain)];

      case "no_form":
        if (intent === "yes" || intent === "help") return this.transfer();
        if (intent === "no" || intent === "done" || intent === "skip") {
          this.phase = "form";
          return [this.say([this.p.previewStart, await this.announce(this.currentField!)].join(" "))];
        }
        return [this.say(this.p.noForm)];

      case "offer_transfer":
        if (intent === "yes" || intent === "help") return this.transfer();
        if (intent === "no" || intent === "done" || intent === "skip" || intent === "okay") {
          this.phase = this.returnTo;
          const resume =
            this.phase === "have_form" ? this.p.haveFormAgain
            : this.phase === "no_form" ? this.p.noForm
            : this.phase === "finished" ? this.p.finishedPrompt
            : await this.resumeText();
          return [this.say([this.p.noTransfer, resume].join(" "))];
        }
        return [this.say(this.p.offerTransfer)];

      case "finished":
        if (intent === "back") return this.goBack();
        if (intent === "help") return this.offerHelp();
        if (intent === "question") return this.ask(text, null);
        return [this.say(this.p.finishedPrompt)];

      case "form":
        return this.handleField(intent, text, this.currentField!);
    }
    return [];
  }

  private async handleField(intent: Intent, text: string, field: Field): Promise<Output[]> {
    if (intent === "help") return this.offerHelp();
    if (intent === "back") return this.goBack();
    if (intent === "question") return this.ask(text, field);

    if (field.kind === "gate") {
      if (intent === "yes" || intent === "no") {
        this.progress = { ...this.progress, answers: { ...this.progress.answers, [field.id]: intent } };
        return this.advance(field.id);
      }
      return [this.say(this.p.gatePrompt, false)];
    }

    if (field.kind === "row") {
      if (intent === "no" && !this.rowDetails.has(field.id)) return this.advance(field.id, this.p.rowNo);
      if (intent === "yes" && !this.rowDetails.has(field.id)) {
        this.rowDetails.add(field.id);
        return [this.say(this.p.rowYes)];
      }
    }

    if (isCheckboxQuestion(field) && (intent === "yes" || intent === "no")) {
      return this.advance(field.id, this.p.checkBox(intent === "yes"));
    }

    switch (intent) {
      case "done":
      case "yes":
        return this.advance(field.id);
      case "skip":
        return field.required ? [this.say(this.p.skipRequired, false)] : this.advance(field.id);
      case "no":
        return [this.say(this.p.notYet, false)];
      default:
        return [this.say(this.p.okay, false)];
    }
  }

  /** Mark the field finished and read the next question (or the finish steps). */
  private async advance(fieldId: string, lead?: string): Promise<Output[]> {
    const field = getField(this.spec, fieldId)!;
    if (field.kind !== "gate") this.progress = { ...this.progress, done: [...new Set([...this.progress.done, fieldId])] };
    this.trail.push(fieldId);
    return [this.say([lead, await this.resumeText()].filter(Boolean).join(" "))];
  }

  private async goBack(): Promise<Output[]> {
    const last = this.trail.pop();
    if (!last) return [this.say([this.p.nothingToGoBackTo, await this.resumeText()].join(" "))];
    const answers = { ...this.progress.answers };
    delete answers[last];
    this.progress = { answers, done: this.progress.done.filter((id) => id !== last) };
    this.rowDetails.delete(last);
    this.lastSection = null;
    this.phase = "form";
    return [this.say([this.p.wentBack, await this.resumeText()].join(" "))];
  }

  /** The current question, or the finish steps once the form is complete. */
  private async resumeText(): Promise<string> {
    const field = this.currentField;
    if (!field) {
      this.phase = "finished";
      return [this.p.finished, this.p.finishedPrompt].join(" ");
    }
    return this.announce(field);
  }

  /** How a question is read out. Built by code from the spec, so it's instant and never wrong. */
  private async announce(field: Field): Promise<string> {
    const p = this.p;
    const en = this.lang === "en";
    const section = this.spec.sections.find((s) => s.id === field.section)!;
    const newSection = section.id !== this.lastSection;
    this.lastSection = section.id;
    const parts: string[] = [];
    if (newSection) parts.push(p.section(section.number, section.title), p.page(field.page));
    const label = sentence(speakLabel(field.label));
    if (!(newSection && field.label === section.title)) parts.push(label);

    if (field.kind === "row") {
      // Section 8 is a 12-row table: explain it once, then just read each row.
      const firstRow = this.spec.fields.find((f) => f.section === field.section && f.kind === "row")?.id === field.id;
      if (firstRow) parts.push(p.rowIntro, ...(en ? field.tips ?? [] : []));
      parts.push(p.gatePrompt);
      this.announced++;
      return parts.join(" ");
    }

    // Field explanations are English in the spec. In Spanish the printed label is read in English
    // (that's what's on the paper) and the model explains it in Spanish.
    if (field.clientOnly) parts.push(p.medicalGate);
    else if (en) parts.push(phonePlain(field.plain));
    else parts.push(await this.explain(field));
    if (field.sensitive === "id_number") parts.push(p.idNumber);
    if (newSection && field.repeatNote && en) parts.push(field.repeatNote);

    if (field.kind === "gate") {
      if (!field.clientOnly) parts.push(p.gatePrompt);
    } else if (field.kind === "info") parts.push(p.infoHint);
    else if (!field.required) parts.push(p.optional);
    else if (isCheckboxQuestion(field)) parts.push(p.gatePrompt);
    else if (field.sensitive === "id_number") parts.push(p.writeHintShort);
    else parts.push(this.announced < 3 ? p.writeHintLong : p.writeHintShort);
    this.announced++;
    return parts.join(" ");
  }

  /** Spanish (or any non-English) explanation of a field, from the model. Falls back to nothing. */
  private async explain(field: Field): Promise<string> {
    try {
      const res = await this.chat(this.spec, {
        fieldId: field.id,
        progress: this.progress,
        messages: [{ role: "user", content: this.p.explainRequest }],
        mode: "phone",
        language: "Spanish",
      });
      return res.degraded ? "" : res.reply;
    } catch {
      return "";
    }
  }

  /** A real question: the model answers it, about the current field, in the caller's language. */
  private async ask(text: string, field: Field | null): Promise<Output[]> {
    // Never send a spoken SSN or Medicare number anywhere, even masked: just stop the caller.
    if (filterText(text).masked) return [this.say(this.p.masked, false)];
    this.history.push({ role: "user", content: text.slice(0, 2000) });
    this.history = this.history.slice(-12);
    let res: ChatResponse;
    try {
      res = await this.chat(this.spec, {
        fieldId: field?.id,
        progress: this.progress,
        messages: this.history,
        mode: "phone",
        language: this.lang === "es" ? "Spanish" : "English",
      });
    } catch {
      return this.offerHelp(this.p.trouble);
    }
    this.history.push({ role: "assistant", content: res.reply.slice(0, 2000) });

    const parts = [res.reply];
    if (this.lang === "en") {
      for (const a of res.actions) if (a.type === "show_aid") parts.push(speakLabel(a.aid.spoken));
    }
    if (res.actions.some((a) => a.type === "handoff")) return this.offerHelp(parts.join(" "));
    if (field) parts.push(field.kind === "gate" ? this.p.gatePrompt : this.p.writeHintShort);
    else parts.push(this.p.finishedPrompt);
    return [this.say(parts.join(" "), false)];
  }

  /** Read the counselor numbers and offer to connect the call to LaSHIP. */
  private offerHelp(lead?: string): Output[] {
    if (this.phase !== "offer_transfer") this.returnTo = this.phase === "have_form" ? "have_form" : this.phase === "no_form" ? "no_form" : this.currentField ? "form" : "finished";
    this.phase = "offer_transfer";
    return [this.say([lead, speakContacts(counselors, this.lang), this.p.offerTransfer].filter(Boolean).join(" "))];
  }

  private transfer(): Output[] {
    this.phase = "ended";
    return [this.say(this.p.transferring), { type: "end", transfer: TRANSFER_TO }];
  }

  private end(text: string): Output[] {
    this.phase = "ended";
    return [this.say(text), { type: "end" }];
  }

  private async switchToSpanish(): Promise<Output[]> {
    this.lang = "es";
    const out: Output[] = [{ type: "language", lang: "es" }];
    const p = this.p;
    if (this.phase === "form" || this.phase === "finished") {
      this.lastSection = null;
      out.push(this.say(await this.resumeText()));
    } else {
      out.push(this.say(this.phase === "have_form" ? p.switched : this.phase === "no_form" ? p.noForm : p.offerTransfer));
    }
    return out;
  }

  /** remember = false for short nudges, so "repeat" still repeats the question itself. */
  private say(text: string, remember = true): Output {
    if (!this.features.keypad) text = withoutKeypad(text);
    if (remember) this.lastSaid = text;
    return { type: "say", text };
  }
}
