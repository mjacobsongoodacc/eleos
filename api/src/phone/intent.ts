/**
 * What a caller's words (or keypad press) mean, decided by code before the model sees anything.
 * Only short utterances count as commands: "yes, but what counts as income?" is a question.
 */
export type Intent = "yes" | "no" | "done" | "skip" | "repeat" | "back" | "help" | "goodbye" | "spanish" | "okay" | "question" | "empty";

/** Keypad: 1 yes, 2 no, # done, * repeat, 0 a person. 2 during the greeting means Spanish (handled by the session). */
export function dtmfIntent(digit: string): Intent | null {
  switch (digit) {
    case "1": return "yes";
    case "2": return "no";
    case "#": return "done";
    case "*": return "repeat";
    case "0": return "help";
    default: return null;
  }
}

export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u2018\u2019`]/g, "'")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}' ]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Whole-utterance matches. Order matters: the first list that matches wins.
const PATTERNS: [Exclude<Intent, "question" | "empty">, RegExp][] = [
  ["goodbye", /^(?:(?:ok(?:ay)? |thank you |thanks )?(?:good ?bye|bye(?: bye)?|hang up|i'?m (?:all )?done for (?:today|now)|that'?s all(?: for (?:today|now))?|stop(?: the call)?|end (?:the )?call)|adios|hasta luego|terminar (?:la )?llamada|cuelgue)(?: thank you| thanks| gracias)?$/],
  ["spanish", /^(?:espanol|en espanol|spanish|habla espanol|hablo espanol|quiero espanol)$/],
  ["help", /^(?:(?:i )?(?:need |want )?(?:some )?help(?: please| me)?|(?:can i |i want to |i'?d like to |let me )?(?:talk|speak) (?:to|with) (?:a |an |some)?(?:person|human|real person|someone|counselor|agent|operator|representative)(?: please)?|(?:a )?(?:person|human|counselor|operator|representative|agent)(?: please)?|transfer me|ayuda|necesito ayuda|(?:quiero )?hablar con (?:una )?persona|(?:un )?consejero|operador(?:a)?)$/],
  ["repeat", /^(?:(?:can you |could you |please )?(?:repeat|say) (?:that|it|again|that again)(?: please)?|repeat(?: (?:that|please|the question))?|what|what did you say|pardon|come again|sorry|huh|again|one more time|repita(?:lo)?(?: por favor)?|otra vez|como|que dijo|perdon)$/],
  ["back", /^(?:(?:go |going )?back|go back (?:one|a question)|previous(?: question)?|last question|undo|atras|regresar|anterior|volver)$/],
  ["skip", /^(?:skip(?: it| that| this(?: one)?)?(?: please)?|leave it blank|i'?ll leave it blank|pass|saltar|omitir|siguiente pregunta)$/],
  ["done", /^(?:(?:ok(?:ay)? |alright |all right |yes |yeah )?(?:done|i'?m done|all done|i did it|did it|finished|i'?m finished|i wrote it(?: down)?|wrote it|written|got it(?: written)?|ready|i'?m ready|next|next (?:one|question)|(?:i )?(?:checked|marked) it|all set|move on|let'?s move on|go on|continue|listo|ya esta|ya lo escribi|lo escribi|termine|hecho|siguiente|continuar)(?: (?:now|please|thanks|thank you|por favor|gracias))?)$/],
  ["yes", /^(?:(?:oh |well |um |uh )?(?:yes|yeah|yep|yup|ya|yea|sure|correct|right|that'?s right|i do|i am|i have|we do|we are|uh huh|affirmative|of course|absolutely|si|claro|correcto|asi es)(?: (?:i do|i am|i have(?: it)?|i'?ve got it|i got it|got it|it is|ma'?am|sir|please|senor|senora|lo tengo))*)$/],
  ["no", /^(?:(?:oh |well |um |uh )?(?:no|nope|nah|not really|i don'?t|i do not|i'?m not|i am not|we don'?t|we're not|i haven'?t|none|no it'?s not|negative|no tengo|no lo tengo|todavia no|para nada)(?: (?:i don'?t|i do not|i don'?t have it|not yet|ma'?am|sir|senor|senora))*)$/],
  ["okay", /^(?:ok(?:ay)?|alright|all right|mhm|mm ?hmm|hmm|got it|i see|understood|bueno|esta bien|de acuerdo|entendido|vale)$/],
];

export function speechIntent(text: string): Intent {
  const t = normalize(text);
  if (!t) return "empty";
  if (t.split(" ").length > 8) return "question";
  for (const [intent, re] of PATTERNS) if (re.test(t)) return intent;
  return "question";
}

/**
 * Which form the caller named: "Medicare Savings" or "full Medicaid". Medicare and Medicaid sound alike,
 * so the specific words win: "full", "health coverage" or "1-A" mean Medicaid; "savings" or "1-MB" mean
 * the Medicare Savings Program; a bare "Medicaid" or "Medicare" decides only when nothing else does.
 */
export function formChoice(text: string): string | null {
  const t = normalize(text);
  if (!t || t.split(" ").length > 12) return null;
  if (/\b(?:full|whole|regular|long|health coverage|1 ?a|one a|completo|completa|cobertura)\b/.test(t)) return "la-bhsf-1a";
  if (/\b(?:savings?|msp|1 ?mb|one m ?b|short|ahorros?|qmb)\b/.test(t)) return "la-bhsf-1mb";
  if (/\bmedicaid\b/.test(t)) return "la-bhsf-1a";
  if (/\bmedicare\b/.test(t)) return "la-bhsf-1mb";
  return null;
}

const NUMBER_WORDS: Record<string, string> = {
  one: "1", won: "1", two: "2", to: "2", too: "2", three: "3", four: "4", for: "4", five: "5", six: "6", seven: "7", eight: "8",
  uno: "1", dos: "2", tres: "3", cuatro: "4", cinco: "5", seis: "6", siete: "7", ocho: "8",
};
const LETTER_WORDS: Record<string, string> = { a: "A", ay: "A", b: "B", be: "B", bee: "B", c: "C", see: "C", sea: "C", d: "D", dee: "D", e: "E" };

/**
 * "Start at person 2", "skip to step 4", "go to appendix D", "empezar en la persona 2": the section id to
 * jump to, or null. Needs a verb, so a bare "two" stays an ordinary answer.
 */
export function jumpTarget(text: string, spec: { sections: { id: string; number: string; title: string }[] }): string | null {
  const t = normalize(text);
  const m = t.match(
    /^(?:(?:can (?:we|i) |let'?s |please |i want to |i'?d like to |i need to )?(?:start|go|skip|jump|move|pick up|continue|resume|empezar|empiece|empecemos|ir|vaya|vamos|saltar|seguir|continuar)(?: (?:back|ahead|forward))?(?: (?:at|to|with|from|on|en|a|al|con|desde|por))? (?:the |la |el )?)(person|step|section|appendix|persona|paso|seccion|apendice) (\w+)(?: please| por favor)?$/,
  );
  if (!m) return null;
  const [, kind, raw] = m;
  const has = (id: string) => (spec.sections.some((s) => s.id === id) ? id : null);
  if (kind === "appendix" || kind === "apendice") {
    const letter = LETTER_WORDS[raw];
    return letter ? has(`app${letter}`) : null;
  }
  const n = /^\d+$/.test(raw) ? raw : NUMBER_WORDS[raw];
  if (!n) return null;
  if (kind === "person" || kind === "persona") return has(`p${n}`);
  // "Step 3" on the full Medicaid form, "Section 3" on the Medicare Savings form: accept either word.
  const s = spec.sections.find((x) => x.number === n || x.title.startsWith(`Step ${n}:`) || x.title.startsWith(`Step ${n},`));
  return s?.id ?? null;
}
