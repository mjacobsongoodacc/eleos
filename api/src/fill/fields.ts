/**
 * The fields on the first two printed pages of BHSF Form 1-A (Rev. 3/1/2026): page 1 (Step 1, PDF page 3)
 * and page 2 (Step 2, Person 1, PDF page 4), mapped to the PDF's own AcroForm field names.
 *
 * This is the agent-assist path: a call-center rep talks with the caller, Eleos reads the transcript and
 * proposes a value for each field, the rep confirms each one, and a person submits. Code (not the model)
 * decides which fields exist, which apply, and which are never filled from a call.
 *
 * paperOnly: SSN and immigration/citizenship document numbers. Never extracted, never sent to the model
 * (the privacy filter masks SSNs in the transcript first), always left blank for the person to write.
 */
export type FillKind = "text" | "date" | "yesno" | "choice" | "multi";

export type When = { field: string; equals: string } | { all: When[] };

export type FillField = {
  id: string;
  /** Printed page number (1 or 2). The name sits on both, as one PDF field. */
  page: 1 | 2;
  /** Printed question number, e.g. "7a" */
  number: string;
  label: string;
  kind: FillKind;
  /** AcroForm field name. For multi, see `boxes`. */
  pdf?: string;
  /** choice / multi: the allowed values. For multi, value -> checkbox field name. */
  options?: string[];
  boxes?: Record<string, string>;
  /** Extra guidance for the model (format, what counts). */
  hint?: string;
  /** Must have a value for the page to be complete (when it applies). */
  required: boolean;
  /** Only applies when this holds. */
  when?: When;
  paperOnly?: boolean;
  /** Health questions: filled like any other answer, but never echoed to logs. */
  health?: boolean;
  /** What the rep can say to get the answer. */
  ask: string;
};

const coverage: When = { field: "needs_coverage", equals: "yes" };
const and = (...w: When[]): When => ({ all: w });
const yn = (id: string, page: 1 | 2, number: string, label: string, pdf: string, ask: string, extra: Partial<FillField> = {}): FillField => ({
  id, page, number, label, kind: "yesno", pdf, required: true, ask, ...extra,
});

