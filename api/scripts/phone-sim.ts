/**
 * Try the phone line in the terminal, no Twilio needed. Uses the real model if MODEL_API_KEY is set.
 *
 *   npm run phone:sim            type what a caller would say (or a key: 1 2 # * 0)
 *   npm run phone:sim -- --auto  play a scripted caller (Dorothy: single, Social Security only)
 */
import { createInterface } from "node:readline/promises";
import { config } from "../src/config.js";
import { formSpec } from "../src/spec/form-1mb.js";
import { PhoneSession, type Output } from "../src/phone/session.js";

const s = new PhoneSession(formSpec);
const show = (out: Output[]) => {
  for (const o of out) {
    if (o.type === "say") console.log(`\nELEOS: ${o.text}`);
    else if (o.type === "language") console.log(`\n[switch speech to ${o.lang}]`);
    else console.log(o.transfer ? `\n[transfer call to ${o.transfer}]` : "\n[hang up]");
  }
};
const turn = async (input: string) => {
  console.log(`\nCALLER: ${input}`);
  show(/^[0-9#*]$/.test(input) ? await s.onDtmf(input) : await s.onSpeech(input));
};

console.log(`(model: ${config.provider === "mock" ? "mock, no key set" : config.model})`);
console.log(`\nELEOS: ${PhoneSession.greeting()}`);

if (process.argv.includes("--auto")) {
  await turn("Yes, I have it.");
  for (let i = 0; s.phase === "form" && i < 120; i++) {
    const f = s.currentField!;
    if (f.id === "s1_ssn") await turn("It's 123 45 6789");
    if (f.id === "s6_gross_amount") await turn("Is that the amount before Medicare comes out?");
    if (f.id === "s8_checking") {
      await turn("yes");
      await turn("done");
      continue;
    }
    await turn(f.kind === "gate" ? (f.id === "s6_other_money" ? "Yes" : "No") : f.kind === "row" ? "No" : "Done");
  }
  await turn("Will I qualify?");
  await turn("no");
  await turn("goodbye");
} else {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  while (s.phase !== "ended") {
    const line = (await rl.question("\nYOU: ")).trim();
    if (!line) continue;
    show(/^[0-9#*]$/.test(line) ? await s.onDtmf(line) : await s.onSpeech(line));
  }
  rl.close();
}
