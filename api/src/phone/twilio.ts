/**
 * Twilio plumbing: request signatures, the one-call WebSocket token, and the TwiML we answer with.
 * No Twilio SDK: the two things we need from it are a few lines each.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

export const phoneConfig = {
  /** Twilio Console > Account > API keys & tokens > Auth Token. Signs every webhook; also signs our WebSocket tokens. */
  authToken: process.env.TWILIO_AUTH_TOKEN || "",
  /** The public https URL Twilio calls, e.g. https://eleos-api.up.railway.app (no trailing slash). */
  publicUrl: (process.env.PHONE_PUBLIC_URL || "").replace(/\/+$/, ""),
  /** Local testing only: accept webhooks without a Twilio signature. Never set this in production. */
  allowUnsigned: process.env.PHONE_ALLOW_UNSIGNED === "true",
  /** Calls at once. Each one costs model calls, so this is also a spending cap. */
  maxCalls: Number(process.env.PHONE_MAX_CALLS || 5),
  maxMinutes: Number(process.env.PHONE_MAX_MINUTES || 45),
  /** Optional ConversationRelay voice settings. Blank = Twilio's defaults (ElevenLabs voice, Deepgram speech-to-text). */
  ttsProvider: process.env.PHONE_TTS_PROVIDER || "",
  voice: process.env.PHONE_VOICE || "",
  /** Basic mode (/phone/basic) <Say> voices, e.g. Polly.Joanna-Neural / Polly.Lupe-Neural. Blank = the account's default voice. */
  basicVoice: process.env.PHONE_BASIC_VOICE || "",
  basicVoiceEs: process.env.PHONE_BASIC_VOICE_ES || "",
};

const b64 = (buf: Buffer) => buf.toString("base64");
const b64url = (buf: Buffer) => buf.toString("base64url");

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * Twilio's webhook signature: HMAC-SHA1 over the full URL plus every POST param (sorted by name,
 * name then value, no separators), base64, keyed with the account's Auth Token.
 * https://www.twilio.com/docs/usage/webhooks/webhooks-security
 */
export function twilioSignature(authToken: string, url: string, params: Record<string, string>): string {
  const data = url + Object.keys(params).sort().map((k) => k + params[k]).join("");
  return b64(createHmac("sha1", authToken).update(data, "utf8").digest());
}

export function validTwilioSignature(authToken: string, url: string, params: Record<string, string>, signature: string | undefined): boolean {
  if (!authToken || !signature) return false;
  return safeEqual(twilioSignature(authToken, url, params), signature);
}

/**
 * The WebSocket can't carry a Twilio signature, so the TwiML hands it a token bound to this call
 * and good for 2 minutes: callSid.expiry.hmac.
 */
export function relayToken(secret: string, callSid: string, now = Date.now()): string {
  const exp = Math.floor(now / 1000) + 120;
  const mac = b64url(createHmac("sha256", secret).update(`${callSid}.${exp}`).digest());
  return `${callSid}.${exp}.${mac}`;
}

/** The callSid the token was issued for, or null if it's forged or expired. */
export function verifyRelayToken(secret: string, token: string | undefined, now = Date.now()): string | null {
  const [callSid, exp, mac] = (token ?? "").split(".");
  if (!callSid || !exp || !mac || !/^\d+$/.test(exp)) return null;
  if (Number(exp) * 1000 < now) return null;
  const want = b64url(createHmac("sha256", secret).update(`${callSid}.${exp}`).digest());
  return safeEqual(want, mac) ? callSid : null;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
const xml = (body: string) => `<?xml version="1.0" encoding="UTF-8"?><Response>${body}</Response>`;

/** Words the speech-to-text should expect on this call. */
const HINTS = ["Medicare", "Medicaid", "Medicare Savings", "full Medicaid", "start at person", "step", "appendix", "LaSHIP", "parish", "award letter", "pension", "done", "skip", "repeat", "go back", "español", "listo"];

export function connectTwiml(opts: { publicUrl: string; token: string; greeting: string }): string {
  const wss = opts.publicUrl.replace(/^http/, "ws");
  const attrs: Record<string, string> = {
    url: `${wss}/phone/relay?t=${opts.token}`,
    welcomeGreeting: opts.greeting,
    language: "en-US",
    dtmfDetection: "true",
    interruptible: "any",
    hints: HINTS.join(","),
  };
  if (phoneConfig.ttsProvider) attrs.ttsProvider = phoneConfig.ttsProvider;
  if (phoneConfig.voice) attrs.voice = phoneConfig.voice;
  const a = Object.entries(attrs).map(([k, v]) => `${k}="${esc(v)}"`).join(" ");
  return xml(`<Connect action="${esc(opts.publicUrl)}/phone/after"><ConversationRelay ${a}/></Connect>`);
}

export function dialTwiml(number: string): string {
  return xml(`<Dial>${esc(number)}</Dial>`);
}

export function sayAndHangupTwiml(text: string): string {
  return xml(`<Say>${esc(text)}</Say><Hangup/>`);
}

export function hangupTwiml(): string {
  return xml("<Hangup/>");
}

// ---------- Basic mode: <Gather> + <Say>, for accounts that can't use ConversationRelay (e.g. Twilio trials) ----------

/** Seconds <Gather> waits for the caller to start talking before posting an empty result. */
export const GATHER_TIMEOUT_S = 30;

const SAY_LANG = { en: "en-US", es: "es-US" } as const;

/**
 * Say `texts` and listen for the reply. The Say is nested in the Gather so the caller can talk over it.
 * finishOnKey="" makes # an ordinary key (# = done), and numDigits=1 sends each key press at once.
 */
export function gatherTwiml(opts: { action: string; texts: string[]; lang: "en" | "es"; voice?: string }): string {
  const lang = SAY_LANG[opts.lang];
  const voice = opts.voice ? ` voice="${esc(opts.voice)}"` : "";
  const says = opts.texts.map((t) => `<Say language="${lang}"${voice}>${esc(t)}</Say>`).join("");
  const attrs = [
    `input="speech dtmf"`,
    `action="${esc(opts.action)}"`,
    `method="POST"`,
    `language="${lang}"`,
    `speechTimeout="auto"`,
    `timeout="${GATHER_TIMEOUT_S}"`,
    `numDigits="1"`,
    `finishOnKey=""`,
    `actionOnEmptyResult="true"`,
    `hints="${esc(HINTS.join(","))}"`,
  ].join(" ");
  return xml(`<Gather ${attrs}>${says}</Gather>`);
}

/** Last words, then hang up or transfer. */
export function finalTwiml(opts: { texts: string[]; lang: "en" | "es"; voice?: string; transfer?: string }): string {
  const lang = SAY_LANG[opts.lang];
  const voice = opts.voice ? ` voice="${esc(opts.voice)}"` : "";
  const says = opts.texts.map((t) => `<Say language="${lang}"${voice}>${esc(t)}</Say>`).join("");
  return xml(says + (opts.transfer ? `<Dial>${esc(opts.transfer)}</Dial>` : "<Hangup/>"));
}
