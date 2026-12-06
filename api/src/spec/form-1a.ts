/**
 * Form spec for Louisiana's full Medicaid application: BHSF Form 1-A, "Application for Health Coverage",
 * Revised 3/1/2026 (28-page PDF: cover, Steps 1-6 on printed pages 1-12, Appendices A-E, voter forms).
 *
 * Same rules as form-1mb.ts: code walks this in order, the model only explains the field it's handed,
 * the person writes every answer on paper, and nothing they write is collected.
 *
 * Structure: Step 2 repeats for up to 4 people. Person 1 is always there; persons 2-4 each open with a
 * gate ("Is there a PERSON 2?"), so a one-person application skips them. Within a person, questions
 * meant only for people who need coverage (health, foster care, citizenship) sit behind that person's
 * "needs health coverage" gate, as the paper form's own skip instruction says. Appendices appear only
 * when an earlier answer calls for them.
 *
 * `page` is the PDF page (what the web viewer shows). Phone and chat say the printed page from `pages`.
 */
import type { Condition, Field, FormSpec, Sensitivity } from "./types.js";

const C = "BHSF Form 1-A Rev. 3/1/2026";
const yes = (field: string): Condition => ({ field, equals: "yes" });
const all = (...cs: (Condition | null)[]): Condition | null => {
  const list = cs.filter((c): c is Condition => c !== null);
  return list.length === 0 ? null : list.length === 1 ? list[0] : { all: list };
};

/** PDF page -> what's printed on it, for "On page 2" on the phone. */
const PRINTED: Record<number, string> = {
  1: "the cover page", 3: "page 1", 4: "page 2", 5: "page 3", 6: "page 4", 7: "page 5", 8: "page 6", 9: "page 7",
  10: "page 8", 11: "page 9", 12: "page 10", 13: "page 11", 14: "page 12", 15: "Appendix A", 16: "the Employer Coverage Tool",
  17: "Appendix B", 19: "Appendix C", 20: "Appendix C", 21: "Appendix D", 23: "Appendix E",
};

type FieldInput = Omit<Field, "required" | "condition" | "sensitive" | "sourceDocs" | "aids" | "citation"> &
  Partial<Pick<Field, "required" | "condition" | "sensitive" | "sourceDocs" | "aids" | "citation">>;

function f(input: FieldInput): Field {
  return {
    required: true,
    condition: null,
    sensitive: "none" as Sensitivity,
    sourceDocs: [],
    aids: [],
    citation: `${C}, ${PRINTED[input.page] ?? `PDF page ${input.page}`}`,
    ...input,
  };
}

// ---------- Step 2, one person ----------
type N = 1 | 2 | 3 | 4;

