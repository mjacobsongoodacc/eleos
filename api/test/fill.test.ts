import { describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";
import { PDFDocument, PDFTextField } from "pdf-lib";
import { extract, grounded, normalizeDate, normalizePhone, normalizeValue, review, valuesForPdf } from "../src/fill/extract.js";
import { FIELDS, FIELD_BY_ID, applies } from "../src/fill/fields.js";
import { fillPdf, FORM_PDF, readBack, SSN_PDF_FIELD } from "../src/fill/pdf.js";
import { transcriptOf } from "../src/fill/vapi.js";
import { app } from "../src/app.js";

const SAMPLE = new URL("../samples/call-marcus-williams.txt", import.meta.url);

/** A fake model that returns fixed JSON and records what it was sent. */
function fakeModel(fields: Record<string, unknown>) {
  const seen: string[] = [];
  const fn = async (system: string, user: string) => { seen.push(system, user); return JSON.stringify({ fields }); };
  return { fn, seen };
}

describe("field map", () => {
  it("points at real fields in the real PDF", async () => {
    const form = (await PDFDocument.load(await readFile(FORM_PDF))).getForm();
    for (const f of FIELDS) {
      if (f.pdf) expect(() => form.getField(f.pdf!), f.id).not.toThrow();
      for (const box of Object.values(f.boxes ?? {})) expect(() => form.getField(box), `${f.id}:${box}`).not.toThrow();
    }
  });

  it("never maps a paper-only field to the PDF", () => {
    for (const f of FIELDS.filter((x) => x.paperOnly)) expect(f.pdf).toBeUndefined();
    expect(FIELDS.some((f) => f.pdf === SSN_PDF_FIELD)).toBe(false);
  });

  it("skips the coverage questions when the caller doesn't need coverage", () => {
    expect(applies(FIELD_BY_ID.get("condition")!, { needs_coverage: "no" })).toBe(false);
    expect(applies(FIELD_BY_ID.get("condition")!, { needs_coverage: "yes" })).toBe(true);
    // born_us depends on citizen, which depends on coverage
    expect(applies(FIELD_BY_ID.get("born_us")!, { needs_coverage: "no", citizen: "yes" })).toBe(false);
  });
});

describe("normalizing", () => {
  it("reads dates the way people say them", () => {
    expect(normalizeDate("March 3rd, 1991")).toBe("03/03/1991");
    expect(normalizeDate("3/3/91")).toBe("03/03/1991");
    expect(normalizeDate("1991-03-03")).toBe("03/03/1991");
    expect(normalizeDate("02/30/1991")).toBeNull();
  });
  it("formats phones, states, ZIPs and names", () => {
    expect(normalizePhone("504 555 0186")).toBe("(504) 555-0186");
    expect(normalizePhone("1-504-555-0186")).toBe("(504) 555-0186");
    expect(normalizeValue(FIELD_BY_ID.get("home_state")!, "Louisiana").value).toBe("LA");
    expect(normalizeValue(FIELD_BY_ID.get("home_zip")!, "70119").value).toBe("70119");
    expect(normalizeValue(FIELD_BY_ID.get("home_zip")!, "7011").note).toBeTruthy();
    expect(normalizeValue(FIELD_BY_ID.get("name")!, "Marcus Anthony Williams Junior").value).toBe("Marcus Anthony Williams Jr.");
    expect(normalizeValue(FIELD_BY_ID.get("sex")!, "male").value).toBe("Male");
    expect(normalizeValue(FIELD_BY_ID.get("race")!, ["Black or African American", "Martian"]).value).toEqual(["Black or African American"]);
  });
  it("only trusts quotes that are in the transcript", () => {
    expect(grounded("Zip is 70117. No, sorry, 70119", "Caller: Zip is 70117. No, sorry, 70119. I just moved.")).toBe(true);
    expect(grounded("I live in Baton Rouge", "Caller: New Orleans, Louisiana.")).toBe(false);
  });
});

describe("extract", () => {
  it("masks the SSN before the model sees the call", async () => {
    const m = fakeModel({});
    const r = await extract(await readFile(SAMPLE, "utf8"), { model: m.fn });
    expect(m.seen.join("\n")).not.toContain("078-05-1120");
    expect(r.privacy.masked).toBe(true);
  });

  it("drops paper-only and unknown fields, caps made-up quotes, and flags what's missing", async () => {
    const transcript = "Rep: Name?\nCaller: Marcus Williams.\nRep: Need coverage?\nCaller: Yes.";
    const m = fakeModel({
      name: { value: "Marcus Williams", confidence: 0.95, evidence: "Marcus Williams" },
      ssn: { value: "078-05-1120", confidence: 1, evidence: "x" },
      favorite_color: { value: "blue", confidence: 1 },
      home_city: { value: "Baton Rouge", confidence: 0.99, evidence: "I live in Baton Rouge" },
      needs_coverage: { value: "Yes", confidence: 0.95, evidence: "Need coverage? Caller: Yes" },
    });
    const r = await extract(transcript, { model: m.fn });
    const by = Object.fromEntries(r.fields.map((f) => [f.id, f]));
    expect(by.name.status).toBe("filled");
    expect(by.ssn.value).toBeNull();
    expect(by.ssn.status).toBe("paper_only");
    expect(by.favorite_color).toBeUndefined();
    expect(by.home_city.status).toBe("confirm"); // quote isn't in the call
    expect(by.home_city.confidence).toBeLessThanOrEqual(0.5);
    expect(by.dob.status).toBe("missing");
    expect(by.citizen.status).toBe("missing"); // applies because coverage = yes
    expect(by.tax_spouse.status).toBe("skipped");
  });

  it("review recomputes what applies after the rep edits", () => {
    const r = review({ needs_coverage: "no" });
    expect(r.fields.find((f) => f.id === "citizen")!.status).toBe("skipped");
  });
});

describe("PDF", () => {
  it("fills the real form, keeps it editable, and never writes the SSN", async () => {
    const values = {
      name: "Marcus Anthony Williams Jr.", home_city: "New Orleans", home_state: "LA", phone: "(504) 555-0186",
      sex: "Male", race: ["Black or African American"], needs_coverage: "yes", citizen: "yes", veteran: "yes",
      files_taxes: "no", tax_joint: "yes", tax_spouse: "Should not appear", ssn: "078-05-1120",
    };
    const { bytes, report } = await fillPdf(values);
    expect(report.problems).toEqual([]);
    const back = await readBack(bytes);
    expect(back.name).toBe("Marcus Anthony Williams Jr.");
    expect(back.sex).toBe("Male");
    expect(back.race).toEqual(["Black or African American"]);
    expect(back.veteran).toBe("Yes");
    expect(back.tax_spouse).toBeUndefined(); // 7a doesn't apply when not filing
    const form = (await PDFDocument.load(bytes)).getForm();
    expect((form.getField(SSN_PDF_FIELD) as PDFTextField).getText()).toBeUndefined();
    expect(form.getFields().some((f) => f.isReadOnly())).toBe(false);
    expect(valuesForPdf(values)).not.toHaveProperty("ssn");
  });
});

describe("routes", () => {
  it("serves the rep page and a filled PDF", async () => {
    expect((await app.request("/api/fill/assist")).status).toBe(200);
    const res = await app.request("/api/fill/pdf", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ values: { name: "Test Person" } }),
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/pdf");
  });
});

