# Eleos phone line

Call a number, and Eleos walks you through BHSF Form 1-MB one question at a time by voice, the same way the web app does. The caller keeps the paper form in front of them and writes every answer themselves. Eleos never asks for an SSN or Medicare number, and it can transfer the call to LaSHIP.

## How it works

```
caller ─► Twilio number ─► POST /phone/incoming   TwiML: <Connect><ConversationRelay url="wss://…/phone/relay?t=…">
             │
             ├─ Twilio speech-to-text ─► WS /phone/relay ─► PhoneSession (src/phone/session.ts)
             │                                                ├─ intent.ts: yes / no / done / skip / repeat / back / help / goodbye (code, not the model)
             │                                                ├─ engine.ts: which question is next (same engine as the web app)
             │                                                └─ handleChat(mode: "phone"): only for real questions
             ├─ Twilio text-to-speech ◄─ text
             └─ end ─► POST /phone/after ─► hang up, or <Dial> LaSHIP
```

- **Code walks the form, the model only explains.** Commands like "done", "yes", "go back" and the keypad (1 yes, 2 no, # done, * repeat, 0 help) are matched in code. Only a real question ("what counts as income?") reaches the model, through the same `handleChat` as the web app, with the same privacy filter and guardrails.
- **Nothing is stored.** The call's progress lives in memory and disappears at hang-up. Logs have only call length and turn counts, with no words and no caller numbers.
- **Spoken SSNs never reach the model.** If the filter catches one, Eleos tells the caller to stop and write it on paper, and nothing gets sent.
- **Section 7 (medical bills):** the caller's yes/no stays on the call. The model never sees it, as on the web.
- **Spanish:** press 2 during the greeting or say "español." Field labels are read in English (that's what's printed on the paper), and the model explains each one in Spanish. Have a native speaker check `src/phone/phrases.ts` before launch.
- **Two forms.** After "do you have the paper application?", the caller picks the form: "Medicare Savings" (press 1) for BHSF Form 1-MB, or "full Medicaid" (press 2) for BHSF Form 1-A. "Go back" on the first question returns to the choice.
- **Long form, no saved progress.** The full Medicaid form can take 45+ minutes for a family. Callers who call back say "start at person 2", "skip to step 4" or "go to appendix D"; the session opens the gates on the way and counts earlier questions as done. Nothing is stored between calls.
- **Transfers** only go to the first contact of the form being filled out: LaSHIP (1-800-259-5300) for 1-MB, Louisiana Medicaid (1-888-342-6207) for 1-A. `/phone/after` refuses any other number.

## Two ways to connect the number

| Webhook | Needs | Sounds like |
| --- | --- | --- |
| `/phone/incoming` (ConversationRelay) | Upgraded Twilio account with the AI/ML addendum accepted | Natural voice, quick turns, the caller can interrupt |
| `/phone/basic` (Gather + Say) | A Twilio account with a number (2026 trials can't buy one, so in practice an upgraded account) | Same Eleos and same model, but Twilio's built-in speech recognition and voice: a pause of 1 to 3 seconds per turn, and a more robotic voice |
| `/vapi` (Vapi custom LLM) | A free Vapi account and its 1 free US number, no Twilio | Vapi's speech recognition and voice. Voice only (no keypad) and English only |

Both run the same `PhoneSession`, so everything Eleos says and does is identical. The difference is only how audio gets in and out. Twilio trials can't open Voice → Settings → Privacy & Security, so they can't accept the addendum ConversationRelay needs (error 95250). Use `/phone/basic` until you upgrade, then switch the webhook.

## Free route: Vapi

Vapi gives each account one free US phone number (inbound only). Eleos plugs in as the assistant's "custom LLM": Vapi turns speech into text, posts the conversation to `/vapi/chat/completions` in OpenAI format, and reads our reply aloud. The same `PhoneSession` decides every word. It runs voice-only, because there's no keypad on this setup.

1. Sign up at vapi.ai and copy your **Private** API key (dashboard → API Keys).
2. In `api/.env`, set `VAPI_API_KEY`, `VAPI_LLM_SECRET` (make one with `openssl rand -hex 24`), and `PHONE_PUBLIC_URL` (your ngrok https URL).
3. Run `npm run dev` and `ngrok http 8787`, then `npm run vapi:setup`. It creates the "Eleos" assistant, registers the secret, buys the free number (area code `VAPI_AREA_CODE`, default 504), and prints the number. Put the printed `VAPI_ASSISTANT_ID` in `.env`.
4. Call the number. If ngrok's URL changes, rerun `npm run vapi:setup` to update the assistant.
5. After pulling the full Medicaid update, rerun `npm run vapi:setup` once: it updates the greeting (which now names both forms) and adds Louisiana Medicaid as a transfer destination.

Calls on the free number still cost Vapi usage (their hosting fee plus speech-to-text and voice, roughly $0.10 or more per minute; see vapi.ai/pricing). Vapi also hears the call. Recording is turned off, but Vapi keeps transcripts in its call logs by default.

Not verified against a live Vapi call yet: whether Vapi appends `/chat/completions` (we serve both paths), the `transferCall` format a custom LLM sends (we send an OpenAI `tool_calls` delta), and the exact request fields (we read `call.id`, and if it's missing we rebuild the call from the message history).

## Try it without a phone

```bash
npm run phone:sim             # you type what a caller would say; 1 2 # * 0 act as keypad presses
npm run phone:sim -- --auto   # a scripted caller (Dorothy) goes through the whole form
```

It uses the real model if `MODEL_API_KEY` is set in `.env`, and mock mode if it isn't.

## Set up the real number (about 30 minutes)

0. **On a trial?** Skip step 2 and use `https://<PHONE_PUBLIC_URL>/phone/basic` as the webhook in step 5.
1. **Twilio account.** Sign up at twilio.com. On a trial account, only phone numbers you've verified can call in, and Twilio plays a trial notice first ([changelog](https://www.twilio.com/en-us/changelog/inbound-calls-to-trial-accounts-must-use-verified-callerid)). Verify your own cell for testing. Upgrade (add a card) before anyone else calls.
2. **Turn on ConversationRelay.** In the Console, accept the *Predictive and Generative AI/ML Features Addendum* ([onboarding steps](https://www.twilio.com/docs/voice/conversationrelay/onboarding)).
3. **Buy a number.** Phone Numbers → Buy a number. A Louisiana local number (504, 225, 985…) is $1.15/mo.
4. **Run the server somewhere public with WebSockets.** Vercel won't work: its functions can't hold a WebSocket.
   - **Quick test from your Mac:** `npm run dev`, then in a second terminal `ngrok http 8787`. Put the `https://….ngrok-free.app` URL in `.env` as `PHONE_PUBLIC_URL`, add `TWILIO_AUTH_TOKEN`, and restart `npm run dev`.
   - **Always on (Railway, about $5/mo):** New Project → Deploy from GitHub → this repo. Set Root Directory to `api`, Start Command to `npm start`, and click Generate Domain. Variables: `MODEL_PROVIDER=groq`, `MODEL_API_KEY`, `TWILIO_AUTH_TOKEN`, `PHONE_PUBLIC_URL=https://<your railway domain>`, `NODE_ENV=production`, and `CORS_ORIGINS` (if the web app should use this server too).
5. **Point the number at the server.** Phone Numbers → your number → Voice Configuration → "A call comes in": Webhook, `https://<PHONE_PUBLIC_URL>/phone/incoming`, HTTP POST. Save.
6. **Call it.** The server log should show `[phone] call started`.

Before the number is public, set a spending cap on Groq and keep `PHONE_MAX_CALLS` low.

## Cost

| | |
| --- | --- |
| Phone number | $1.15/mo (local) |
| Twilio voice, inbound local | $0.0085/min |
| ConversationRelay (speech-to-text + voice) | $0.07/min |
| Groq model | only on real questions; usually well under a cent a call |

So a 20-minute call costs about **$1.60** in all. Prices are from Twilio's pricing pages as of Oct 2026.

## Who hears what

Twilio carries the audio. Its speech-to-text (Deepgram by default) and voice (ElevenLabs by default) process it, and Groq gets the text of questions after the SSN/Medicare filter. Twilio keeps call metadata, including the caller's number, under its own retention policy. Don't turn on Twilio call recording or Conversation Intelligence (`intelligenceService`) for this number. Both are off by default. Before a pilot with real applicants, read Twilio's data retention terms and decide whether a BAA is needed. A BAA requires a Twilio Enterprise/Security edition.

## Settings (`.env`)

| Variable | Default | |
| --- | --- | --- |
| `TWILIO_AUTH_TOKEN` | none | Required. Checks every webhook's signature and signs the WebSocket token. Without it the phone line is off. |
| `PHONE_PUBLIC_URL` | from request headers | The https URL Twilio calls. Set it behind ngrok or Railway so signatures match. |
| `PHONE_MAX_CALLS` | 5 | Calls at once. The next caller hears "lines are busy." |
| `PHONE_MAX_MINUTES` | 45 | Per call. |
| `PHONE_IDLE_SECONDS` | 90 | Silence before "Are you still there?" After 3 in a row, it hangs up. |
| `PHONE_TTS_PROVIDER`, `PHONE_VOICE` | Twilio default | Optional voice override. |
| `PHONE_BASIC_VOICE`, `PHONE_BASIC_VOICE_ES` | account default | `/phone/basic` voices, e.g. `Polly.Joanna-Neural` (Polly voices may need the addendum, so leave blank on a trial). |
| `PHONE_ALLOW_UNSIGNED` | false | Local testing only. |

## Not built yet

- **Picking up a dropped call.** Progress lives only in memory, so a dropped call starts over. A "skip to section 5" command would cover most of that without storing anything.
- **Texting the caller the form's PDF link.** This needs A2P 10DLC registration for the number.
- **Live test.** Tested end to end in code with a simulated Twilio WebSocket and Gather webhooks (55 tests), but not yet on a real phone call. Speech-to-text accuracy on older callers and on Spanish is the unknown.
