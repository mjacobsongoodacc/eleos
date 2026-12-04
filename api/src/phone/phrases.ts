/**
 * Everything the phone line says that doesn't come from the model. English and Spanish.
 * The Spanish is a plain-language draft: have a native speaker check it before launch.
 */
import type { Contact } from "../data/counselors.js";

export type PhoneLang = "en" | "es";

/** Phone numbers read digit by digit, so text-to-speech doesn't say "one billion...". */
export function speakPhone(phone: string): string {
  const groups = phone.replace(/[^\d-]/g, "").split("-").filter(Boolean);
  return groups.map((g) => g.split("").join(" ")).join(", ");
}

/** "First name / Middle initial / Last name" reads better aloud as a list. */
export function speakLabel(label: string): string {
  return label
    .replace(/\s*\(mm\/dd\/yyyy\)/gi, "")
    .replace(/\$/g, "amount")
    .replace(/\s*\/\s*/g, ", ")
    .replace(/\s*\((?:Sr\.|optional)[^)]*\)/gi, "")
    .replace(/:\s*(?=,|$)/g, "")
    .replace(/\s#/g, " number")
    .replace(/\s+/g, " ")
    .trim();
}

const CONTACT_SHORT: Record<string, Record<PhoneLang, string>> = {
  laship: { en: "LaSHIP, Louisiana's free Medicare counselors", es: "LaSHIP, consejeros gratuitos de Medicare en Luisiana" },
  louisiana_answers: { en: "Louisiana Answers", es: "Louisiana Answers" },
  medicaid: { en: "Louisiana Medicaid, weekdays 8 to 4 30", es: "Medicaid de Luisiana, de lunes a viernes, de 8 a 4 y media" },
};

const en = {
  // Spoken by Twilio as soon as the call connects (welcomeGreeting), so it's in the TwiML, not the session.
  welcome:
    "Hi, this is Eleos, an automated guide. I'll help you fill out Louisiana's paper application for the Medicare Savings Program, one question at a time. Para español, oprima 2. " +
    "Please never say your Social Security number or Medicare number out loud on this call. I don't need them. " +
    "Do you have the paper application and a pen in front of you? Say yes or no.",
  haveFormAgain: "Do you have the paper application in front of you? Say yes, or press 1. Say no, or press 2.",
  switched: "",
  explainRequest: "What does this question mean, and where do I find the answer?",
  previewStart: "Okay. I'll go over the questions so you know what to gather. Say done to hear the next one.",
  section: (number: string, title: string) => (number ? `Section ${number}, ${title}.` : `${title}.`),
  page: (where: string) => `On ${where}.`,
  gatePrompt: "Say yes or no.",
  writeHintLong: "Write it on the form, then say done. If you have a question, just ask.",
  writeHintShort: "Say done when it's written.",
  infoHint: "Say done when you've read it.",
  optional: "This one is optional. Say done when you're finished, or say skip.",
  idNumber: "Don't say it out loud.",
  checkBox: (yes: boolean) => `Okay, check ${yes ? "Yes" : "No"} on the form.`,
  rowYes: "Check Yes, then write who owns it, what it is, and about how much it's worth. No account numbers. Say done when it's written.",
  rowNo: "Okay, check No.",
  rowIntro: "For each line of this table, check Yes or No. If Yes, also write who owns it, what it is, and about how much it's worth. Don't write account numbers.",
  notYet: "Take your time. Say done when it's written, or ask me a question.",
  okay: "Okay. Say done once it's written.",
  skipRequired: "This one is needed for your application. If you're stuck, say help and I'll give you a free counselor's number.",
  wentBack: "Okay, going back.",
  nothingToGoBackTo: "We're at the first question.",
  repeatNothing: "Let's keep going.",
  masked: "Please don't say that number out loud. Just write it on the paper form.",
  stillThere: "Are you still there? Take your time. Say done when you're ready, or say repeat.",
  idleGoodbye: "I haven't heard anything for a while, so I'll hang up now. You can call back any time. Goodbye.",
  timeLimit: "We've reached the time limit for one call. You can call back any time. Goodbye.",
  helpIntro: "Here is free help.",
  contact: (name: string, phone: string) => `${name}, at ${phone}.`,
  noTransfer: "Okay, let's keep going.",
  finishedPrompt: "Say repeat to hear the address again, ask me a question, or say goodbye.",
  medicalGate: (where: string) =>
    `Check Yes or No on the paper form. Then tell me yes or no, so I know whether to go over the rest of ${where}. I won't ask about your care or your bills.`,
  healthGateAppOnly: (where: string) =>
    `Just tell me yes or no, so I know whether to go over ${where}. I won't ask anything else about anyone's health.`,
  welcomeAny:
    "Hi, this is Eleos, an automated guide. I'll help you fill out a Louisiana paper application for Medicaid or the Medicare Savings Program, one question at a time. Para español, oprima 2. " +
    "Please never say your Social Security number, Medicare number, or any ID number out loud on this call. I don't need them. " +
    "Do you have the paper application and a pen in front of you? Say yes or no.",
  switchedAny: "",
  pickForm:
    "Which application is it? If it's the Medicare Savings Program application, which helps pay Medicare costs, say Medicare Savings, or press 1. " +
    "If it's the full Medicaid application, called Application for Health Coverage, say full Medicaid, or press 2.",
  pickFormNoForm:
    "No problem. Which application do you need? For help paying Medicare costs, say Medicare Savings, or press 1. For full Medicaid coverage, say full Medicaid, or press 2.",
  pickFormAgain: "Sorry, which one? Say Medicare Savings, or press 1. Say full Medicaid, or press 2.",
  checkYesThen: (what: string) => `Check Yes, then ${what}. Say done when it's written.`,
  jumped: (title: string) => `Okay, skipping to ${title}.`,
  goodbye: "Thank you for calling Eleos. Good luck with your application. Goodbye.",
  trouble: "Sorry, I'm having trouble right now.",
  busy: "Sorry, all of our lines are busy right now. Please call back in a few minutes. Goodbye.",
  lostCall: "Sorry, I lost track of this call. Please call back. Goodbye.",
};