function person(n: N): Field[] {
  const me = n === 1;
  const P = `PERSON ${n}`;
  const id = (s: string) => `p${n}_${s}`;
  const section = `p${n}`;
  const incomeSection = `p${n}_income`;
  const page = 2 + n * 2; // PDF pages 4, 6, 8, 10
  const incomePage = page + 1;
  const listed = me ? null : yes(id("listed"));
  const coverage = yes(id("needs_coverage"));
  // Persons 2-4 have two extra questions (5 relationship, 6 address), so their numbers run 2 higher.
  const q = (num: number, letter = "") => `${me || num <= 4 ? num : num + 2}${letter}`;
  // "Do you ..." for person 1, "Does PERSON 2 ..." for the others, as printed.
  const you = (mine: string, theirs: string) => (me ? mine : theirs);
  const w = (x: FieldInput) => f({ ...x, condition: all(listed, x.condition ?? null) });

  const fields: Field[] = [];
  if (!me) {
    fields.push(f({ id: id("listed"), section, page, kind: "gate", appOnly: true,
      condition: n === 2 ? null : yes(`p${n - 1}_listed`),
      label: `Is there a ${P} on this application?`,
      plain: n === 2
        ? "Include your spouse, your children under 21 who live with you, anyone on your tax return, and anyone else under 21 you take care of who lives with you. If it's just you, say No."
        : `Is there one more family member to list? If No, you're done with Step 2.` }));
  }

  fields.push(
    w({ id: id("name"), section, page, kind: "write", number: "1",
      label: "First name, Middle name, Last name, & Suffix",
      plain: me
        ? "You are PERSON 1. Write your own name the way it appears on your ID or Social Security card."
        : `Write ${P}'s full name the way it appears on their ID, Social Security card or birth certificate.` }),
    w({ id: id("dob"), section, page, kind: "write", number: "2", label: "Date of birth (mm/dd/yyyy)",
      plain: "Write the month, day and year, like 04/15/1980." }),
    w({ id: id("sex"), section, page, kind: "write", number: "3", label: "Sex (Male / Female)", plain: "Check one box." }),
    w({ id: id("ssn"), section, page, kind: "write", number: "4", sensitive: "id_number", required: false,
      label: "Social Security number (SSN)",
      plain: `Write the 9-digit number on the form. Do not type it or say it here. It's needed if ${you("you want", `${P} wants`)} health coverage and ${you("have", "has")} one. If not, it's optional but can speed things up.`,
      sourceDocs: ["ss_card"],
      tips: ["You don't need an SSN for family members who aren't asking for coverage."] }),
  );

  if (!me) {
    fields.push(
      w({ id: id("relationship"), section, page, kind: "write", number: "5",
        label: `Relationships: This person's relationship to: PERSON 1${n > 2 ? `, PERSON 2${n > 3 ? ", PERSON 3" : ""}` : ""}`,
        plain: `Write how ${P} is related to each person above them, for example "son" or "wife".` }),
      w({ id: id("same_address"), section, page, kind: "write", number: "6", 
        label: `Does ${P} live at the same address as you? (If no, list address)`,
        plain: "Check Yes or No. If No, write where they live." }),
    );
  }

  fields.push(
    w({ id: id("ethnicity"), section, page, kind: "write", number: q(5), required: false,
      label: "If Hispanic/Latino, ethnicity (OPTIONAL—check all that apply.)",
      plain: "Optional. You can check boxes or leave it blank. It doesn't change the application." }),
    w({ id: id("race"), section, page, kind: "write", number: q(6), required: false,
      label: "Race (OPTIONAL—check all that apply.)",
      plain: "Optional. You can check boxes or leave it blank. It doesn't change the application." }),

    // Tax filing (question 7 / 9)
    w({ id: id("files_taxes"), section, page, kind: "gate", number: q(7),
      label: you("Do you plan to file a federal income tax return NEXT YEAR?", `Does ${P} plan to file a federal income tax return NEXT YEAR?`),
      plain: "Check Yes or No on the form. You can still get coverage without filing taxes. If No, skip to question c.",
      sourceDocs: ["tax_return"] }),
    w({ id: id("tax_joint"), section, page, kind: "write", number: q(7, "a"), condition: yes(id("files_taxes")),
      ifYes: "write your spouse's name",
      label: you("a. Will you file jointly with a spouse? If yes, name of spouse", `a. Will ${P} file jointly with a spouse? If yes, name of spouse`),
      plain: "Jointly means one tax return for a married couple. Check Yes or No. If Yes, write the spouse's name." }),
    w({ id: id("tax_dependents"), section, page, kind: "write", number: q(7, "b"), condition: yes(id("files_taxes")),
      ifYes: "list the names of the dependents",
      label: you("b. Will you claim any dependents on your tax return? If yes, list name(s) of dependents", `b. Will ${P} claim any dependents on their tax return? If yes, list name(s) of dependents`),
      plain: "Dependents are people, usually children, listed on the tax return so the filer gets a tax break. Check Yes or No. If Yes, write their names." }),
    w({ id: id("tax_claimed"), section, page, kind: "write", number: q(7, "c"),
      ifYes: "write the tax filer's name and how they're related",
      label: you("c. Will you be claimed as a dependent on someone's tax return?", `c. Will ${P} be claimed as a dependent on someone's tax return?`),
      plain: "For example, a child claimed by a parent. Check Yes or No. If Yes, write the name of the person who files and how they're related." }),

    w({ id: id("pregnant"), section, page, kind: "write", number: q(8), sensitive: "health",
      label: you("Are you pregnant? If yes, how many babies are expected during this pregnancy?", `Is ${P} pregnant? If yes, how many babies are expected during this pregnancy?`),
      plain: "Check Yes or No on the paper form. If Yes, write how many babies are expected. Don't tell me the answer." }),

    // Needs coverage (question 9 / 11) controls 10-17
    w({ id: id("needs_coverage"), section, page, kind: "gate", number: q(9),
      label: you("Do you need health coverage?", `Does ${P} need health coverage?`),
      plain: `Check Yes or No on the form. Even with insurance, there might be a program with better coverage or lower costs. If No, skip to the income questions on ${PRINTED[incomePage]}.` }),
    w({ id: id("condition"), section, page, kind: "write", number: q(10), sensitive: "health", condition: coverage,
      label: you("Do you have a physical, mental, or emotional health condition that causes limitations in activities (like bathing, dressing, daily chores, etc.)?",
        `Does ${P} have a physical, mental, or emotional health condition that causes limitations in activities (like bathing, dressing, daily chores, etc.)?`),
      plain: "Check Yes or No on the paper form. Don't tell me the answer. If Yes, you'll also fill out Appendix D near the end, and I'll remind you." }),
    w({ id: id("facility"), section, page, kind: "write", number: q(11), sensitive: "health", condition: coverage,
      label: you("Do you live in a medical facility or nursing home?", `Does ${P} live in a medical facility or nursing home?`),
      plain: "Check Yes or No on the paper form. If Yes, you'll also fill out Appendix D near the end." }),
    w({ id: id("medical_bills"), section, page, kind: "write", number: q(12), sensitive: "health", condition: coverage,
      label: you("Do you want help paying for medical bills (paid or unpaid) for medical care received in the past 3 months?",
        `Does ${P} want help paying for medical bills (paid or unpaid) for medical care received in the past 3 months?`),
      plain: "Medicaid can sometimes pay bills from up to 3 months before you applied. Check Yes or No on the paper form." }),
    w({ id: id("caretaker"), section, page, kind: "write", number: q(13), checkbox: true, condition: coverage,
      label: you("Do you live with at least one child under the age of 19, and are you the main person taking care of this child?",
        `Does ${P} live with at least one child under the age of 19, and is ${P} the main person taking care of this child?`),
      plain: "Check Yes if a child under 19 lives with this person and this person is the main one caring for them." }),
    w({ id: id("foster_care"), section, page, kind: "write", number: q(14), condition: coverage,
      ifYes: "answer a, b and c: which state, whether they were on Medicaid, and the age they left",
      label: you("Were you in foster care at age 18 or older?", `Was ${P} in foster care at age 18 or older?`),
      plain: "Check Yes or No. If Yes, also answer a, b and c: which state, whether they were on Medicaid then, and how old they were when they left foster care." }),
    w({ id: id("lost_job_insurance"), section, page, kind: "write", number: q(15), condition: coverage,
      ifYes: "write the end date and the reason it ended",
      label: you("Did you have insurance through a job and lose it within the past 6 months?", `Did ${P} have insurance through a job and lose it within the past 6 months?`),
      plain: "Check Yes or No. If Yes, write the date it ended and why, for example \"laid off\" or \"hours cut\"." }),
    w({ id: id("student"), section, page, kind: "write", number: q(16), checkbox: true, condition: coverage,
      label: you("Are you a full-time student?", `Is ${P} a full-time student?`),
      plain: "Check Yes or No. Full-time is what the school calls full-time." }),

    // Citizenship (question 17 / 19)
    w({ id: id("citizen"), section, page, kind: "gate", number: q(17), condition: coverage,
      label: you("Are you a U.S. citizen or U.S. national?", `Is ${P} a U.S. citizen or U.S. national?`),
      plain: "Check Yes or No on the form. Families that include immigrants can apply, and applying won't affect immigration status." }),
    w({ id: id("born_us"), section, page, kind: "gate", number: q(17),
      condition: all(coverage, yes(id("citizen"))),
      label: you("If yes, were you born in the U.S. or a U.S. territory?", `If yes, was ${P} born in the U.S. or a U.S. territory?`),
      plain: "Check Yes or No on the form. If No (for example, a naturalized citizen), you'll fill in the certificate lines next." }),
    w({ id: id("citizen_docs"), section, page, kind: "write", number: q(17, "a-c"), sensitive: "id_number", required: false,
      condition: all(coverage, yes(id("citizen")), { field: id("born_us"), equals: "no" }),
      label: "a. Alien number  b. Certificate type  c. Certificate number",
      plain: "Copy these from the naturalization or citizenship certificate, if they apply. Write the numbers on paper only; don't type or say them here.",
      sourceDocs: ["immigration_docs"] }),
    w({ id: id("eligible_status"), section, page, kind: "gate", number: q(17),
      condition: all(coverage, { field: id("citizen"), equals: "no" }),
      label: you("If no, do you have eligible immigration status?", `If no, does ${P} have eligible immigration status?`),
      plain: "Check Yes or No on the form. If you're not sure, check the documents you have and ask Medicaid. You can still apply for family members who qualify." }),
    w({ id: id("immigration_docs"), section, page, kind: "write", number: q(17, "a-e"), sensitive: "id_number",
      condition: all(coverage, { field: id("citizen"), equals: "no" }, yes(id("eligible_status"))),
      label: "a. Document type  b. Document expiration date  c. Alien, I-94, or SEVIS ID number  d. Card or Passport number  e. Have you lived in the U.S. since 1996?",
      plain: "Copy these from the immigration document, for example a green card. Write the numbers on paper only; don't type or say them here. Then check Yes or No for e.",
      sourceDocs: ["immigration_docs"] }),
    w({ id: id("veteran"), section, page, kind: "write", number: q(17, "f"), checkbox: true, condition: coverage,
      label: you("f. Are you or your spouse or parent a veteran or an active-duty member of the U.S. military?",
        `f. Is ${P} or their spouse or parent a veteran or an active-duty member of the U.S. military?`),
      plain: "Check Yes or No." }),
  );

  // ---------- income page ----------
  const employed = yes(id("employed"));
  fields.push(
    w({ id: id("job_status"), section: incomeSection, page: incomePage, kind: "write",
      label: "Current Job & Income Information: Employed / Not employed / Self-employed",
      plain: `Check one box for ${you("yourself", P)}. Pick Employed for work for an employer, even part-time or cash jobs.`,
      sourceDocs: ["pay_stubs"] }),
    w({ id: id("employed"), section: incomeSection, page: incomePage, kind: "gate", appOnly: true,
      label: you("Did you check Employed?", `Did you check Employed for ${P}?`),
      plain: `If No, we'll skip the job questions and go to self-employment or other income.` }),
    w({ id: id("job1_employer"), section: incomeSection, page: incomePage, kind: "write", number: q(18), condition: employed,
      label: "CURRENT JOB 1: Employer name and address / Employer phone number",
      plain: "The business name and address, and its phone number if you have it. It's usually at the top of a pay stub.",
      sourceDocs: ["pay_stubs"] }),
    w({ id: id("job1_wages"), section: incomeSection, page: incomePage, kind: "write", number: q(20), condition: employed,
      label: "Wages/tips (before taxes): Hourly / Weekly / Every 2 weeks / Twice a month / Monthly / Yearly, and $",
      plain: "Write the pay before taxes come out, and check how often that amount is paid. On a pay stub this is gross pay. If paid by the hour, write the hourly rate and check Hourly.",
      sourceDocs: ["pay_stubs"], tips: ["Every 2 weeks and twice a month are different: every 2 weeks is 26 paychecks a year, twice a month is 24."] }),
    w({ id: id("job1_hours"), section: incomeSection, page: incomePage, kind: "write", number: q(21), condition: employed,
      label: "Average hours worked each WEEK",
      plain: "About how many hours a week, on average." }),
    w({ id: id("job2"), section: incomeSection, page: incomePage, kind: "gate", appOnly: true, condition: employed,
      label: you("Do you have a second job?", `Does ${P} have a second job?`),
      plain: "If Yes, fill in CURRENT JOB 2 the same way. More than 2 jobs: attach another sheet of paper." }),
    w({ id: id("job2_details"), section: incomeSection, page: incomePage, kind: "write", number: `${q(22)}-${q(25)}`,
      condition: all(employed, yes(id("job2"))),
      label: "CURRENT JOB 2: Employer name and address, phone number, wages/tips (before taxes) and how often, average hours each WEEK",
      plain: "Same four questions as Job 1, for the second job.", sourceDocs: ["pay_stubs"] }),
    w({ id: id("job_change"), section: incomeSection, page: incomePage, kind: "write", number: q(26), condition: employed,
      label: you("In the past year, did you: Change jobs / Stop working / Start working fewer hours / None of these",
        "In the past year, did PERSON " + n + ": Change jobs / Stop working / Start working fewer hours / None of these"),
      plain: "Check the box that fits, or None of these." }),
    w({ id: id("self_employed"), section: incomeSection, page: incomePage, kind: "gate", appOnly: true,
      label: you("Are you self-employed (in addition to or instead of a job)?", `Is ${P} self-employed (in addition to or instead of a job)?`),
      plain: "Self-employed means working for yourself: your own business, gig work like rideshare, or cash work you invoice yourself." }),
    w({ id: id("self_employment"), section: incomeSection, page: incomePage, kind: "write", number: q(27), condition: yes(id("self_employed")),
      label: "If self-employed: a. Type of work  b. How much net income (profits or losses once business expenses are paid) will you get from this self-employment this month? $",
      plain: "Write the kind of work, then this month's profit: what comes in minus business costs. A loss can be written too.",
      sourceDocs: ["business_records"] }),
    w({ id: id("other_income"), section: incomeSection, page: incomePage, kind: "write", number: q(28),
      label: "OTHER INCOME THIS MONTH: Check all that apply, and give the amount and how often you get it",
      plain: "Check None, or check each kind of money received this month, like unemployment, Social Security, SSI, child support, a pension or alimony, and write the amount and how often it comes.",
      sourceDocs: ["benefit_letters"], tips: ["Use the amount before anything is taken out."] }),
    w({ id: id("deductions"), section: incomeSection, page: incomePage, kind: "write", number: q(29), required: false,
      label: "DEDUCTIONS: Alimony paid / Student loan interest / Other deductions, with $ and how often",
      plain: "Only if this person pays alimony, student loan interest, or another cost that can be deducted on a federal tax return. Otherwise leave it blank. Don't repeat business costs from the self-employment question.",
      sourceDocs: ["tax_return"] }),
    w({ id: id("yearly_income"), section: incomeSection, page: incomePage, kind: "write", number: q(30), required: false,
      label: "YEARLY INCOME: Total income this year / Total income next year (if you think it will be different)",
      plain: "Only fill this in if income changes from month to month, like seasonal or gig work. If it's steady, leave it blank." }),
  );
  return fields;
}

