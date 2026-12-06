/**
 * One phone call. The same rule as the web app: code walks the form (engine.ts), the model only
 * explains. Everything here lives in memory for the length of the call and is gone at hang-up.
 * Nothing the caller says is logged or stored.
 *
 * Transport-free on purpose: the Twilio WebSocket (routes.ts) feeds it words and keypad presses
 * and speaks what it returns, so a whole call can be tested without a phone.
 */
import { handleChat, type ChatRequest, type ChatResponse } from "../chat/handler.js";
import { contactsFor, counselors } from "../data/counselors.js";
import { pageName } from "../chat/prompt.js";
import { filterText } from "../privacy/filter.js";
import { getField, report } from "../spec/engine.js";
import type { Field, FormSpec, Progress } from "../spec/types.js";
import { dtmfIntent, formChoice, jumpTarget, speechIntent, type Intent } from "./intent.js";
import { e164, formPhrases, PHRASES, speakContacts, speakLabel, speakNumber, speakPage, type PhoneLang } from "./phrases.js";

export type Output =
  | { type: "say"; text: string }
  | { type: "language"; lang: PhoneLang }
  /** Hang up, or (transfer set) hand the call to a counselor's number. */
  | { type: "end"; transfer?: string };

type Phase = "have_form" | "pick_form" | "no_form" | "form" | "offer_transfer" | "finished" | "ended";

export type ChatFn = (spec: FormSpec, req: ChatRequest) => Promise<ChatResponse>;

/** LaSHIP, first on the counselor list: where a Medicare Savings Program call is transferred. */
export const TRANSFER_TO = e164(counselors[0].phone);

/** A call is transferred only to the first contact of the form being filled out. */
export const transferNumber = (spec: FormSpec) => e164(contactsFor(spec)[0].phone);