const es: typeof en = {
  welcome: "",
  haveFormAgain: "¿Tiene la solicitud en papel frente a usted? Diga sí, u oprima 1. Diga no, u oprima 2.",
  switched:
    "Muy bien, seguimos en español. Por favor, nunca diga en voz alta su número de Seguro Social ni su número de Medicare. No los necesito. " +
    "¿Tiene la solicitud en papel y un bolígrafo frente a usted? Diga sí o no.",
  explainRequest: "¿Qué significa esta pregunta y dónde encuentro la respuesta? Explíquelo en una o dos oraciones.",
  previewStart: "Muy bien. Repasaré las preguntas para que sepa qué reunir. Diga listo para escuchar la siguiente.",
  section: (number: string, title: string) => (number ? `Sección ${number}, "${title}".` : `"${title}".`),
  page: (where: string) => `En ${where}.`,
  gatePrompt: "Diga sí o no.",
  writeHintLong: "Escríbalo en el formulario y luego diga listo. Si tiene una pregunta, solo pregunte.",
  writeHintShort: "Diga listo cuando lo haya escrito.",
  infoHint: "Diga listo cuando lo haya leído.",
  optional: "Esta pregunta es opcional. Diga listo cuando termine, o diga saltar.",
  idNumber: "No lo diga en voz alta.",
  checkBox: (yes: boolean) => `Muy bien, marque "${yes ? "Yes" : "No"}" en el formulario.`,
  rowYes: 'Marque "Yes" y escriba quién es el dueño, qué es y más o menos cuánto vale. Sin números de cuenta. Diga listo cuando lo haya escrito.',
  rowNo: 'Muy bien, marque "No".',
  rowIntro: 'En cada línea de esta tabla, marque "Yes" o "No". Si marca "Yes", escriba también quién es el dueño, qué es y más o menos cuánto vale. No escriba números de cuenta.',
  notYet: "Tómese su tiempo. Diga listo cuando lo haya escrito, o hágame una pregunta.",
  okay: "Muy bien. Diga listo cuando lo haya escrito.",
  skipRequired: "Esta pregunta es necesaria para su solicitud. Si no sabe qué poner, diga ayuda y le daré el número de un consejero gratuito.",
  wentBack: "Muy bien, regresamos.",
  nothingToGoBackTo: "Estamos en la primera pregunta.",
  repeatNothing: "Sigamos.",
  masked: "Por favor, no diga ese número en voz alta. Solo escríbalo en el formulario de papel.",
  stillThere: "¿Sigue ahí? Tómese su tiempo. Diga listo cuando esté listo, o diga repita.",
  idleGoodbye: "No he escuchado nada en un rato, así que voy a colgar. Puede volver a llamar cuando quiera. Adiós.",
  timeLimit: "Llegamos al límite de tiempo de una llamada. Puede volver a llamar cuando quiera. Adiós.",
  helpIntro: "Aquí tiene ayuda gratuita.",
  contact: (name: string, phone: string) => `${name}, al ${phone}.`,
  noTransfer: "Muy bien, sigamos.",
  finishedPrompt: "Diga repita para escuchar la dirección otra vez, hágame una pregunta, o diga adiós.",
  medicalGate: (where: string) =>
    `Marque "Yes" o "No" en el formulario de papel. Luego dígame sí o no, para saber si repasamos el resto de ${where.replace(/^Section /, "la Sección ")}. No le preguntaré sobre su atención médica ni sus facturas.`,
  healthGateAppOnly: (where: string) =>
    `Solo dígame sí o no, para saber si repasamos "${where}". No le preguntaré nada más sobre la salud de nadie.`,
  welcomeAny: "",
  switchedAny:
    "Muy bien, seguimos en español. Por favor, nunca diga en voz alta un número de Seguro Social, de Medicare ni ningún otro número de identificación. No los necesito. " +
    "¿Tiene la solicitud en papel y un bolígrafo frente a usted? Diga sí o no.",
  pickForm:
    "¿Cuál solicitud es? Si es la del Programa de Ahorros de Medicare, que ayuda a pagar los costos de Medicare, diga ahorros de Medicare, u oprima 1. " +
    'Si es la solicitud completa de Medicaid, llamada "Application for Health Coverage", diga Medicaid completo, u oprima 2.',
  pickFormNoForm:
    "No hay problema. ¿Qué solicitud necesita? Para ayuda con los costos de Medicare, diga ahorros de Medicare, u oprima 1. Para cobertura completa de Medicaid, diga Medicaid completo, u oprima 2.",
  pickFormAgain: "Perdón, ¿cuál? Diga ahorros de Medicare, u oprima 1. Diga Medicaid completo, u oprima 2.",
  checkYesThen: () => 'Marque "Yes" y escriba lo que pide el formulario. Diga listo cuando lo haya escrito.',
  jumped: (title: string) => `Muy bien, pasamos a "${title}".`,
  goodbye: "Gracias por llamar a Eleos. Mucha suerte con su solicitud. Adiós.",
  trouble: "Lo siento, tengo problemas en este momento.",
  busy: "Lo siento, todas las líneas están ocupadas. Por favor vuelva a llamar en unos minutos. Adiós.",
  lostCall: "Lo siento, perdí esta llamada. Por favor vuelva a llamar. Adiós.",
};