export const FIELDS: FillField[] = [
  // ---------- Page 1: Step 1, tell us about yourself ----------
  { id: "name", page: 1, number: "1", label: "First name, Middle name, Last name, & Suffix", kind: "text",
    pdf: "1 First name Middle name Last name & Suffix", required: true,
    hint: "Full legal name in the order First Middle Last Suffix, e.g. \"Marcus Anthony Williams Jr.\". Use the spelling the caller spelled out, if they spelled it.",
    ask: "Can I get your full legal name, and spell your last name for me?" },
  { id: "home_address", page: 1, number: "2", label: "Home address (Leave blank if you don't have one)", kind: "text",
    pdf: "2 Home address Leave blank if you dont have one", required: false,
    hint: "Street number and street only. No apartment, city, state or ZIP.", ask: "What's your home street address?" },
  { id: "home_apt", page: 1, number: "3", label: "Apartment or suite number", kind: "text", pdf: "3 Apartment or suite number", required: false,
    ask: "Is there an apartment or unit number?" },
  { id: "home_city", page: 1, number: "4", label: "City", kind: "text", pdf: "4 City", required: true, ask: "What city is that in?" },
  { id: "home_state", page: 1, number: "5", label: "State", kind: "text", pdf: "5 State", required: true,
    hint: "Two-letter postal code, e.g. LA.", ask: "And the state?" },
  { id: "home_zip", page: 1, number: "6", label: "ZIP code", kind: "text", pdf: "6 ZIP code", required: true,
    hint: "5 digits, or ZIP+4 if given.", ask: "What's the ZIP code?" },
  { id: "home_parish", page: 1, number: "7", label: "Parish", kind: "text", pdf: "7 Parish", required: true,
    hint: "Louisiana parish name without the word Parish, e.g. Orleans. Only if the caller said it.", ask: "Which parish do you live in?" },
  { id: "mail_different", page: 1, number: "8", label: "Do you get mail at a different address?", kind: "yesno", required: true,
    hint: "yes if the caller gave a separate mailing address or P.O. box; no if they said mail goes to the home address.",
    ask: "Do you get your mail at that same address, or somewhere else like a P.O. box?" },
  ...([
    ["mail_address", "8", "Mailing address (if different from home address)", "8 Mailing address if different from home address", "What's the mailing address?", "Street or P.O. Box only."],
    ["mail_apt", "9", "Apartment or suite number", "9 Apartment or suite number", "Any apartment or unit number for mail?", ""],
    ["mail_city", "10", "City", "10 City", "What city is the mailing address in?", ""],
    ["mail_state", "11", "State", "11 State", "And the state for mail?", "Two-letter postal code."],
    ["mail_zip", "12", "ZIP code", "12 ZIP code", "ZIP code for the mailing address?", ""],
    ["mail_parish", "13", "Parish", "13 Parish", "Which parish is the mailing address in?", "Parish name only."],
  ] as const).map(([id, number, label, pdf, ask, hint]): FillField => ({
    id, page: 1, number, label: `Mailing: ${label}`, kind: "text", pdf, ask, ...(hint ? { hint } : {}),
    required: id === "mail_address" || id === "mail_city" || id === "mail_state" || id === "mail_zip",
    when: { field: "mail_different", equals: "yes" },
  })),
  { id: "phone", page: 1, number: "14", label: "Phone number", kind: "text", pdf: "14 Phone number", required: true,
    hint: "10-digit US number.", ask: "What's the best phone number to reach you?" },
  { id: "other_phone", page: 1, number: "15", label: "Other phone number", kind: "text", pdf: "15 Other phone number", required: false,
    ask: "Is there another number we can try?" },
  yn("email_opt_in", 1, "16", "Do you want to get information about this application by e-mail?",
    "Do you want to get information about this application by email", "Would you like to get updates about this application by email?",
    { required: false }),
  { id: "email", page: 1, number: "16", label: "E-mail address", kind: "text", pdf: "16 E-mail address", required: true,
    when: { field: "email_opt_in", equals: "yes" }, hint: "Lowercase, as spelled by the caller.", ask: "What email address should we use?" },
  { id: "language", page: 1, number: "17", label: "Preferred spoken or written language (if not English)", kind: "text",
    pdf: "17 What is your preferred spoken or written language if not English", required: false,
    hint: "Only a language other than English. Leave null if they prefer English.", ask: "Do you prefer a language other than English?" },

  // ---------- Page 2: Step 2, Person 1 (the caller) ----------
  { id: "dob", page: 2, number: "2", label: "Date of birth (mm/dd/yyyy)", kind: "date", pdf: "2 Date of birth mmddyyyy", required: true,
    ask: "What's your date of birth?" },
  { id: "sex", page: 2, number: "3", label: "Sex", kind: "choice", pdf: "3 Sex", options: ["Male", "Female"], required: true,
    hint: "Only if the caller said it.", ask: "For the form, should I mark male or female?" },
  { id: "ssn", page: 2, number: "4", label: "Social Security number (SSN)", kind: "text", required: false, paperOnly: true,
    ask: "Don't take this on the call: the applicant writes it on the paper form." },
  { id: "ethnicity", page: 2, number: "5", label: "If Hispanic/Latino, ethnicity (optional)", kind: "multi", required: false,
    options: ["Mexican", "Mexican American", "Chicano/a", "Puerto Rican", "Cuban", "Other"],
    boxes: { Mexican: "Mexican ", "Mexican American": "Mexican American ", "Chicano/a": "Chicanoa ", "Puerto Rican": "Puerto Rican ", Cuban: "Cuban ", Other: "Other" },
    hint: "Only if the caller said they are Hispanic/Latino. Empty list if they said they are not.", ask: "Optional: are you Hispanic or Latino?" },
  { id: "ethnicity_other", page: 2, number: "5", label: "Other ethnicity", kind: "text", pdf: "Other ethnicity", required: false,
    hint: "Only when ethnicity includes Other.", ask: "Which Hispanic or Latino background?" },
  { id: "race", page: 2, number: "6", label: "Race (optional)", kind: "multi", required: false,
    options: ["White", "Black or African American", "American Indian or Alaska Native", "Asian Indian", "Chinese", "Filipino", "Japanese", "Korean",
      "Vietnamese", "Other Asian", "Native Hawaiian", "Guamanian or Chamorro", "Samoan", "Other Pacific Islander", "Other"],
    boxes: { White: "White", "Black or African American": "Black or African", "American Indian or Alaska Native": "American Indian or",
      "Asian Indian": "Asian Indian", Chinese: "Chinese", Filipino: "Filipino", Japanese: "Japanese", Korean: "Korean", Vietnamese: "Vietnamese",
      "Other Asian": "Other Asian", "Native Hawaiian": "Native Hawaiian", "Guamanian or Chamorro": "Guamanian or Chamorro", Samoan: "Samoan",
      "Other Pacific Islander": "Other Pacific Islander", Other: "Other_2" },
    hint: "Only races the caller named.", ask: "Optional: what race would you like listed?" },
  { id: "race_other", page: 2, number: "6", label: "Other race", kind: "text", pdf: "Other race", required: false,
    hint: "Only when race includes Other.", ask: "How would you describe it?" },

  yn("files_taxes", 2, "7", "Do you plan to file a federal income tax return NEXT YEAR?", "7 Do you plan to file a federal income tax NEXT YEAR",
    "Do you plan to file a federal tax return next year?"),
  yn("tax_joint", 2, "7a", "Will you file jointly with a spouse?", "a Will you file jointly with a spouse", "Will you file jointly with a spouse?",
    { when: { field: "files_taxes", equals: "yes" }, hint: "yes if the caller said they file together with their husband, wife or spouse." }),
  { id: "tax_spouse", page: 2, number: "7a", label: "If yes, name of spouse", kind: "text", pdf: "If yes name of spouse", required: true,
    when: { field: "tax_joint", equals: "yes" }, hint: "The spouse they file with.", ask: "What's your spouse's full name?" },
  yn("tax_dependents", 2, "7b", "Will you claim any dependents on your tax return?", "b Will you claim any dependents on your tax return",
    "Will you claim anyone as a dependent?", { when: { field: "files_taxes", equals: "yes" } }),
  { id: "tax_dependent_names", page: 2, number: "7b", label: "If yes, list name(s) of dependents", kind: "text", pdf: "If yes list names of dependents",
    required: true, when: { field: "tax_dependents", equals: "yes" }, hint: "Comma-separated full names.", ask: "Who will you claim?" },
  yn("tax_claimed", 2, "7c", "Will you be claimed as a dependent on someone's tax return?", "c Will you be claimed as a dependent on someones tax return",
    "Will anyone else claim you as a dependent on their taxes?"),
  { id: "tax_filer_name", page: 2, number: "7c", label: "If yes, name of the tax filer", kind: "text", pdf: "If yes please list the name of the tax filer",
    required: true, when: { field: "tax_claimed", equals: "yes" }, ask: "Who will claim you?" },
  { id: "tax_filer_relationship", page: 2, number: "7c", label: "How are you related to the tax filer?", kind: "text",
    pdf: "How are you related to the tax filer", required: true, when: { field: "tax_claimed", equals: "yes" }, ask: "How are you related to them?" },

  yn("pregnant", 2, "8", "Are you pregnant?", "8 Are you pregnant", "Are you pregnant?",
    { health: true, required: false, hint: "Only if asked and answered. Never infer from sex." }),
  { id: "babies", page: 2, number: "8", label: "If yes, how many babies are expected?", kind: "text",
    pdf: "If yes how many babies are expected during this pregnancy", required: true, health: true,
    when: { field: "pregnant", equals: "yes" }, hint: "A number.", ask: "How many babies are expected?" },

  yn("needs_coverage", 2, "9", "Do you need health coverage?", "9 Do you need health coverage", "Do you need health coverage for yourself?"),
  yn("condition", 2, "10", "Physical, mental, or emotional health condition that limits activities (bathing, dressing, chores)?",
    "10 Do you have a physical mental or emotional health condition that causes limitations in activities",
    "Do you have a physical, mental or emotional health condition that limits daily activities like bathing, dressing or chores?",
    { when: coverage, health: true }),
  yn("facility", 2, "11", "Do you live in a medical facility or nursing home?", "11 Do you live in a medical care facility",
    "Do you live in a medical facility or nursing home?", { when: coverage, health: true }),
  yn("medical_bills", 2, "12", "Want help paying medical bills from the past 3 months?", "12 Do you want help paying for medical bills",
    "Do you want help paying medical bills from care in the past 3 months?", { when: coverage, health: true }),
  yn("caretaker", 2, "13", "Live with a child under 19 and are the main person taking care of them?",
    "13 Do you live with at least one child under the age of 19",
    "Do you live with a child under 19, and are you the main person taking care of them?", { when: coverage }),
  yn("foster_care", 2, "14", "Were you in foster care at age 18 or older?", "14 Were you in foster care at age 18 or older",
    "Were you in foster care at age 18 or older?", { when: coverage }),
  { id: "foster_state", page: 2, number: "14a", label: "If yes, in which state?", kind: "text", pdf: "a If yes in which state", required: true,
    when: and(coverage, { field: "foster_care", equals: "yes" }), hint: "Two-letter postal code.", ask: "Which state was that in?" },
  yn("foster_medicaid", 2, "14b", "Were you on Medicaid (while in foster care)?", "b Were you on Medicaid", "Were you on Medicaid then?",
    { when: and(coverage, { field: "foster_care", equals: "yes" }) }),
  { id: "foster_age", page: 2, number: "14c", label: "How old were you when you left foster care?", kind: "text",
    pdf: "c How old were you when you left foster care", required: true, when: and(coverage, { field: "foster_care", equals: "yes" }),
    hint: "A number.", ask: "How old were you when you left foster care?" },
  yn("lost_job_insurance", 2, "15", "Had insurance through a job and lost it in the past 6 months?",
    "15 Did you have insurance through a job and lose it within the past 6 months",
    "Did you have health insurance through a job and lose it in the last 6 months?", { when: coverage }),
  { id: "insurance_end_date", page: 2, number: "15a", label: "If yes, end date", kind: "date", pdf: "a If yes end date", required: true,
    when: and(coverage, { field: "lost_job_insurance", equals: "yes" }), ask: "What date did that coverage end?" },
  { id: "insurance_end_reason", page: 2, number: "15b", label: "Reason the insurance ended", kind: "text", pdf: "b Reason the insurance ended",
    required: true, when: and(coverage, { field: "lost_job_insurance", equals: "yes" }), hint: "Short, e.g. \"Laid off\".",
    ask: "Why did it end?" },
  yn("student", 2, "16", "Are you a full-time student?", "16 Are you a full time student", "Are you a full-time student?", { when: coverage }),
  yn("citizen", 2, "17", "Are you a U.S. citizen or U.S. national?", "17 Are you a US citizen or US national",
    "Are you a U.S. citizen or U.S. national?", { when: coverage }),
  yn("born_us", 2, "17", "If yes, were you born in the U.S. or a U.S. territory?", "If yes were you born in the US or a US territory",
    "Were you born in the U.S. or a U.S. territory?", { when: and(coverage, { field: "citizen", equals: "yes" }) }),
  { id: "alien_number", page: 2, number: "17a", label: "Alien number", kind: "text", required: false, paperOnly: true,
    when: and(coverage, { field: "citizen", equals: "yes" }, { field: "born_us", equals: "no" }),
    ask: "Don't take this on the call: the applicant copies it from their certificate onto the paper form." },
  { id: "certificate_type", page: 2, number: "17b", label: "Certificate type", kind: "text", pdf: " b Certificate type", required: false,
    when: and(coverage, { field: "citizen", equals: "yes" }, { field: "born_us", equals: "no" }),
    hint: "e.g. Naturalization Certificate or Certificate of Citizenship.", ask: "What kind of certificate do you have, naturalization or citizenship?" },
  { id: "certificate_number", page: 2, number: "17c", label: "Certificate number", kind: "text", required: false, paperOnly: true,
    when: and(coverage, { field: "citizen", equals: "yes" }, { field: "born_us", equals: "no" }),
    ask: "Don't take this on the call: the applicant copies it from their certificate onto the paper form." },
  yn("eligible_status", 2, "17", "If no, do you have eligible immigration status?", "If no do you have eligible immigration status",
    "Do you have an eligible immigration status?", { when: and(coverage, { field: "citizen", equals: "no" }) }),
  { id: "immigration_doc_type", page: 2, number: "17a", label: "Immigration document type", kind: "text", pdf: "a Document type", required: true,
    when: and(coverage, { field: "citizen", equals: "no" }, { field: "eligible_status", equals: "yes" }),
    hint: "e.g. Permanent Resident Card (I-551).", ask: "What kind of immigration document do you have?" },
  { id: "immigration_doc_expires", page: 2, number: "17b", label: "Document expiration date", kind: "date",
    pdf: "b Document expiration date mmddyyyy", required: false,
    when: and(coverage, { field: "citizen", equals: "no" }, { field: "eligible_status", equals: "yes" }), ask: "When does it expire?" },
  { id: "immigration_id_number", page: 2, number: "17c", label: "Alien, I-94, or SEVIS ID number", kind: "text", required: false, paperOnly: true,
    when: and(coverage, { field: "citizen", equals: "no" }, { field: "eligible_status", equals: "yes" }),
    ask: "Don't take this on the call: the applicant copies it onto the paper form." },
  { id: "immigration_card_number", page: 2, number: "17d", label: "Card or Passport number", kind: "text", required: false, paperOnly: true,
    when: and(coverage, { field: "citizen", equals: "no" }, { field: "eligible_status", equals: "yes" }),
    ask: "Don't take this on the call: the applicant copies it onto the paper form." },
  yn("since_1996", 2, "17e", "Have you lived in the U.S. since 1996?", "e Have you lived in the US since 1996", "Have you lived in the U.S. since 1996?",
    { when: and(coverage, { field: "citizen", equals: "no" }, { field: "eligible_status", equals: "yes" }) }),
  yn("veteran", 2, "17f", "Are you or your spouse or parent a veteran or active-duty member of the U.S. military?",
    "f Are you or your spouse or parent a veteran of an active duty member of the US military",
    "Are you, your spouse or a parent a veteran or active-duty military?", { when: coverage }),
];

export const FIELD_BY_ID = new Map(FIELDS.map((f) => [f.id, f]));

export type Values = Record<string, string | string[] | null>;

export function holds(w: When | undefined, values: Values): boolean {
  if (!w) return true;
  if ("all" in w) return w.all.every((x) => holds(x, values));
  const v = values[w.field];
  return typeof v === "string" && v.toLowerCase() === w.equals;
}

/** A field applies when its condition holds and every field its condition depends on applies too. */
export function applies(field: FillField, values: Values): boolean {
  if (!holds(field.when, values)) return false;
  const deps: string[] = [];
  const walk = (w?: When) => { if (!w) return; if ("all" in w) w.all.forEach(walk); else deps.push(w.field); };
  walk(field.when);
  return deps.every((d) => { const dep = FIELD_BY_ID.get(d); return !dep || applies(dep, values); });
}
