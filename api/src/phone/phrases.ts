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
  start:
    "Great. Keep your Medicare card, your Social Security award letter, and a recent bank statement nearby. " +
    "After you write each answer, say done, or press pound. You can say repeat, go back, or help at any time. Let's start.",
  noForm:
    "No problem. LaSHIP, Louisiana's free Medicare counselors, can mail you the form and help you fill it out. " +
    "Would you like me to connect you to them now? Say yes or no. If you say no, I'll go over the questions anyway so you know which papers to gather.",
  previewStart: "Okay. I'll go over the questions so you know what to gather. Say done to hear the next one.",
  section: (number: string, title: string) => (number ? `Section ${number}, ${title}.` : `${title}.`),
  page: (n: number) => `On page ${n}.`,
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
  offerTransfer: "Would you like me to connect you to LaSHIP now? Say yes or no.",
  transferring: "Connecting you to LaSHIP now. Please hold.",
  noTransfer: "Okay, let's keep going.",
  finished:
    "That's every question. Now sign and date page 5 if you haven't. You can mail it to: Medicaid Application Office, P O Box 9 1 2 7 8, Baton Rouge, Louisiana, 7 0 8 2 1. " +
    "Or fax it to 1 8 7 7, 5 2 3, 2 9 8 7. Keep a copy, and watch your mailbox for Medicaid's decision.",
  finishedPrompt: "Say repeat to hear the address again, ask me a question, or say goodbye.",
  medicalGate:
    "Check Yes or No on the paper form. Then tell me yes or no, so I know whether to go over the rest of Section 7. I won't ask about your care or your bills.",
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
  start:
    "Muy bien. Tenga a la mano su tarjeta de Medicare, su carta de beneficios del Seguro Social y un estado de cuenta bancario reciente. " +
    "Después de escribir cada respuesta, diga listo, u oprima la tecla de número. Puede decir repita, atrás o ayuda en cualquier momento. Empecemos.",
  noForm:
    "No hay problema. LaSHIP, los consejeros gratuitos de Medicare en Luisiana, pueden enviarle el formulario y ayudarle a llenarlo. " +
    "¿Quiere que lo comunique con ellos ahora? Diga sí o no. Si dice que no, repasaré las preguntas para que sepa qué papeles reunir.",
  explainRequest: "¿Qué significa esta pregunta y dónde encuentro la respuesta? Explíquelo en una o dos oraciones.",
  previewStart: "Muy bien. Repasaré las preguntas para que sepa qué reunir. Diga listo para escuchar la siguiente.",
  section: (number: string, title: string) => (number ? `Sección ${number}, "${title}".` : `"${title}".`),
  page: (n: number) => `En la página ${n}.`,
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
  offerTransfer: "¿Quiere que lo comunique con LaSHIP ahora? Diga sí o no.",
  transferring: "Le comunico con LaSHIP ahora. Por favor espere.",
  noTransfer: "Muy bien, sigamos.",
  finished:
    "Esas son todas las preguntas. Ahora firme y ponga la fecha en la página 5 si no lo ha hecho. Puede enviarla por correo a: Medicaid Application Office, P O Box 9 1 2 7 8, Baton Rouge, Luisiana, 7 0 8 2 1. " +
    "O por fax al 1 8 7 7, 5 2 3, 2 9 8 7. Guarde una copia y espere la decisión de Medicaid por correo.",
  finishedPrompt: "Diga repita para escuchar la dirección otra vez, hágame una pregunta, o diga adiós.",
  medicalGate:
    'Marque "Yes" o "No" en el formulario de papel. Luego dígame sí o no, para saber si repasamos el resto de la Sección 7. No le preguntaré sobre su atención médica ni sus facturas.',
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