describe("vapi", () => {
  it("labels the speakers", () => {
    const t = transcriptOf({ id: "x", artifact: { messages: [{ role: "system", message: "sys" }, { role: "bot", message: "Hi" }, { role: "user", message: "Hello" }] } });
    expect(t).toBe("Rep: Hi\nCaller: Hello");
  });
});

describe("assemblyai", async () => {
  const { formatTranscript, labelSpeakers, transcribeCall } = await import("../src/fill/assemblyai.js");

  it("calls the rep the one who asks questions", () => {
    const names = labelSpeakers([
      { speaker: "A", text: "Hi, I need Medicaid." },
      { speaker: "B", text: "Sure. What's your name? And your date of birth?" },
      { speaker: "A", text: "Rosa Batiste." },
    ]);
    expect(names.get("B")).toBe("Rep");
    expect(names.get("A")).toBe("Caller");
  });

  it("keeps the caller's own words next to the English", () => {
    const t = formatTranscript({
      id: "t", status: "completed", language_code: "es",
      utterances: [
        { speaker: "A", text: "¿Cómo se llama?", translated_texts: { en: "What is your name?" } },
        { speaker: "B", text: "Me llamo Rosa Batiste.", translated_texts: { en: "My name is Rosa Batiste." } },
      ],
    });
    expect(t.translated).toBe(true);
    expect(t.text).toBe('Rep: What is your name?  [said: "¿Cómo se llama?"]\nCaller: My name is Rosa Batiste.  [said: "Me llamo Rosa Batiste."]');
  });

  it("uploads, asks for speakers + Medical Mode + translation, polls, and deletes the transcript", async () => {
    const calls: { url: string; method: string; body?: any }[] = [];
    let polls = 0;
    const fetchFn = (async (url: string, init: RequestInit = {}) => {
      const method = init.method ?? "GET";
      calls.push({ url, method, body: typeof init.body === "string" ? JSON.parse(init.body) : undefined });
      const json = (o: unknown) => new Response(JSON.stringify(o), { status: 200, headers: { "Content-Type": "application/json" } });
      if (url.endsWith("/v2/upload")) return json({ upload_url: "https://cdn.example/a" });
      if (url.endsWith("/v2/transcript") && method === "POST") return json({ id: "abc123", status: "queued" });
      if (method === "DELETE") return new Response(null, { status: 204 });
      polls++;
      return json(polls < 2 ? { id: "abc123", status: "processing" } : {
        id: "abc123", status: "completed", language_code: "en",
        utterances: [{ speaker: "A", text: "What's your name?" }, { speaker: "B", text: "Marcus." }],
      });
    }) as typeof fetch;
    const t = await transcribeCall(new Blob(["x"]), { key: "k", fetchFn, pollMs: 1 });
    expect(t.text).toBe("Rep: What's your name?\nCaller: Marcus.");
    const req = calls.find((c) => c.method === "POST" && c.url.endsWith("/v2/transcript"))!.body;
    expect(req).toMatchObject({ audio_url: "https://cdn.example/a", speaker_labels: true, domain: "medical-v1", language_detection: true });
    expect(req.speech_understanding.request.translation.target_languages).toEqual(["en"]);
    expect(calls.at(-1)!.method).toBe("DELETE");
  });
});