export const PHRASES: Record<PhoneLang, typeof en> = { en, es };

/** The counselor contacts read aloud, LaSHIP first, the same order the app's card uses. */
export function speakContacts(contacts: Contact[], lang: PhoneLang): string {
  const p = PHRASES[lang];
  return [p.helpIntro, ...contacts.map((c) => p.contact(CONTACT_SHORT[c.id]?.[lang] ?? c.name, speakPhone(c.phone)))].join(" ");
}

/** E.164 for the numbers the call may be transferred to. Only counselors on the list can be dialed. */
export function e164(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.length === 11 && digits.startsWith("1") ? `+${digits}` : `+1${digits}`;
}

/** "7a" -> "Question 7a." and "2-7" -> "Questions 2 to 7.", so callers can find the line on paper. */
export function speakNumber(n: string, lang: PhoneLang): string {
  const [a, b] = n.split("-");
  if (b) return lang === "es" ? `Preguntas ${a} a ${b}.` : `Questions ${a} to ${b}.`;
  return lang === "es" ? `Pregunta ${a}.` : `Question ${a}.`;
}

/** "page 2", "Appendix A", "the cover page" in the caller's language. */
export function speakPage(where: string, lang: PhoneLang): string {
  if (lang === "en") return where;
  return where
    .replace(/^page (\d+)$/, "la página $1")
    .replace(/^Appendix (\w)$/, "el Apéndice $1")
    .replace(/^the cover page$/, "la portada")
    .replace(/^the Employer Coverage Tool$/, 'la hoja "Employer Coverage Tool"');
}

type FormLines = { picked: string; start: string; noForm: string; offerTransfer: string; transferring: string; finished: string };

