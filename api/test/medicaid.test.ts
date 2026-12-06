import { describe, expect, it, vi } from "vitest";

process.env.MODEL_PROVIDER = "mock";

const { medicaidSpec: spec } = await import("../src/spec/form-1a.js");
const { SPECS, getSpec } = await import("../src/spec/index.js");
const { report, sanitizeProgress, stripClientOnly } = await import("../src/spec/engine.js");
const { buildSystemPrompt } = await import("../src/chat/prompt.js");
const { handleChat } = await import("../src/chat/handler.js");
const { PhoneSession } = await import("../src/phone/session.js");
const { formChoice, jumpTarget } = await import("../src/phone/intent.js");
const { app } = await import("../src/app.js");
type Progress = import("../src/spec/types.js").Progress;
type Output = import("../src/phone/session.js").Output;
type ChatFn = import("../src/phone/session.js").ChatFn;

const said = (out: Output[]) => out.filter((o) => o.type === "say").map((o) => (o as { text: string }).text).join(" ");
const field = (id: string) => spec.fields.find((f) => f.id === id)!;

/** Walk the form in the engine: gates in `yes` get yes, other gates no, everything else done. */
function walk(yes: string[]) {
  let p: Progress = { answers: {}, done: [] };
  const seen: string[] = [];
  for (let next = report(spec, p).nextFieldId, i = 0; next && i < 500; next = report(spec, p).nextFieldId, i++) {
    seen.push(next);
    const f = field(next);
    p = f.kind === "gate"
      ? { ...p, answers: { ...p.answers, [f.id]: yes.includes(f.id) ? "yes" : "no" } }
      : { ...p, done: [...p.done, f.id] };
  }
  return { p, seen };
}

function fakeChat() {
  return vi.fn<ChatFn>(async (_spec, req) => ({
    reply: "It means the amount before taxes.", actions: [], privacy: { masked: false, kinds: [], notice: null },
    userMessage: req.messages.at(-1)!.content, fieldId: req.fieldId ?? null, degraded: false, rejected: [], addedByCode: [],
  }));
}

describe("full Medicaid spec (BHSF Form 1-A)", () => {
  it("is well formed", () => {
    const ids = new Set(spec.fields.map((f) => f.id));
    expect(ids.size).toBe(spec.fields.length);
    const gates = new Set(spec.fields.filter((f) => f.kind === "gate").map((f) => f.id));
    const refs = (c: any): string[] => (!c ? [] : "all" in c ? c.all.flatMap(refs) : "any" in c ? c.any.flatMap(refs) : [c.field]);
    for (const f of spec.fields) for (const r of refs(f.condition)) expect(gates.has(r), `${f.id} -> ${r}`).toBe(true);
    const docs = new Set(spec.documents.map((d) => d.id));
    for (const f of spec.fields) for (const d of f.sourceDocs) expect(docs.has(d), `${f.id} -> ${d}`).toBe(true);
    const sections = new Set(spec.sections.map((s) => s.id));
    for (const f of spec.fields) expect(sections.has(f.section), f.id).toBe(true);
    // Fields appear in section order, so the engine walks the paper top to bottom.
    const order = spec.sections.map((s) => s.id);
    const idx = spec.fields.map((f) => order.indexOf(f.section));
    expect(idx).toEqual([...idx].sort((a, b) => a - b));
  });

  it("marks every SSN and document number write-on-paper only", () => {
    for (const n of [1, 2, 3, 4]) {
      expect(field(`p${n}_ssn`).sensitive).toBe("id_number");
      expect(field(`p${n}_immigration_docs`).sensitive).toBe("id_number");
      expect(field(`p${n}_citizen_docs`).sensitive).toBe("id_number");
      for (const h of ["pregnant", "condition", "facility", "medical_bills"]) expect(field(`p${n}_${h}`).sensitive).toBe("health");
    }
    expect(field("aa_employee").sensitive).toBe("id_number");
    expect(spec.fields.filter((f) => f.clientOnly).map((f) => f.id)).toEqual(["ad_needed"]);
  });

  it("numbers persons 2-4 two higher than person 1, as printed", () => {
    expect(field("p1_files_taxes").number).toBe("7");
    expect(field("p2_files_taxes").number).toBe("9");
    expect(field("p1_other_income").number).toBe("28");
    expect(field("p3_other_income").number).toBe("30");
    expect(field("p2_relationship").number).toBe("5");
    expect(field("p4_name").number).toBe("1");
  });

  it("a one-person application with no job skips persons 2-4 and the appendices", () => {
    const { p, seen } = walk(["p1_needs_coverage", "p1_citizen", "p1_born_us"]);
    expect(report(spec, p).complete).toBe(true);
    expect(seen.some((id) => /^p[234]_(?!listed)/.test(id))).toBe(false);
    expect(seen.filter((id) => id.startsWith("a"))).toEqual(["ac_want", "ad_needed", "ae_want"]);
    expect(seen.length).toBeLessThan(50);
  });

  it("a family of four walks every person, and a non-applicant skips health and citizenship", () => {
    const yes = ["p2_listed", "p3_listed", "p4_listed", "p1_needs_coverage", "p1_citizen", "p1_born_us", "p1_employed",
      "p2_needs_coverage", "p2_citizen", "p2_born_us", "p3_needs_coverage", "p3_citizen", "p3_born_us", "s4_job_offer", "aa_eligible"];
    const { p, seen } = walk(yes);
    expect(report(spec, p).complete).toBe(true);
    for (const n of [1, 2, 3]) expect(seen).toContain(`p${n}_condition`);
    expect(seen).not.toContain("p4_condition"); // person 4 doesn't need coverage
    expect(seen).toContain("p4_other_income"); // but their income still counts
    expect(seen).toContain("more_people");
    expect(seen).toContain("aa_plan");
  });

  it("an immigrant without eligible status skips the document numbers; with it, gets them", () => {
    const base = ["p1_needs_coverage"];
    expect(walk(base).seen).not.toContain("p1_immigration_docs");
    expect(walk([...base, "p1_eligible_status"]).seen).toContain("p1_immigration_docs");
    expect(walk([...base, "p1_citizen"]).seen).toContain("p1_citizen_docs"); // naturalized: born_us no
  });

  it("the Appendix D answer never leaves the device", () => {
    const p = stripClientOnly(spec, { answers: { ad_needed: "yes" }, done: ["ad_checking"] });
    expect(p.answers).toEqual({});
    expect(p.done).toEqual([]);
  });

  it("is offered alongside the Medicare Savings form", () => {
    expect(SPECS.map((s) => s.id)).toEqual(["la-bhsf-1mb", "la-bhsf-1a"]);
    expect(getSpec("la-bhsf-1a")).toBe(spec);
    expect(getSpec(undefined).id).toBe("la-bhsf-1mb");
    expect(getSpec("nope").id).toBe("la-bhsf-1mb");
  });
});

