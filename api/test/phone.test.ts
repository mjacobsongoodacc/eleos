import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { AddressInfo } from "node:net";
import WebSocket from "ws";

process.env.MODEL_PROVIDER = "mock";

const { formSpec } = await import("../src/spec/form-1mb.js");
const { report } = await import("../src/spec/engine.js");
const { handleChat } = await import("../src/chat/handler.js");
const { buildSystemPrompt } = await import("../src/chat/prompt.js");
const { PhoneSession, TRANSFER_TO } = await import("../src/phone/session.js");
const { speechIntent, dtmfIntent } = await import("../src/phone/intent.js");
const { speakLabel, speakPhone } = await import("../src/phone/phrases.js");
const { twilioSignature, relayToken, verifyRelayToken } = await import("../src/phone/twilio.js");
const { vapiRoutes, VAPI_END_CALL_PHRASES, VAPI_FEATURES } = await import("../src/phone/vapi.js");
const { PHRASES } = await import("../src/phone/phrases.js");
type Output = import("../src/phone/session.js").Output;
type ChatFn = import("../src/phone/session.js").ChatFn;

const said = (out: Output[]) => out.filter((o) => o.type === "say").map((o) => (o as { text: string }).text).join(" ");

/** A chat stand-in that records calls and answers with a fixed reply. */
function fakeChat(reply = "It means the amount before taxes.", actions: any[] = []) {
  return vi.fn<ChatFn>(async (_spec, req) => ({
    reply,
    actions,
    privacy: { masked: false, kinds: [], notice: null },
    userMessage: req.messages.at(-1)!.content,
    fieldId: req.fieldId ?? null,
    degraded: false,
    rejected: [],
    addedByCode: [],
  }));
}

/** Answer the whole form by voice: gates from `yes`, Section 8 rows "no", everything else "done". */
async function walk(s: InstanceType<typeof PhoneSession>, yes: string[]) {
  let turns = 0;
  while (s.phase === "form" && turns++ < 200) {
    const f = s.currentField!;
    const word = f.kind === "gate" ? (yes.includes(f.id) ? "Yes." : "No.") : f.kind === "row" ? "No." : "Done.";
    await s.onSpeech(word);
  }
  return turns;
}

describe("phone: what the caller means", () => {
  it.each([
    ["Yes.", "yes"], ["Yeah, I have it.", "yes"], ["Sí", "yes"], ["uh huh", "yes"],
    ["No.", "no"], ["Nope", "no"], ["no tengo", "no"],
    ["Done.", "done"], ["I’m done", "done"], ["I wrote it down", "done"], ["Next", "done"], ["listo", "done"],
    ["skip", "skip"], ["repeat that please", "repeat"], ["go back", "back"],
    ["Can I talk to a person?", "help"], ["ayuda", "help"],
    ["Thank you, goodbye", "goodbye"], ["español", "spanish"], ["okay", "okay"], ["", "empty"],
    ["What counts as income?", "question"], ["yes but what counts as income", "question"], ["Male", "question"],
  ])("%j -> %s", (text, intent) => expect(speechIntent(text)).toBe(intent));

  it("keypad", () => {
    expect([dtmfIntent("1"), dtmfIntent("2"), dtmfIntent("#"), dtmfIntent("*"), dtmfIntent("0"), dtmfIntent("5")]).toEqual(["yes", "no", "done", "repeat", "help", null]);
  });

  it("labels and numbers read well aloud", () => {
    expect(speakLabel("First name / Middle initial / Last name / Suffix (Sr., Jr., etc.)")).toBe("First name, Middle initial, Last name, Suffix");
    expect(speakLabel("Sign here: / Date:")).toBe("Sign here, Date");
    expect(speakPhone("1-800-259-5300")).toBe("1, 8 0 0, 2 5 9, 5 3 0 0");
  });
});

