/**
 * Creates (or updates) the Eleos assistant on Vapi and gives it a free Vapi phone number.
 *
 *   needs in .env:  VAPI_API_KEY      (Vapi dashboard > API Keys > Private key)
 *                   VAPI_LLM_SECRET   (any long random string; Vapi sends it back to us as a Bearer token)
 *                   PHONE_PUBLIC_URL  (https URL of this server, e.g. your ngrok URL)
 *   optional:       VAPI_ASSISTANT_ID (set after the first run so later runs update instead of creating)
 *
 *   npm run vapi:setup
 *
 * Re-run it whenever the ngrok URL changes: it only updates the assistant's server URL.
 */
import "dotenv/config";
import { PhoneSession } from "../src/phone/session.js";
import { VAPI_END_CALL_PHRASES, VAPI_FEATURES } from "../src/phone/vapi.js";
import { TRANSFER_NUMBERS, TRANSFER_TO } from "../src/phone/session.js";

const KEY = process.env.VAPI_API_KEY;
const SECRET = process.env.VAPI_LLM_SECRET;
const PUBLIC = (process.env.PHONE_PUBLIC_URL || "").replace(/\/+$/, "");
const ASSISTANT_ID = process.env.VAPI_ASSISTANT_ID;
const AREA = process.env.VAPI_AREA_CODE || "504";

for (const [name, v] of Object.entries({ VAPI_API_KEY: KEY, VAPI_LLM_SECRET: SECRET, PHONE_PUBLIC_URL: PUBLIC })) {
  if (!v) {
    console.error(`Missing ${name} in api/.env`);
    process.exit(1);
  }
}
if (!PUBLIC.startsWith("https://")) {
  console.error("PHONE_PUBLIC_URL must be an https URL (Vapi refuses http)");
  process.exit(1);
}

async function vapi(method: string, path: string, body?: unknown) {
  const res = await fetch(`https://api.vapi.ai${path}`, {
    method,
    headers: { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) {
    console.error(`Vapi ${method} ${path} failed (${res.status}): ${text}`);
    process.exit(1);
  }
  return text ? JSON.parse(text) : {};
}

const model = {
  provider: "custom-llm",
  url: `${PUBLIC}/vapi/chat/completions`,
  model: "eleos",
  tools: [
    {
      type: "transferCall",
      // LaSHIP for the Medicare Savings Program form, Louisiana Medicaid for the full Medicaid form.
      destinations: [...TRANSFER_NUMBERS].map((number) => ({
        type: "number",
        number,
        message: number === TRANSFER_TO ? "Connecting you to LaSHIP now. Please hold." : "Connecting you to Louisiana Medicaid now. Please hold.",
      })),
    },
  ],
};

const assistantBody = {
  name: "Eleos",
  firstMessage: PhoneSession.greeting(VAPI_FEATURES),
  firstMessageMode: "assistant-speaks-first",
  model,
  endCallPhrases: VAPI_END_CALL_PHRASES,
  maxDurationSeconds: 45 * 60,
  backgroundSound: "off",
  // No recordings of callers. (Vapi still keeps a transcript in its call logs; see PHONE.md.)
  artifactPlan: { recordingEnabled: false },
};

let assistantId = ASSISTANT_ID;
if (assistantId) {
  await vapi("PATCH", `/assistant/${assistantId}`, { model, firstMessage: assistantBody.firstMessage, endCallPhrases: VAPI_END_CALL_PHRASES });
  console.log(`Updated assistant ${assistantId} -> ${model.url}`);
} else {
  const cred = await vapi("POST", "/credential", { provider: "custom-llm", apiKey: SECRET, name: "Eleos server" });
  const assistant = await vapi("POST", "/assistant", { ...assistantBody, credentialIds: [cred.id] });
  assistantId = assistant.id;
  console.log(`Created assistant ${assistantId}. Add this to api/.env so re-runs update it:\nVAPI_ASSISTANT_ID=${assistantId}`);

  const number = await vapi("POST", "/phone-number", { provider: "vapi", assistantId, numberDesiredAreaCode: AREA, name: "Eleos" });
  console.log(`\nFree Vapi number: ${number.number ?? "(activating, check Phone Numbers in the Vapi dashboard)"}`);
  console.log("It can take a few minutes to activate. Then call it.");
}