// ---------- fields ----------
const fields: Field[] = [
  f({ id: "intro", section: "intro", page: 3, kind: "info", label: "Who do you need to include on this application?",
    plain: "You are PERSON 1. List your spouse, your children under 21 who live with you, anyone on your tax return, and anyone under 21 you take care of who lives with you. The paper has room for 4 people. You don't need SSNs or immigration information for people who aren't asking for coverage." }),

  // STEP 1
  f({ id: "s1_name", section: "s1", page: 3, kind: "write", number: "1", label: "First name, Middle name, Last name, & Suffix",
    plain: "One adult is the contact person for the application. Write that adult's name. Usually that's you." }),
  f({ id: "s1_home_address", section: "s1", page: 3, kind: "write", number: "2-7",
    label: "Home address (Leave blank if you don't have one), Apartment or suite number, City, State, ZIP code, Parish",
    plain: "Where you live. If you don't have a home address, leave the street blank. Parish is Louisiana's word for county, like Orleans or Jefferson." }),
  f({ id: "s1_mail_different", section: "s1", page: 3, kind: "gate", appOnly: true,
    label: "Do you get mail somewhere else, like a P.O. box?",
    plain: "If Yes, you'll fill in the mailing address too." }),
  f({ id: "s1_mailing_address", section: "s1", page: 3, kind: "write", number: "8-13", condition: yes("s1_mail_different"),
    label: "Mailing address (if different from home address), Apartment or suite number, City, State, ZIP code, Parish",
    plain: "Where your mail comes. Letters about your application go here, so make sure it's right." }),
  f({ id: "s1_phones", section: "s1", page: 3, kind: "write", number: "14-15", label: "Phone number / Other phone number",
    plain: "A number where Medicaid can reach you. The second one is optional." }),
  f({ id: "s1_email", section: "s1", page: 3, kind: "write", number: "16", required: false, checkbox: true,
    label: "Do you want to get information about this application by e-mail? E-mail address",
    plain: "Check Yes or No. If Yes, write your e-mail address." }),
  f({ id: "s1_language", section: "s1", page: 3, kind: "write", number: "17", required: false,
    label: "What is your preferred spoken or written language (if not English)?",
    plain: "If you'd rather Medicaid talk or write to you in another language, write it here. Help in other languages is free." }),

  // STEP 2
  ...person(1),
  ...person(2),
  ...person(3),
  ...person(4),
  f({ id: "more_people", section: "p4_income", page: 11, kind: "info", condition: yes("p4_listed"),
    label: "More than 4 people?",
    plain: "If your family has more than 4 people, copy pages 8 and 9 (or print more from medicaid.la.gov), fill them in for each extra person, and attach them." }),

  // STEP 3
  f({ id: "s3_aian", section: "s3", page: 12, kind: "gate", number: "1",
    label: "Are you or is anyone in your family American Indian or Alaska Native?",
    plain: "Check Yes or No on the form. If Yes, you'll fill out Appendix B, which can lower costs." }),

  // STEP 4
  f({ id: "s4_enrolled", section: "s4", page: 12, kind: "gate", number: "1",
    label: "Is anyone enrolled in health coverage now from the following?",
    plain: "Check Yes or No on the form. Answer for anyone who needs coverage. Medicaid, CHIP, Medicare, TRICARE, VA, Peace Corps, and insurance through a job all count.",
    sourceDocs: ["insurance_cards"] }),
  f({ id: "s4_coverage_details", section: "s4", page: 12, kind: "write", number: "1", condition: yes("s4_enrolled"), sensitive: "id_number",
    label: "Check the type of coverage and write the person(s)' name(s) next to the coverage they have. Employer insurance / Other: Name of health insurance, Policy number, Is this COBRA coverage?, Is this a retiree health plan?, Is this a limited-benefit plan?",
    plain: "Check each kind of coverage and write who has it. For job-based or other insurance, copy the plan name and policy number from the insurance card onto paper only, and answer the Yes/No lines.",
    sourceDocs: ["insurance_cards"] }),
  f({ id: "s4_job_offer", section: "s4", page: 12, kind: "gate", number: "2",
    label: "Is anyone listed on this application offered health coverage from a job?",
    plain: "Check Yes or No on the form. It counts even if they didn't sign up, and even if it's from someone else's job, like a parent or spouse. If Yes, you'll fill out Appendix A." }),
  f({ id: "s4_state_plan", section: "s4", page: 12, kind: "write", number: "2", checkbox: true, condition: yes("s4_job_offer"),
    label: "Is this a state employee benefit plan? If yes, who can get coverage from it?",
    plain: "Check Yes if the job is with the State of Louisiana. If Yes, write who can get coverage from it." }),

  // STEP 5
  f({ id: "s5_read", section: "s5", page: 12, kind: "info",
    label: "Read & sign this application",
    plain: "Read the statements on pages 10 and 11, or have someone read them to you. You're promising your answers are true, letting Medicaid check them with other agencies, and agreeing to report changes." }),
  f({ id: "s5_incarcerated", section: "s5", page: 13, kind: "write", checkbox: true,
    ifYes: "write who is incarcerated",
    label: "Is anyone applying for coverage on this application incarcerated (detained or jailed)? If yes, who is incarcerated?",
    plain: "Check Yes or No. If Yes, write who." }),
  f({ id: "s5_renewal", section: "s5", page: 13, kind: "write",
    label: "Renewal of coverage in future years: Yes, renew my eligibility automatically for the next 5 / 4 / 3 / 2 / 1 years, or No, don't use information from tax returns",
    plain: "Checking Yes lets Medicaid use tax data to renew your coverage without a new application. Most people pick 5 years. You can opt out later." }),
  f({ id: "s5_third_party", section: "s5", page: 13, kind: "write",
    label: "If anyone on this application is eligible for Medicaid: Agree / Disagree",
    plain: "Agree means that if someone else owes money for your medical care, like another insurance or a legal settlement, Medicaid can collect it. The form warns that Disagree may affect eligibility." }),
  f({ id: "s5_estate", section: "s5", page: 13, kind: "info", label: "Estate Recovery and My right to appeal",
    plain: "Read these two paragraphs. Estate Recovery means Medicaid may recover some costs for care received at age 55 or older from an estate after death, with exceptions. If you think Medicaid made a mistake, you can appeal by calling 1-888-342-6207." }),
  f({ id: "s5_sign", section: "s5", page: 13, kind: "sign", label: "Sign this application: Signature / Date (mm/dd/yyyy)",
    plain: "The contact person from Step 1 signs and writes today's date. An authorized representative can sign instead if they fill out Appendix C." }),

  // APPENDIX A (one copy per job that offers coverage)
  f({ id: "aa_employee", section: "appA", page: 15, kind: "write", number: "1-2", condition: yes("s4_job_offer"), sensitive: "id_number",
    label: "EMPLOYEE Information: Employee name (First, Middle, Last), Employee Social Security number",
    plain: "The person whose job offers the coverage. Write their SSN on paper only; don't type or say it here.",
    repeatNote: "Attach a copy of Appendix A for each job that offers coverage." }),
  f({ id: "aa_employer", section: "appA", page: 15, kind: "write", number: "3-12", condition: yes("s4_job_offer"),
    label: "EMPLOYER Information: Employer name, Employer Identification Number (EIN), address, phone number, who can we contact about employee health coverage, phone, e-mail",
    plain: "The employer's details. The EIN is on the employee's W-2 form, box b. HR or the benefits office can give the rest. The Employer Coverage Tool page is made to hand to the employer.",
    sourceDocs: ["w2", "employer_coverage_tool"] }),
  f({ id: "aa_eligible", section: "appA", page: 15, kind: "gate", number: "13", condition: yes("s4_job_offer"),
    label: "Are you currently eligible for coverage offered by this employer, or will you become eligible in the next 3 months?",
    plain: "Check Yes or No on the form. If No, stop Appendix A there." }),
  f({ id: "aa_waiting", section: "appA", page: 15, kind: "write", number: "13a", required: false, condition: all(yes("s4_job_offer"), yes("aa_eligible")),
    label: "13a. If you're in a waiting or probationary period, when can you enroll in coverage? List the names of anyone else who is eligible for coverage from this job",
    plain: "If there's a waiting period, write the date enrollment opens. Then list anyone else who could get this job's coverage, like a spouse or children." }),
  f({ id: "aa_plan", section: "appA", page: 15, kind: "write", number: "14-16", condition: all(yes("s4_job_offer"), yes("aa_eligible")),
    label: "Does the employer offer a health plan that meets the minimum value standard? Lowest-cost employee-only plan premium and how often. What change will the employer make for the new plan year?",
    plain: "Ask the employer's HR or benefits office; these are on the Employer Coverage Tool. Minimum value means the plan pays at least 60% of covered costs. The premium is what the employee alone would pay for the cheapest such plan.",
    sourceDocs: ["employer_coverage_tool"] }),

  // APPENDIX B
  ...([
    ["ab_name", "1", "Name (First, Middle, Last)", "Write each American Indian or Alaska Native family member's name. The page has room for 2; copy it for more."],
    ["ab_tribe", "2", "Member of a federally recognized tribe? If yes, what is the tribe's name?", "Check Yes or No. If Yes, write the tribe's name."],
    ["ab_ihs", "3", "Has this person ever gotten a service from the Indian Health Service, a tribal health program, or urban Indian health program, or through a referral from one of these programs?",
      "Check Yes or No. If No, answer whether they are eligible to get those services."],
    ["ab_income", "4", "Certain money received may not be counted: per capita payments from a tribe, payments from Indian trust land, money from selling things that have cultural significance ($ and how often)",
      "Some tribal income isn't counted. If any income you listed earlier came from these sources, check it and write the amount and how often."],
  ] as const).map(([id, number, label, plain]) =>
    f({ id, section: "appB", page: 17, kind: "write", number, label, plain, condition: yes("s3_aian"),
      required: id !== "ab_income", repeatNote: "One column per person, up to 2. Copy the page for more." })),

  // APPENDIX C (optional)
  f({ id: "ac_want", section: "appC", page: 19, kind: "gate", appOnly: true,
    label: "Do you want to name an authorized representative?",
    plain: "Optional. That's a trusted person or organization who can talk to Medicaid, get your notices, or sign for you. You don't have to name anyone." }),
  f({ id: "ac_powers", section: "appC", page: 19, kind: "write", condition: yes("ac_want"),
    label: "Select what you would like your authorized representative to be able to do (check all that apply)",
    plain: "Check what they can do. If you check the box about notices, all your Medicaid mail goes to them instead of you." }),
  f({ id: "ac_rep_info", section: "appC", page: 19, kind: "write", number: "1-8", condition: yes("ac_want"),
    label: "Name of authorized representative or name of organization, Address, Apartment or suite number, City, State, ZIP code, Phone number, ID number (if applicable)",
    plain: "The representative's name and contact information." }),
  f({ id: "ac_applicant_sign", section: "appC", page: 19, kind: "sign", number: "9-14", condition: yes("ac_want"), sensitive: "id_number",
    label: "Your name, Name of applicant/enrollee, Your relationship, SSN or Case ID for applicant/enrollee, Your signature, Date",
    plain: "You sign to name the representative. Lines 10 and 11 are only for a legal representative signing for someone else. Write any SSN or Case ID on paper only." }),
  f({ id: "ac_rep_sign", section: "appC", page: 20, kind: "sign", condition: yes("ac_want"),
    label: "For the Authorized Representative: name, ID number, signature and date",
    plain: "The representative reads page 2 of Appendix C and signs it themselves." }),

  // APPENDIX D (optional, health-triggered: the trigger answer never leaves the device)
  f({ id: "ad_needed", section: "appD", page: 21, kind: "gate", sensitive: "health", clientOnly: true, appOnly: true,
    label: "Did you check Yes to the health condition or nursing home question for anyone, or is anyone applying 65 or older?",
    plain: "Answer only here in the app; it stays on your device. If Yes, fill out Appendix D, a list of things your household owns. If No, you can skip it." }),
  ...([
    ["ad_checking", "Checking accounts", "account", ["bank_statement"]],
    ["ad_savings", "Savings accounts", "account", ["bank_statement"]],
    ["ad_vehicles", "Vehicles", "none", ["vehicle_title"]],
    ["ad_property", "Property other than your home", "none", []],
    ["ad_cd", "Certificates of Deposit (CDs)", "account", ["bank_statement"]],
    ["ad_investments", "Annuities, Trusts, Stocks, Bonds, or Retirement Accounts", "account", []],
    ["ad_life_insurance", "Life or burial insurance.", "none", ["insurance_policies"]],
    ["ad_burial", "Money set aside for burial or pre-need contract", "none", ["insurance_policies"]],
    ["ad_safe_deposit", "Safe deposit boxes", "none", []],
    ["ad_other", "Other (Please describe in detail)", "none", []],
  ] as const).map(([id, label, sens, docs]) =>
    f({ id, section: "appD", page: 21, kind: "row", label, sensitive: sens as Sensitivity, sourceDocs: [...docs],
      condition: yes("ad_needed"),
      plain: `Check Yes or No for "${label}". If Yes, write who owns it, about how much it's worth, and describe it (for example the bank's name). Don't write account numbers.` })),

  // APPENDIX E (optional)
  f({ id: "ae_want", section: "appE", page: 23, kind: "gate", appOnly: true,
    label: "Do you want to choose a health plan and dental plan now?",
    plain: "Optional. If you don't choose, Medicaid picks for you, and you can change later. All plans cover the same medical care; some add extras." }),
  f({ id: "ae_choose", section: "appE", page: 23, kind: "write", condition: yes("ae_want"),
    label: "NAME OF PERSON APPLYING; select ONE Health Plan and ONE Dental Plan per person",
    plain: "Write each person's name and check one health plan and one dental plan. A good first check is whether your current doctor takes the plan. Compare plans at healthy.la.gov or 1-855-229-6848." }),
];