/** Every number a call can ever be transferred to (one per form). Anything else is refused. */
export const TRANSFER_NUMBERS: ReadonlySet<string> = new Set([TRANSFER_TO, e164(counselors.find((c) => c.id === "medicaid")!.phone)]);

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
const isCheckboxQuestion = (f: Field) => f.checkbox === true;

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
  /** Row fields (asset tables) and "if yes, write ..." checkboxes where the caller said "yes" and is now writing the details. */
  private rowDetails = new Set<string>();
  private returnTo: Phase = "form";
  private askedHaveFormAgain = false;
  private hasForm = true;
  /** The forms a caller can pick from. One form: no picker, the call starts on it. */
  private choices: FormSpec[];
  spec: FormSpec;

  constructor(
    spec: FormSpec | FormSpec[],
    private chat: ChatFn = handleChat,
    /** keypad: the line passes key presses through. spanish: the line can switch speech recognition to Spanish. */
    private features: { keypad: boolean; spanish: boolean } = { keypad: true, spanish: true },
  ) {
    this.choices = Array.isArray(spec) ? spec : [spec];
    this.spec = this.choices[0];
    this.lastSaid = PhoneSession.greeting(features, this.choices.length > 1);
  }

  /** Swap the model call (used after rebuilding a session with a silent stand-in). */
  useChat(chat: ChatFn) {
    this.chat = chat;
  }

  /** Spoken the moment the call connects. anyForm: the caller picks a form after this. */
  static greeting(features = { keypad: true, spanish: true }, anyForm = true): string {
    let text = anyForm ? PHRASES.en.welcomeAny : PHRASES.en.welcome;
    if (!features.spanish) text = text.replace(/ ?Para español, oprima 2\./, "");
    return features.keypad ? text : withoutKeypad(text);
  }

  get p() {
    return PHRASES[this.lang];
  }

  /** What the call says that depends on the form: what to gather, who helps, where to mail it. */
  get fp() {
    return formPhrases(this.spec.id, this.lang);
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
    // Picking a form: 1 is the first form, 2 the second.
    if (this.phase === "pick_form" && /^[1-9]$/.test(digit) && Number(digit) <= this.choices.length) {
      return this.pickForm(this.choices[Number(digit) - 1]);
    }
    const intent = dtmfIntent(digit);
    return intent ? this.handle(intent, "") : [];
  }

  async onSpeech(text: string): Promise<Output[]> {
    if (this.phase === "pick_form") {
      const id = formChoice(text);
      const spec = id && this.choices.find((c) => c.id === id);
      if (spec) return this.pickForm(spec);
    }
    if (this.phase === "form" || this.phase === "finished") {
      const target = jumpTarget(text, this.spec);
      if (target) return this.jumpTo(target);
    }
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
        if (intent === "yes" || intent === "done" || intent === "no") {
          this.hasForm = intent !== "no";
          if (this.choices.length > 1) {
            this.phase = "pick_form";
            return [this.say(this.hasForm ? this.p.pickForm : this.p.pickFormNoForm)];
          }
          return this.begin();
        }
        if (intent === "help") return this.offerHelp();
        this.askedHaveFormAgain = true;
        return [this.say(this.p.haveFormAgain)];

      case "pick_form":
        if (intent === "help") return this.offerHelp();
        return [this.say(this.p.pickFormAgain)];

      case "no_form":
        if (intent === "yes" || intent === "help") return this.transfer();
        if (intent === "no" || intent === "done" || intent === "skip") {
          this.phase = "form";
          return [this.say([this.p.previewStart, await this.announce(this.currentField!)].join(" "))];
        }
        return [this.say(this.fp.noForm)];

      case "offer_transfer":
        if (intent === "yes" || intent === "help") return this.transfer();
        if (intent === "no" || intent === "done" || intent === "skip" || intent === "okay") {
          this.phase = this.returnTo;
          const resume =
            this.phase === "have_form" ? this.p.haveFormAgain
            : this.phase === "pick_form" ? this.p.pickFormAgain
            : this.phase === "no_form" ? this.fp.noForm
            : this.phase === "finished" ? this.p.finishedPrompt
            : await this.resumeText();
          return [this.say([this.p.noTransfer, resume].join(" "))];
        }
        return [this.say(this.fp.offerTransfer)];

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

    // Asset rows and "check Yes, then write ..." questions: "no" finishes them, "yes" waits for the writing.
    const followUp = field.kind === "row" ? this.p.rowYes : field.ifYes ? this.p.checkYesThen(field.ifYes) : null;
    if (followUp && !this.rowDetails.has(field.id)) {
      if (intent === "no") return this.advance(field.id, this.p.rowNo);
      if (intent === "yes") {
        this.rowDetails.add(field.id);
        return [this.say(followUp)];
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

  /** Start the questions on the chosen form, or offer help getting a copy of it. */
  private async begin(): Promise<Output[]> {
    if (!this.hasForm) {
      this.phase = "no_form";
      return [this.say(this.fp.noForm)];
    }
    this.phase = "form";
    return [this.say([this.fp.start, await this.announce(this.currentField!)].join(" "))];
  }

  private async pickForm(spec: FormSpec): Promise<Output[]> {
    this.spec = spec;
    this.progress = { answers: {}, done: [] };
    this.trail = [];
    this.lastSection = null;
    this.announced = 0;
    this.rowDetails.clear();
    const out = await this.begin();
    const first = out[0] as { type: "say"; text: string };
    return [this.say([this.fp.picked, first.text].join(" "))];
  }

  /**
   * "Start at person 2": skip ahead to a section, for a caller who already did the earlier pages on
   * another call (nothing is saved between calls). Gates on the way open what the target needs and
   * say No to the rest; every other question on the way counts as done. Going backwards undoes.
   */
  private async jumpTo(sectionId: string): Promise<Output[]> {
    const order = (id: string) => this.spec.sections.findIndex((s) => s.id === id);
    const target = order(sectionId);
    const section = this.spec.sections[target];
    // Back: undo until we're before the target.
    while (this.trail.length && (this.currentField ? order(this.currentField.section) : Infinity) >= target) this.undoLast();

    // Gates the target section depends on, directly or through other gates.
    const byId = new Map(this.spec.fields.map((f) => [f.id, f]));
    const needed = new Set<string>();
    const collect = (c: Field["condition"]) => {
      if (!c) return;
      if ("all" in c) c.all.forEach(collect);
      else if ("any" in c) collect(c.any[0]);
      else if (c.equals === "yes" && !needed.has(c.field)) {
        needed.add(c.field);
        collect(byId.get(c.field)?.condition ?? null);
      }
    };
    for (const f of this.spec.fields) if (f.section === sectionId) collect(f.condition);

    for (let guard = 0; guard < this.spec.fields.length; guard++) {
      const f = this.currentField;
      // Stop at the target, after opening its own leading gates ("Is there a PERSON 2?").
      if (!f || order(f.section) > target || (order(f.section) === target && !(f.kind === "gate" && !f.clientOnly && needed.has(f.id)))) break;
      if (f.kind === "gate") this.progress = { ...this.progress, answers: { ...this.progress.answers, [f.id]: needed.has(f.id) ? "yes" : "no" } };
      else this.progress = { ...this.progress, done: [...this.progress.done, f.id] };
      this.trail.push(f.id);
    }
    this.lastSection = null;
    this.phase = "form";
    return [this.say([this.p.jumped(section.title), await this.resumeText()].join(" "))];
  }

  private undoLast(): string | undefined {
    const last = this.trail.pop();
    if (!last) return undefined;
    const answers = { ...this.progress.answers };
    delete answers[last];
    this.progress = { answers, done: this.progress.done.filter((id) => id !== last) };
    this.rowDetails.delete(last);
    return last;
  }

  private async goBack(): Promise<Output[]> {
    if (!this.trail.length && this.choices.length > 1 && this.phase === "form") {
      this.phase = "pick_form";
      this.lastSection = null;
      return [this.say(this.p.pickForm)];
    }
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
      return [this.fp.finished, this.p.finishedPrompt].join(" ");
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
    if (newSection) parts.push(p.section(section.number, section.title), p.page(speakPage(pageName(this.spec, field.page), this.lang)));
    const label = sentence([field.number ? speakNumber(field.number, this.lang) : null, speakLabel(field.label)].filter(Boolean).join(" "));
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
    const where = section.number ? `Section ${section.number}` : section.title;
    if (field.clientOnly) parts.push(field.appOnly ? p.healthGateAppOnly(where) : p.medicalGate(where));
    else if (en) parts.push(phonePlain(field.plain));
    else parts.push(await this.explain(field));
    if (field.sensitive === "id_number") parts.push(p.idNumber);
    if (newSection && field.repeatNote && en) parts.push(field.repeatNote);

    if (field.kind === "gate") {
      if (!field.clientOnly) parts.push(p.gatePrompt);
    } else if (field.kind === "info") parts.push(p.infoHint);
    else if (!field.required) parts.push(p.optional);
    else if (isCheckboxQuestion(field) || field.ifYes) parts.push(p.gatePrompt);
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
    if (this.phase !== "offer_transfer") {
      this.returnTo = this.phase === "have_form" || this.phase === "pick_form" || this.phase === "no_form" ? this.phase : this.currentField ? "form" : "finished";
    }
    this.phase = "offer_transfer";
    return [this.say([lead, speakContacts(contactsFor(this.spec), this.lang), this.fp.offerTransfer].filter(Boolean).join(" "))];
  }

  private transfer(): Output[] {
    this.phase = "ended";
    return [this.say(this.fp.transferring), { type: "end", transfer: transferNumber(this.spec) }];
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
      out.push(this.say(
        this.phase === "have_form" ? (this.choices.length > 1 ? p.switchedAny : p.switched)
        : this.phase === "pick_form" ? (this.hasForm ? p.pickForm : p.pickFormNoForm)
        : this.phase === "no_form" ? this.fp.noForm
        : this.fp.offerTransfer,
      ));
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