/** What the call says that depends on the form. Keyed by FormSpec.id. */
const FORM_LINES: Record<string, Record<PhoneLang, FormLines>> = {
  "la-bhsf-1mb": {
    en: {
      picked: "Okay, the Medicare Savings Program application, Form 1 M B.",
      start:
        "Great. Keep your Medicare card, your Social Security award letter, and a recent bank statement nearby. " +
        "After you write each answer, say done, or press pound. You can say repeat, go back, or help at any time. Let's start.",
      noForm:
        "No problem. LaSHIP, Louisiana's free Medicare counselors, can mail you the form and help you fill it out. " +
        "Would you like me to connect you to them now? Say yes or no. If you say no, I'll go over the questions anyway so you know which papers to gather.",
      offerTransfer: "Would you like me to connect you to LaSHIP now? Say yes or no.",
      transferring: "Connecting you to LaSHIP now. Please hold.",
      finished:
        "That's every question. Now sign and date page 5 if you haven't. You can mail it to: Medicaid Application Office, P O Box 9 1 2 7 8, Baton Rouge, Louisiana, 7 0 8 2 1. " +
        "Or fax it to 1 8 7 7, 5 2 3, 2 9 8 7. Keep a copy, and watch your mailbox for Medicaid's decision.",
    },
    es: {
      picked: "Muy bien, la solicitud del Programa de Ahorros de Medicare, el formulario 1 M B.",
      start:
        "Muy bien. Tenga a la mano su tarjeta de Medicare, su carta de beneficios del Seguro Social y un estado de cuenta bancario reciente. " +
        "Después de escribir cada respuesta, diga listo, u oprima la tecla de número. Puede decir repita, atrás o ayuda en cualquier momento. Empecemos.",
      noForm:
        "No hay problema. LaSHIP, los consejeros gratuitos de Medicare en Luisiana, pueden enviarle el formulario y ayudarle a llenarlo. " +
        "¿Quiere que lo comunique con ellos ahora? Diga sí o no. Si dice que no, repasaré las preguntas para que sepa qué papeles reunir.",
      offerTransfer: "¿Quiere que lo comunique con LaSHIP ahora? Diga sí o no.",
      transferring: "Le comunico con LaSHIP ahora. Por favor espere.",
      finished:
        "Esas son todas las preguntas. Ahora firme y ponga la fecha en la página 5 si no lo ha hecho. Puede enviarla por correo a: Medicaid Application Office, P O Box 9 1 2 7 8, Baton Rouge, Luisiana, 7 0 8 2 1. " +
        "O por fax al 1 8 7 7, 5 2 3, 2 9 8 7. Guarde una copia y espere la decisión de Medicaid por correo.",
    },
  },
  "la-bhsf-1a": {
    en: {
      picked: "Okay, the full Medicaid application, Form 1 A. If that's the wrong one, say go back.",
      start:
        "Great. For everyone you're listing, keep pay stubs, tax information, and any health insurance cards nearby. " +
        "After you write each answer, say done, or press pound. You can say repeat, go back, or help at any time. " +
        "This form is long. If you need to stop and call back, say start at person 2, or start at step 3, to pick up where you left off. Let's start.",
      noForm:
        "No problem. You can print it or apply online at medicaid dot l a dot gov, or Louisiana Medicaid can mail you the form and help you fill it out. " +
        "Would you like me to connect you to Louisiana Medicaid now? Say yes or no. If you say no, I'll go over the questions anyway so you know which papers to gather.",
      offerTransfer: "Would you like me to connect you to Louisiana Medicaid now? Say yes or no.",
      transferring: "Connecting you to Louisiana Medicaid now. Please hold.",
      finished:
        "That's every question. Sign and date page 11 if you haven't, and include any appendices you filled out. " +
        "Mail it to: Medicaid Application Office, P O Box 9 1 2 7 8, Baton Rouge, Louisiana, 7 0 8 2 1. Or fax it to 1 8 7 7, 5 2 3, 2 9 8 7. " +
        "Keep a copy. Medicaid will follow up within 1 to 2 weeks.",
    },
    es: {
      picked: "Muy bien, la solicitud completa de Medicaid, el formulario 1 A. Si no es esa, diga atrás.",
      start:
        "Muy bien. Para cada persona de la solicitud, tenga a la mano talones de pago, información de impuestos y tarjetas de seguro médico. " +
        "Después de escribir cada respuesta, diga listo, u oprima la tecla de número. Puede decir repita, atrás o ayuda en cualquier momento. " +
        "Este formulario es largo. Si necesita parar y volver a llamar, diga empezar en la persona 2, o empezar en el paso 3, para seguir donde se quedó. Empecemos.",
      noForm:
        "No hay problema. Puede imprimirla o solicitar en línea en medicaid punto l a punto gov, o Medicaid de Luisiana puede enviarle el formulario y ayudarle a llenarlo. " +
        "¿Quiere que lo comunique con Medicaid de Luisiana ahora? Diga sí o no. Si dice que no, repasaré las preguntas para que sepa qué papeles reunir.",
      offerTransfer: "¿Quiere que lo comunique con Medicaid de Luisiana ahora? Diga sí o no.",
      transferring: "Le comunico con Medicaid de Luisiana ahora. Por favor espere.",
      finished:
        "Esas son todas las preguntas. Firme y ponga la fecha en la página 11 si no lo ha hecho, e incluya los apéndices que llenó. " +
        "Envíela por correo a: Medicaid Application Office, P O Box 9 1 2 7 8, Baton Rouge, Luisiana, 7 0 8 2 1. O por fax al 1 8 7 7, 5 2 3, 2 9 8 7. " +
        "Guarde una copia. Medicaid se comunicará con usted en 1 a 2 semanas.",
    },
  },
};

export function formPhrases(specId: string, lang: PhoneLang): FormLines {
  return (FORM_LINES[specId] ?? FORM_LINES["la-bhsf-1mb"])[lang];
}