describe("phone: a whole call", () => {
  it("walks Dorothy (single, Social Security only) from greeting to the finish steps", async () => {
    const chat = fakeChat();
    const s = new PhoneSession(formSpec, chat);
    expect(PhoneSession.greeting()).toMatch(/never say your Social Security number/);
    const first = said(await s.onSpeech("Yes, I have it."));
    expect(first).toMatch(/^Great\./);
    expect(first).toContain("What is your preferred language?");
    const turns = await walk(s, ["s6_other_money"]);
    expect(s.phase).toBe("finished");
    expect(report(formSpec, s.progress).complete).toBe(true);
    expect(s.progress.answers).toMatchObject({ s3_married_living_together: "no", s5_anyone_works: "no", s6_other_money: "yes", s7_medical_bills: "no" });
    expect(turns).toBeLessThan(60);
    expect(chat).not.toHaveBeenCalled(); // no questions asked, so the model never ran
    expect(said(await s.onSpeech("repeat"))).toContain("Baton Rouge");
    const bye = await s.onSpeech("goodbye");
    expect(bye.at(-1)).toEqual({ type: "end" });
  });

  it("walks Harold & Gloria (married, job, spouse applying) and asks for the spouse's signature", async () => {
    const s = new PhoneSession(formSpec, fakeChat());
    await s.onDtmf("1"); // has the form
    const seen: string[] = [];
    let turns = 0;
    while (s.phase === "form" && turns++ < 200) {
      const f = s.currentField!;
      seen.push(f.id);
      await s.onDtmf(f.kind === "gate" ? (["s3_married_living_together", "s3_spouse_applying", "s5_anyone_works", "s6_other_money"].includes(f.id) ? "1" : "2") : f.kind === "row" ? "2" : "#");
    }
    expect(s.phase).toBe("finished");
    expect(seen).toEqual(expect.arrayContaining(["s3_spouse_ssn", "s5_gross_pay", "sign_spouse"]));
    expect(seen).not.toContain("s7_provider");
  });

  it("checkbox questions and Section 8 rows take yes/no and say which box to check", async () => {
    const s = new PhoneSession(formSpec, fakeChat());
    await s.onSpeech("yes");
    while ((s.currentField!.id as string) !== "s4_other_insurance") {
      const f = s.currentField!;
      await s.onSpeech(f.kind === "gate" ? "no" : "done");
    }
    expect(said(await s.onSpeech("No"))).toMatch(/^Okay, check No on the form\./);
    while ((s.currentField!.id as string) !== "s8_checking") {
      const f = s.currentField!;
      await s.onSpeech(f.kind === "gate" ? "no" : "done");
    }
    expect(said(await s.onSpeech("yes"))).toMatch(/write who owns it/);
    expect(s.currentField!.id).toBe("s8_checking"); // still writing the details
    await s.onSpeech("done");
    expect(s.currentField!.id).toBe("s8_savings");
  });

  it("questions printed with a ? that aren't checkboxes still wait for done", async () => {
    const s = new PhoneSession(formSpec, fakeChat());
    await s.onSpeech("yes");
    let text = "";
    while ((s.currentField!.id as string) !== "s6_source") {
      const f = s.currentField!;
      text = said(await s.onSpeech(f.kind === "gate" ? (f.id === "s6_other_money" ? "yes" : "no") : "done"));
    }
    expect(text).toMatch(/Where does it come from\?.*Say done when it's written\.$/);
    expect(said(await s.onSpeech("yes"))).toMatch(/^How much are they paid/); // "yes" = written
  });

  it("explains Section 7 without asking about care, and keeps the answer on the call", async () => {
    const chat = fakeChat();
    const s = new PhoneSession(formSpec, chat);
    await s.onSpeech("yes");
    let text = "";
    while ((s.currentField!.id as string) !== "s7_medical_bills") {
      const f = s.currentField!;
      text = said(await s.onSpeech(f.kind === "gate" ? "no" : "done"));
    }
    expect(text).toContain("I won't ask about your care or your bills");
    await s.onSpeech("yes");
    expect(s.currentField!.id).toBe("s7_who_received_care");
    await s.onSpeech("what does dates of service mean");
    // The model is asked about the field, but the Section 7 answer is stripped server-side as always.
    const req = chat.mock.calls.at(-1)![1];
    expect(req.mode).toBe("phone");
    expect(req.fieldId).toBe("s7_who_received_care");
  });
});

describe("phone: questions, privacy, help", () => {
  it("a question goes to the model about the current field; show_aid is read aloud", async () => {
    const aid = formSpec.aids.find((a) => a.id === "form.cover_language")!;
    const chat = fakeChat("Check the box for English.", [{ type: "show_aid", aidId: aid.id, aid }]);
    const s = new PhoneSession(formSpec, chat);
    await s.onSpeech("yes");
    const out = said(await s.onSpeech("Which box do I check for English?"));
    expect(chat).toHaveBeenCalledOnce();
    expect(chat.mock.calls[0][1]).toMatchObject({ fieldId: "cover_language", mode: "phone", language: "English" });
    expect(out).toContain("Check the box for English.");
    expect(out).toContain(aid.spoken);
    expect(out).toContain("Say done when it's written.");
    expect(s.currentField!.id).toBe("cover_language");
  });

  it("a spoken SSN never reaches the model", async () => {
    const chat = fakeChat();
    const s = new PhoneSession(formSpec, chat);
    await s.onSpeech("yes");
    const out = said(await s.onSpeech("my social is 123 45 6789"));
    expect(out).toMatch(/don't say that number out loud/);
    expect(chat).not.toHaveBeenCalled();
  });

  it("help reads the counselor numbers and transfers only to LaSHIP", async () => {
    const s = new PhoneSession(formSpec, fakeChat());
    await s.onSpeech("yes");
    const help = said(await s.onSpeech("I need help"));
    expect(help).toContain("1, 8 0 0, 2 5 9, 5 3 0 0");
    expect(help).not.toContain("5301");
    expect(help).toMatch(/connect you to LaSHIP/);
    const out = await s.onSpeech("yes");
    expect(out.at(-1)).toEqual({ type: "end", transfer: "+18002595300" });
    expect(TRANSFER_TO).toBe("+18002595300");
  });

  it("declining the transfer goes back to the same question", async () => {
    const s = new PhoneSession(formSpec, fakeChat());
    await s.onSpeech("yes");
    await s.onSpeech("done"); // cover_language
    await s.onDtmf("0");
    const out = said(await s.onSpeech("no"));
    expect(out).toMatch(/^Okay, let's keep going\./);
    expect(out).toContain("Write your name the way it appears on your Medicare card");
  });

  it("the model's handoff becomes the spoken help offer", async () => {
    const s = new PhoneSession(formSpec, fakeChat("Medicaid decides who qualifies. Apply even if you're not sure.", [{ type: "handoff", reason: "eligibility_question", contacts: [] }]));
    await s.onSpeech("yes");
    const out = said(await s.onSpeech("Will I qualify for this program?"));
    expect(out).toMatch(/Apply even if.*Here is free help.*connect you to LaSHIP/);
    expect(s.phase).toBe("offer_transfer");
  });

  it("a model failure offers a person instead of going silent", async () => {
    const s = new PhoneSession(formSpec, vi.fn<ChatFn>(async () => { throw new Error("down"); }));
    await s.onSpeech("yes");
    expect(said(await s.onSpeech("what is a parish"))).toMatch(/trouble.*free help/);
  });

  it("no form: offers LaSHIP, then goes over the questions anyway", async () => {
    const s = new PhoneSession(formSpec, fakeChat());
    expect(said(await s.onSpeech("No, I don't"))).toMatch(/mail you the form/);
    expect(said(await s.onSpeech("no"))).toMatch(/so you know what to gather/);
    expect(s.phase).toBe("form");
  });

  it("go back undoes the last answer; skip only works on optional questions", async () => {
    const s = new PhoneSession(formSpec, fakeChat());
    await s.onSpeech("yes");
    expect(said(await s.onSpeech("skip"))).toMatch(/needed for your application/); // cover_language is required
    await s.onSpeech("done");
    expect(s.currentField!.id).toBe("s1_name");
    expect(said(await s.onSpeech("go back"))).toMatch(/^Okay, going back\./);
    expect(s.currentField!.id).toBe("cover_language");
    while ((s.currentField!.id as string) !== "s1_hispanic") await s.onSpeech("done");
    await s.onSpeech("skip");
    expect(s.currentField!.id).toBe("s1_race");
  });

  it("silence: a nudge, then a goodbye", () => {
    const s = new PhoneSession(formSpec, fakeChat());
    expect(said(s.onIdle(1))).toMatch(/still there/);
    const out = s.onIdle(3);
    expect(out.at(-1)).toEqual({ type: "end" });
  });
});

describe("phone: Spanish", () => {
  it("2 during the greeting switches to Spanish; the model explains each question in Spanish", async () => {
    const chat = fakeChat("Marque el idioma que prefiere.");
    const s = new PhoneSession(formSpec, chat);
    const out = await s.onDtmf("2");
    expect(out[0]).toEqual({ type: "language", lang: "es" });
    expect(said(out)).toMatch(/seguimos en español/);
    const start = said(await s.onSpeech("Sí"));
    expect(start).toMatch(/^Muy bien\./);
    expect(start).toContain("What is your preferred language?"); // the printed English label, to find it on paper
    expect(start).toContain("Marque el idioma que prefiere.");
    expect(chat.mock.calls[0][1]).toMatchObject({ language: "Spanish", fieldId: "cover_language", mode: "phone" });
    await s.onSpeech("listo");
    expect(s.currentField!.id).toBe("s1_name");
  });

  it("after the caller hears 'press 2 for no', 2 means no", async () => {
    const s = new PhoneSession(formSpec, fakeChat());
    await s.onSpeech("what is this");
    await s.onDtmf("2");
    expect(s.lang).toBe("en");
    expect(s.phase).toBe("no_form");
  });
});

describe("phone: prompt", () => {
  it("phone mode never tells the caller to tap or look at a screen", () => {
    const field = formSpec.fields.find((f) => f.id === "s6_gross_amount")!;
    const p = buildSystemPrompt(formSpec, field, { answers: { s6_other_money: "yes" }, done: [] }, "phone");
    expect(p).toContain("This is a PHONE CALL");
    expect(p).not.toMatch(/'I wrote it'|Talk to a person|picture viewer|free help is now on the screen/);
    // text mode is unchanged
    expect(buildSystemPrompt(formSpec, field, { answers: { s6_other_money: "yes" }, done: [] }, "text")).toContain("picture viewer");
  });

  it("the real chat handler accepts phone mode (mock model)", async () => {
    const res = await handleChat(formSpec, { fieldId: "s1_name", progress: { answers: {}, done: [] }, messages: [{ role: "user", content: "what name do I use" }], mode: "phone", language: "English" });
    expect(res.reply).toBeTruthy();
  });
});

describe("phone: Twilio server", () => {
  const AUTH = "test-auth-token";
  let base = "";
  let close: () => void;

  beforeAll(async () => {
    const { serve } = await import("@hono/node-server");
    const { createServerApp } = await import("../src/server.js");
    const { phoneConfig } = await import("../src/phone/twilio.js");
    const { root, injectWebSocket } = createServerApp({
      chat: fakeChat(),
      config: { ...phoneConfig, authToken: AUTH, publicUrl: "", allowUnsigned: false, maxCalls: 1 },
    });
    await new Promise<void>((resolve) => {
      const server = serve({ fetch: root.fetch, port: 0 }, (info: AddressInfo) => {
        base = `http://localhost:${info.port}`;
        resolve();
      });
      injectWebSocket(server as any);
      close = () => server.close();
    });
  });
  afterAll(() => close?.());

  const postTwilio = (path: string, params: Record<string, string>, sign = true) =>
    fetch(`${base}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        ...(sign ? { "X-Twilio-Signature": twilioSignature(AUTH, `${base}${path}`, params) } : {}),
      },
      body: new URLSearchParams(params),
    });

  it("signature algorithm matches Twilio's documented example", () => {
    const params = { CallSid: "CA1234567890ABCDE", Caller: "+12349013030", Digits: "1234", From: "+12349013030", To: "+18005551212" };
    expect(twilioSignature("12345", "https://mycompany.com/myapp.php?foo=1&bar=2", params)).toBe("0/KCTR6DLpKmkAf8muzZqo1nDgQ=");
  });

  it("rejects unsigned webhooks", async () => {
    const r = await postTwilio("/phone/incoming", { CallSid: "CA1" }, false);
    expect(r.status).toBe(403);
  });

  it("answers a signed call with ConversationRelay TwiML", async () => {
    const r = await postTwilio("/phone/incoming", { CallSid: "CA1", From: "+15045550100" });
    const body = await r.text();
    expect(r.headers.get("content-type")).toContain("text/xml");
    expect(body).toContain("<Connect action=");
    expect(body).toMatch(/<ConversationRelay url="ws:\/\/localhost:\d+\/phone\/relay\?t=CA1\.\d+\.[\w-]+"/);
    expect(body).toContain('dtmfDetection="true"');
    expect(body).not.toContain("5045550100");
  });

  it("transfers only to LaSHIP", async () => {
    const ok = await (await postTwilio("/phone/after", { CallSid: "CA1", HandoffData: JSON.stringify({ transfer: "+18002595300" }) })).text();
    expect(ok).toContain("<Dial>+18002595300</Dial>");
    const evil = await (await postTwilio("/phone/after", { CallSid: "CA1", HandoffData: JSON.stringify({ transfer: "+19005551234" }) })).text();
    expect(evil).toContain("<Hangup/>");
    expect(evil).not.toContain("Dial");
  });

  it("relay tokens are bound to a call and expire", () => {
    const t = relayToken(AUTH, "CA9", 1_000_000);
    expect(verifyRelayToken(AUTH, t, 1_000_000)).toBe("CA9");
    expect(verifyRelayToken(AUTH, t, 1_000_000 + 121_000)).toBeNull();
    expect(verifyRelayToken("other", t, 1_000_000)).toBeNull();
    expect(verifyRelayToken(AUTH, t.replace("CA9", "CA8"), 1_000_000)).toBeNull();
  });

  const connect = (token: string) => {
    const ws = new WebSocket(`${base.replace("http", "ws")}/phone/relay?t=${encodeURIComponent(token)}`);
    const inbox: any[] = [];
    const waiters: (() => void)[] = [];
    ws.on("message", (d) => {
      inbox.push(JSON.parse(String(d)));
      waiters.splice(0).forEach((w) => w());
    });
    const next = async () => {
      while (!inbox.length) await new Promise<void>((r) => waiters.push(r));
      return inbox.shift();
    };
    const closed = new Promise<number>((r) => ws.on("close", (code) => r(code)));
    return { ws, next, closed, opened: new Promise((r) => ws.on("open", r)) };
  };

  it("runs a call over the WebSocket, and the call cap turns the next caller away", async () => {
    const c = connect(relayToken(AUTH, "CA42"));
    await c.opened;
    c.ws.send(JSON.stringify({ type: "setup", callSid: "CA42", from: "+15045550100", to: "+15045550199" }));
    c.ws.send(JSON.stringify({ type: "prompt", voicePrompt: "Yes, I do.", lang: "en-US", last: true }));
    expect((await c.next()).token).toContain("Which application is it?");
    c.ws.send(JSON.stringify({ type: "dtmf", digit: "1" }));
    const first = await c.next();
    expect(first).toMatchObject({ type: "text", last: true });
    expect(first.token).toContain("What is your preferred language?");
    c.ws.send(JSON.stringify({ type: "dtmf", digit: "#" }));
    expect((await c.next()).token).toContain("First name");

    const busy = await (await postTwilio("/phone/incoming", { CallSid: "CA43" })).text();
    expect(busy).toMatch(/lines are busy.*<Hangup\/>/);

    c.ws.send(JSON.stringify({ type: "prompt", voicePrompt: "Spanish", lang: "en-US", last: true }));
    expect(await c.next()).toEqual({ type: "language", ttsLanguage: "es-US", transcriptionLanguage: "es-US" });
    c.ws.close();
    await c.closed;
  });

  describe("basic mode (trial accounts: Gather + Say)", () => {
    const turn = async (sid: string, p: Record<string, string>) => (await postTwilio("/phone/basic/turn", { CallSid: sid, ...p })).text();

    it("rejects unsigned webhooks", async () => {
      expect((await postTwilio("/phone/basic", { CallSid: "CB0" }, false)).status).toBe(403);
    });

    it("runs a call one HTTP turn at a time, with speech and keys", async () => {
      const first = await (await postTwilio("/phone/basic", { CallSid: "CB1", From: "+15045550100" })).text();
      expect(first).toMatch(/<Gather input="speech dtmf" action="http:\/\/localhost:\d+\/phone\/basic\/turn"/);
      expect(first).toContain('finishOnKey=""');
      expect(first).toContain('actionOnEmptyResult="true"');
      expect(first).toMatch(/<Say language="en-US">Hi, this is Eleos/);
      expect(first).not.toContain("5045550100");

      expect(await turn("CB1", { SpeechResult: "Yes I have it.", Confidence: "0.9" })).toContain("Which application is it?");
      expect(await turn("CB1", { SpeechResult: "Medicare savings.", Confidence: "0.9" })).toContain("What is your preferred language?");
      expect(await turn("CB1", { Digits: "#" })).toContain("First name, Middle initial");
      const q = await turn("CB1", { SpeechResult: "Do I use my middle name?" });
      expect(q).toContain("It means the amount before taxes."); // fakeChat answered
      expect(q).toContain("<Gather");
      expect(await turn("CB1", { SpeechResult: "Goodbye." })).toMatch(/Thank you for calling Eleos.*<Hangup\/>/); // frees the one call slot
    });

    it("silence: quiet re-listen, then a nudge every 90 seconds, then goodbye", async () => {
      await postTwilio("/phone/basic", { CallSid: "CB2" });
      const quiet = await turn("CB2", {});
      expect(quiet).toContain("<Gather");
      expect(quiet).not.toContain("<Say");
      await turn("CB2", {});
      expect(await turn("CB2", {})).toContain("still there");
      for (let i = 0; i < 5; i++) await turn("CB2", {});
      const bye = await turn("CB2", {});
      expect(bye).toMatch(/hang up now.*<Hangup\/>/);
      expect(bye).not.toContain("<Gather");
      expect(await turn("CB2", { SpeechResult: "hello?" })).toMatch(/lost track of this call/);
    });

    it("switches to Spanish and transfers only to LaSHIP", async () => {
      await postTwilio("/phone/basic", { CallSid: "CB3" });
      const es = await turn("CB3", { Digits: "2" });
      expect(es).toContain('<Gather input="speech dtmf"');
      expect(es).toContain('language="es-US"');
      expect(es).toMatch(/seguimos en español/);
      await turn("CB3", { Digits: "0" });
      expect(await turn("CB3", { Digits: "1" })).toMatch(/<Say language="es-US">Le comunico con LaSHIP.*<Dial>\+18002595300<\/Dial>/);
    });
  });

  it("closes a socket with a forged token or a different call's setup", async () => {
    const bad = connect("CA1.9999999999.forged");
    expect(await bad.closed).toBe(1008);
    const other = connect(relayToken(AUTH, "CA50"));
    await other.opened;
    other.ws.send(JSON.stringify({ type: "setup", callSid: "CA51" }));
    expect(await other.closed).toBe(1008);
  });
});

describe("phone: Vapi custom LLM", () => {
  const SECRET = "vapi-test-secret";
  const app = vapiRoutes({ chat: fakeChat(), config: { secret: SECRET, allowUnsigned: false, maxCalls: 2 } });
  const call = (body: object, auth = `Bearer ${SECRET}`) =>
    app.request("/chat/completions", { method: "POST", headers: { "Content-Type": "application/json", Authorization: auth }, body: JSON.stringify(body) });
  /** Concatenate the streamed content and collect tool calls. */
  const read = async (r: Response) => {
    const events = (await r.text()).split("\n").filter((l) => l.startsWith("data: ")).map((l) => l.slice(6));
    expect(events.at(-1)).toBe("[DONE]");
    const chunks = events.slice(0, -1).map((e) => JSON.parse(e));
    return {
      text: chunks.map((c) => c.choices[0].delta.content ?? "").join(""),
      tools: chunks.flatMap((c) => c.choices[0].delta.tool_calls ?? []),
      finish: chunks.at(-1).choices[0].finish_reason,
    };
  };
  let history: { role: string; content: string }[] = [];
  const turn = async (id: string, said: string) => {
    history.push({ role: "user", content: said });
    const out = await read(await call({ model: "eleos", stream: true, call: { id }, messages: [{ role: "system", content: "x" }, ...history] }));
    history.push({ role: "assistant", content: out.text });
    return out;
  };

  it("rejects a wrong key", async () => {
    expect((await call({ messages: [] }, "Bearer nope")).status).toBe(401);
  });

  it("greeting is voice-only: no keypad, no Spanish offer", () => {
    const g = PhoneSession.greeting(VAPI_FEATURES);
    expect(g).not.toMatch(/press|oprima|español/i);
    expect(g).toMatch(/Do you have the paper application/);
  });

  it("walks the form over Vapi's OpenAI-style requests, then hangs up with an end-call phrase", async () => {
    history = [{ role: "assistant", content: PhoneSession.greeting(VAPI_FEATURES) }];
    await turn("vc1", "Yes, I have it.");
    const first = await turn("vc1", "The Medicare Savings one.");
    expect(first.text).toContain("What is your preferred language?");
    expect(first.text).not.toMatch(/press pound/);
    expect(first.finish).toBe("stop");
    expect((await turn("vc1", "Done.")).text).toContain("First name");
    expect((await turn("vc1", "What name do I use?")).text).toContain("It means the amount before taxes.");
    const bye = await turn("vc1", "Goodbye");
    expect(VAPI_END_CALL_PHRASES.some((p) => bye.text.includes(p))).toBe(true);
  });

  it("rebuilds the call from history if the server lost it (no call id)", async () => {
    history = [];
    for (const said of ["yes", "medicare savings", "done", "done"]) history.push({ role: "user", content: said }, { role: "assistant", content: "..." });
    history.push({ role: "user", content: "done" });
    const out = await read(await call({ stream: true, messages: history }));
    expect(out.text).toContain("Date of birth"); // cover, name, SSN done -> next is date of birth
  });

  it("help -> yes transfers to LaSHIP with Vapi's transferCall tool", async () => {
    history = [];
    await turn("vc2", "yes");
    expect((await turn("vc2", "I need help")).text).toMatch(/connect you to LaSHIP/);
    const t = await turn("vc2", "yes");
    expect(t.text).toMatch(/Connecting you to LaSHIP/);
    expect(t.finish).toBe("tool_calls");
    expect(t.tools[0].function).toEqual({ name: "transferCall", arguments: JSON.stringify({ destination: "+18002595300" }) });
  });

  it("end-call phrases match what the session actually says", () => {
    expect(PHRASES.en.goodbye).toContain(VAPI_END_CALL_PHRASES[0]);
    expect(PHRASES.en.idleGoodbye).toContain(VAPI_END_CALL_PHRASES[1]);
    expect(PHRASES.en.timeLimit).toContain(VAPI_END_CALL_PHRASES[2]);
    expect(PHRASES.en.lostCall).toContain(VAPI_END_CALL_PHRASES[3]);
  });

  it("answers non-streaming requests too", async () => {
    const r = await (await call({ stream: false, call: { id: "vc3" }, messages: [{ role: "user", content: "yes" }, { role: "assistant", content: "..." }, { role: "user", content: "Medicare savings" }] })).json();
    expect(r.choices[0].message.content).toContain("What is your preferred language?");
  });
});