export const medicaidSpec: FormSpec = {
  id: "la-bhsf-1a",
  title: "Louisiana Application for Health Coverage (full Medicaid and LaCHIP)",
  short: "Full Medicaid application",
  audience: "a person or family",
  contacts: ["medicaid", "louisiana_answers"],
  form: "BHSF Form 1-A",
  revision: "Revised 3/1/2026",
  jurisdiction: "Louisiana",
  checkedOn: "2026-12-04",
  sourceUrl: "https://ldh.la.gov/assets/medicaid/MedicaidEligibilityForms/MedicaidApplicationPub.pdf",
  pages: Object.entries(PRINTED).map(([n, label]) => ({ number: Number(n), image: `medicaid/page-${n}.png`, contents: label, label })),
  documents: [
    { id: "ss_card", name: "Social Security cards", whatItLooksLike: "Blue and white card with a 9-digit number.",
      answers: ["p1_ssn"], sampleImage: null, whoNeedsIt: "Everyone asking for coverage who has one" },
    { id: "pay_stubs", name: "Recent pay stubs", whatItLooksLike: "Pay stub showing the employer, pay period, hours and gross pay.",
      answers: ["p1_job1_employer", "p1_job1_wages", "p1_job1_hours"], sampleImage: "docs/sample_pay_stub.png", whoNeedsIt: "Anyone who works" },
    { id: "w2", name: "W-2 forms", whatItLooksLike: "Yearly wage and tax statement from an employer.",
      answers: ["aa_employer"], sampleImage: null, whoNeedsIt: "Anyone who works for an employer" },
    { id: "tax_return", name: "Last year's federal tax return", whatItLooksLike: "IRS Form 1040, showing filing status and dependents.",
      answers: ["p1_files_taxes", "p1_deductions"], sampleImage: null, whoNeedsIt: "Anyone who files taxes" },
    { id: "benefit_letters", name: "Benefit letters", whatItLooksLike: "Letters for Social Security, SSI, unemployment, child support, pension or VA payments.",
      answers: ["p1_other_income"], sampleImage: "docs/sample_award_letter.png", whoNeedsIt: "Anyone who gets other income" },
    { id: "business_records", name: "Self-employment records", whatItLooksLike: "Your own record of income and business costs for the month.",
      answers: ["p1_self_employment"], sampleImage: null, whoNeedsIt: "Only if self-employed" },
    { id: "immigration_docs", name: "Immigration or citizenship documents", whatItLooksLike: "Green card, work permit, I-94, or naturalization certificate.",
      answers: ["p1_citizen_docs", "p1_immigration_docs"], sampleImage: null, whoNeedsIt: "Only immigrants or naturalized citizens asking for coverage" },
    { id: "insurance_cards", name: "Health insurance cards", whatItLooksLike: "Card with the plan name and a policy or member number.",
      answers: ["s4_coverage_details"], sampleImage: null, whoNeedsIt: "Only if someone has coverage now" },
    { id: "employer_coverage_tool", name: "Employer Coverage Tool (page after Appendix A)", whatItLooksLike: "A page in the application packet to hand to the employer's HR office.",
      answers: ["aa_employer", "aa_plan"], sampleImage: null, whoNeedsIt: "Only if a job offers health coverage" },
    { id: "bank_statement", name: "Most recent bank statement", whatItLooksLike: "Statement with the bank's name and the ending balance.",
      answers: ["ad_checking", "ad_savings", "ad_cd"], sampleImage: "docs/sample_bank_statement.png", whoNeedsIt: "Only for Appendix D" },
    { id: "vehicle_title", name: "Vehicle title or registration", whatItLooksLike: "Title or registration for a car, truck or boat.",
      answers: ["ad_vehicles"], sampleImage: null, whoNeedsIt: "Only for Appendix D" },
    { id: "insurance_policies", name: "Life or burial insurance policies", whatItLooksLike: "Policy papers or a pre-need funeral contract.",
      answers: ["ad_life_insurance", "ad_burial"], sampleImage: null, whoNeedsIt: "Only for Appendix D" },
  ],
  sections: [
    { id: "intro", number: "", title: "Who to include", page: 3 },
    { id: "s1", number: "", title: "Step 1: Tell us about yourself", page: 3 },
    { id: "p1", number: "", title: "Step 2, Person 1: you", page: 4 },
    { id: "p1_income", number: "", title: "Step 2, Person 1: job and income", page: 5 },
    { id: "p2", number: "", title: "Step 2, Person 2", page: 6 },
    { id: "p2_income", number: "", title: "Step 2, Person 2: job and income", page: 7 },
    { id: "p3", number: "", title: "Step 2, Person 3", page: 8 },
    { id: "p3_income", number: "", title: "Step 2, Person 3: job and income", page: 9 },
    { id: "p4", number: "", title: "Step 2, Person 4", page: 10 },
    { id: "p4_income", number: "", title: "Step 2, Person 4: job and income", page: 11 },
    { id: "s3", number: "", title: "Step 3: American Indian or Alaska Native family members", page: 12 },
    { id: "s4", number: "", title: "Step 4: Your family's health coverage", page: 12 },
    { id: "s5", number: "", title: "Step 5: Read and sign", page: 12 },
    { id: "appA", number: "", title: "Appendix A: Health coverage from jobs", page: 15 },
    { id: "appB", number: "", title: "Appendix B: American Indian or Alaska Native family members", page: 17 },
    { id: "appC", number: "", title: "Appendix C: Authorized representative (optional)", page: 19 },
    { id: "appD", number: "", title: "Appendix D: Personal assets", page: 21, sensitive: "health" },
    { id: "appE", number: "", title: "Appendix E: Choosing a health and dental plan (optional)", page: 23 },
  ],
  fields,
  aids: [],
  knowledge: [
    { id: "who_to_include", text: "Include yourself, your spouse, your children under 21 who live with you, an unmarried partner who needs coverage, anyone on your tax return even if they don't live with you, and anyone else under 21 you take care of who lives with you. You don't have to include an unmarried partner who doesn't need coverage, their children, or parents and adult relatives who file their own tax return (if you're over 21).", citation: `${C}, page 1` },
    { id: "no_ssn_for_others", text: "You don't need to give immigration status or an SSN for family members who don't need health coverage.", citation: `${C}, page 1` },
    { id: "immigrant_families", text: "Families that include immigrants can apply. You can apply for your child even if you aren't eligible. Applying won't affect immigration status or chances of becoming a permanent resident or citizen.", citation: `${C}, cover page` },
    { id: "ssn_voluntary", text: "Giving an SSN is voluntary, but leaving it out may delay or prevent coverage. SSNs are used only to check income and other information. To get an SSN, call Social Security at 1-800-772-1213.", citation: `${C}, pages 2 and 10` },
    { id: "gross", text: "Wages are written before taxes (gross pay). Every 2 weeks (26 paychecks a year) is different from twice a month (24).", citation: `${C}, page 3` },
    { id: "skip_if_not_applying", text: "If a person doesn't need health coverage, skip their health, foster care and citizenship questions and go to their income questions. Their income still counts.", citation: `${C}, pages 2, 4, 6, 8` },
    { id: "appendix_d_when", text: "Appendix D (assets) is optional. It's for anyone applying who has a health condition that limits daily activities, lives in a medical facility or nursing home, or is 65 or older.", citation: `${C}, Appendix D` },
    { id: "submit_incomplete", text: "If you don't have all the information, sign and send the application anyway. Medicaid follows up within 1 to 2 weeks.", citation: `${C}, cover page` },
    { id: "apply_online", text: "You can also apply online at www.medicaid.la.gov, which is faster.", citation: `${C}, cover page` },
    { id: "plans", text: "If you don't pick a health or dental plan, Medicaid picks one for you. All health plans offer the same medical coverage; some add extras. Compare them at healthy.la.gov or 1-855-229-6848. Never recommend a specific plan.", citation: `${C}, Appendix E` },
    { id: "who_decides", text: "Medicaid decides who qualifies. The app never decides. If you're not sure, apply anyway.", citation: "Team rule; the form says you may qualify even with income up to $94,000 for a family of 4" },
    { id: "report_changes", text: "After applying, tell Medicaid if anything changes, at www.medicaid.la.gov or 1-888-342-6207.", citation: `${C}, page 11` },
    { id: "help_line", text: "Medicaid help line: 1-888-342-6207 (free interpreters; say the language you need). TTY: 1-800-220-5404.", citation: `${C}, every page` },
  ],
  finish: {
    waysToApply: [
      { method: "Mail", detail: "Medicaid Application Office, P.O. Box 91278, Baton Rouge, LA 70821-9893" },
      { method: "Fax", detail: "1-877-523-2987" },
      { method: "Online", detail: "www.medicaid.la.gov" },
      { method: "Phone", detail: "1-888-342-6207 (TTY 1-800-220-5404)" },
      { method: "In person", detail: "A Medicaid office or application center. Call 1-888-342-6207 to find the closest one." },
    ],
    nextSteps: [
      "Include any appendices you filled out. You don't need to send the Employer Coverage Tool page.",
      "Keep a copy of your signed application.",
      "Medicaid will follow up within 1 to 2 weeks. If you don't hear back, call 1-888-342-6207.",
      "Tell Medicaid if anything changes.",
    ],
  },
};