describe("full Medicaid: API and chat", () => {
  it("serves the spec, the form list and progress for the chosen form", async () => {
    expect((await (await app.request("/api/spec?form=la-bhsf-1a")).json()).form).toBe("BHSF Form 1-A");
    expect((await (await app.request("/api/spec")).json()).form).toBe("BHSF Form 1-MB");
    const list = await (await app.request("/api/specs")).json();
    expect(list.map((s: any) => s.short)).toEqual(["Help paying Medicare costs (Medicare Savings Program)", "Full Medicaid application"]);
    const r = await (await app.request("/api/progress", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ form: "la-bhsf-1a", progress: { answers: {}, done: ["intro"] } }) })).json();
    expect(r.nextFieldId).toBe("s1_name");
  });

  it("the prompt names the form, its question number and printed page, and not the Medicare audience", () => {
    const p = buildSystemPrompt(spec, field("p2_files_taxes"), { answers: { p2_listed: "yes" }, done: [] }, "text");
    expect(p).toContain("BHSF Form 1-A");
    expect(p).toContain("question number on the form: 9");
    expect(p).toContain("(page 4)");
    expect(p).not.toContain("older adult");
    expect(buildSystemPrompt(spec, field("p1_pregnant"), { answers: {}, done: [] }, "text")).toContain("This is a health question");
  });

  it("hands off to Louisiana Medicaid, not the Medicare counselors", async () => {
    const res = await handleChat(spec, { form: "la-bhsf-1a", fieldId: "p1_name", progress: { answers: {}, done: [] }, messages: [{ role: "user", content: "Do I qualify?" }], mode: "text", language: "English" });
    const h = res.actions.find((a) => a.type === "handoff") as any;
    expect(h.contacts[0].id).toBe("medicaid");
    expect(h.contacts.map((c: any) => c.id)).not.toContain("laship");
  });
});

describe("full Medicaid: phone", () => {
  it("understands which form the caller names", () => {
    expect(formChoice("full Medicaid")).toBe("la-bhsf-1a");
    expect(formChoice("the Medicaid one")).toBe("la-bhsf-1a");
    expect(formChoice("Application for Health Coverage")).toBe("la-bhsf-1a");
    expect(formChoice("Medicare savings")).toBe("la-bhsf-1mb");
    expect(formChoice("medicare")).toBe("la-bhsf-1mb");
    expect(formChoice("Medicaid completo")).toBe("la-bhsf-1a");
    expect(formChoice("ahorros de Medicare")).toBe("la-bhsf-1mb");
    expect(formChoice("yes")).toBeNull();
  });

  it("understands where the caller wants to pick up", () => {
    expect(jumpTarget("start at person 2", spec)).toBe("p2");
    expect(jumpTarget("Can we skip to person three?", spec)).toBe("p3");
    expect(jumpTarget("go to step 4", spec)).toBe("s4");
    expect(jumpTarget("start at step two", spec)).toBe("p1");
    expect(jumpTarget("skip to appendix D", spec)).toBe("appD");
    expect(jumpTarget("empezar en la persona 2", spec)).toBe("p2");
    expect(jumpTarget("person 2", spec)).toBeNull(); // needs a verb
    expect(jumpTarget("start at person 9", spec)).toBeNull();
  });

  it("walks a one-person call from the picker to the Medicaid finish, never calling the model", async () => {
    const chat = fakeChat();
    const s = new PhoneSession(SPECS, chat);
    expect(PhoneSession.greeting()).toMatch(/Medicaid or the Medicare Savings Program/);
    expect(said(await s.onSpeech("Yes."))).toContain("Which application is it?");
    const start = said(await s.onSpeech("Full Medicaid."));
    expect(start).toMatch(/^Okay, the full Medicaid application/);
    expect(start).toContain("start at person 2");
    expect(start).toContain("Who do you need to include");
    const yes = ["p1_needs_coverage", "p1_citizen", "p1_born_us"];
    let turns = 0;
    while (s.phase === "form" && turns++ < 200) {
      const f = s.currentField!;
      await s.onSpeech(f.kind === "gate" ? (yes.includes(f.id) ? "Yes." : "No.") : f.kind === "row" || f.ifYes ? "No." : "Done.");
    }
    expect(s.phase).toBe("finished");
    expect(report(spec, s.progress).complete).toBe(true);
    expect(chat).not.toHaveBeenCalled();
    expect(said(await s.onSpeech("repeat"))).toContain("page 11");
  });

  it("reads question numbers and printed pages, and 'check Yes, then write' waits for done", async () => {
    const s = new PhoneSession(SPECS, fakeChat());
    await s.onSpeech("yes");
    await s.onDtmf("2"); // full Medicaid
    const p2 = said(await s.onSpeech("start at person 1"));
    expect(p2).toContain("Step 2, Person 1: you. On page 2.");
    expect(p2).toContain("Question 1.");
    // Skip ahead to question 7a: done x4 (name, dob, sex, ssn), ethnicity, race, gate yes
    for (const w of ["done", "done", "done", "skip", "skip", "skip", "yes"]) await s.onSpeech(w);
    expect(s.currentField!.id).toBe("p1_tax_joint");
    expect(said(await s.onSpeech("yes"))).toContain("Check Yes, then write your spouse's name");
    expect(s.currentField!.id).toBe("p1_tax_joint"); // still writing
    await s.onSpeech("done");
    expect(s.currentField!.id).toBe("p1_tax_dependents");
    expect(said(await s.onSpeech("no"))).toMatch(/^Okay, check No\. Question 7c\./);
  });

  it("'start at person 2' skips ahead, and person 2's questions show", async () => {
    const s = new PhoneSession(SPECS, fakeChat());
    await s.onSpeech("yes");
    await s.onSpeech("full Medicaid");
    const out = said(await s.onSpeech("start at person 2"));
    expect(out).toContain("Okay, skipping to Step 2, Person 2.");
    expect(s.currentField!.id).toBe("p2_name");
    expect(s.progress.answers.p2_listed).toBe("yes");
    expect(out).toContain("On page 4.");
    // and back again
    await s.onSpeech("start at step 1");
    expect(s.currentField!.id).toBe("s1_name");
  });

  it("go back from the first question returns to the picker", async () => {
    const s = new PhoneSession(SPECS, fakeChat());
    await s.onSpeech("yes");
    await s.onSpeech("Medicaid");
    expect(said(await s.onSpeech("go back"))).toContain("Which application is it?");
    expect(said(await s.onDtmf("1"))).toContain("What is your preferred language?");
  });

  it("help on the Medicaid form offers and transfers to Louisiana Medicaid", async () => {
    const s = new PhoneSession(SPECS, fakeChat());
    await s.onSpeech("yes");
    await s.onSpeech("full Medicaid");
    const help = said(await s.onSpeech("help"));
    expect(help).toContain("Louisiana Medicaid, weekdays");
    expect(help).not.toContain("LaSHIP");
    const t = await s.onSpeech("yes");
    expect(t.at(-1)).toEqual({ type: "end", transfer: "+18883426207" });
  });

  it("without the paper form, offers Medicaid's help for the Medicaid form", async () => {
    const s = new PhoneSession(SPECS, fakeChat());
    expect(said(await s.onSpeech("no"))).toContain("Which application do you need?");
    expect(said(await s.onSpeech("full Medicaid"))).toContain("connect you to Louisiana Medicaid");
  });

  it("the Appendix D question asks only yes or no and promises nothing more about health", async () => {
    const s = new PhoneSession(SPECS, fakeChat());
    await s.onSpeech("yes");
    await s.onSpeech("full Medicaid");
    const out = said(await s.onSpeech("skip to appendix D"));
    expect(out).toContain("Just tell me yes or no");
    expect(s.currentField!.id).toBe("ad_needed");
  });
});
