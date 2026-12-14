# Next up: dial in, AI fills the form, PDF emailed to the caller

Owner: **Leigh** (handed off by Max, 2026-12-14). Status: not started. This file should have everything needed to build it without asking. If something's missing, add it here once you find out.

## The goal (Max, 2026-12-14)

> I want to be able to dial in and talk to the AI then have the transcripts from that call go into the form, then the form pdf is emailed to the person who called.

Someone calls an Eleos number. An AI **asks** them the questions on printed pages 1-2 of the Louisiana Medicaid application (BHSF Form 1-A), including their email address, and reads the answers back. They hang up. Within about a minute they get an email with the filled, still-editable PDF.

Done means: Leigh (or Max) calls the number, answers as themselves, hangs up, and the filled PDF is in their inbox. There are tests, and the context files are updated.

## What already exists (don't rebuild it)

| Piece | Where | What it does |
| --- | --- | --- |
| Phone number +1 (504) 946-0139 | Vapi dashboard, assistant "Eleos" | Today it **coaches** callers through their own paper form; it doesn't ask for or keep answers. Served by the API on Max's Mac through a public tunnel. Leave this assistant alone. |
| Transcript → answers | `api/src/fill/extract.ts`: `extract(transcript)` returns an `Extraction` | `fields[]`, each with `id`, `value`, `confidence`, `evidence`, `status`. 37/37 fields right on the sample call. |
| Answers → filled PDF | `api/src/fill/pdf.ts`: `fillPdf(values)` returns `{ bytes, report }` | Fills the real Form 1-A fields; stays editable. Use `valuesForPdf(values)` from `extract.ts` first, as the CLI does. |
| Vapi transcript → "Rep:/Caller:" text | `api/src/fill/vapi.ts`: `transcriptOf(call)` | Takes anything shaped like `{ artifact: { messages, transcript } }`, which the end-of-call report is. Reuse it. |
| Spoken question for every field | `api/src/fill/fields.ts`: the `ask:` on each field (37 of them), in form order | Copy these into the new assistant's prompt. The email field is `id: "email"` (it only applies when `email_opt_in` is yes). |
| Bearer-secret check | `api/src/phone/vapi.ts` (`safeEqual`, `VAPI_LLM_SECRET`) | Copy the pattern for the new webhook. |
| Routes file | `api/src/fill/routes.ts`, mounted at `/api/fill` in `api/src/app.ts` | Add the new route here. |
| Tests | `api/test/fill.test.ts` | Shows how to mock the model and outside APIs. |
| CLI version of the whole pipeline | `cd api && npm run fill -- --vapi latest` | Pulls the latest Vapi call, fills the PDF into `api/out/`. Use it to test step 1 before the webhook exists. |

## Steps

### 1. Make the "Eleos Intake" assistant (Vapi dashboard, no code)

Create a **new** assistant. Don't edit "Eleos": it runs the coaching line.

- **Model:** one of Vapi's built-in models (e.g. a GPT-4o-class model). This assistant doesn't use our server for the conversation.
- **First message:** "Hi, this is Eleos, an automated assistant. I'll ask you the questions on the first two pages of the Louisiana Medicaid application, then email you the filled-in form to check and sign. Is that OK?"
- **System prompt:** the 37 `ask:` lines from `api/src/fill/fields.ts`, in order, plus these rules:
  - Ask one question at a time. Skip questions that don't apply. For example, no mailing-address questions if mail goes to the home address.
  - Spell back the caller's name and email address letter by letter and get a yes.
  - Never ask for a Social Security number or immigration document numbers. If the caller starts saying one, stop them and tell them to write it on the paper form.
  - Don't say whether they qualify.
  - Before ending, read back the main answers and fix anything they correct. End with "I'll email your form to ___. Please check every answer before you sign."
- **Server URL:** `<tunnel URL>/api/fill/call-ended`. **Credential:** create one under Integrations → Server Configuration → Add Custom Credential → Bearer Token. Token = the same value as `VAPI_FILL_SECRET` in `api/.env`, header `Authorization`, Bearer prefix on. Pick that credential on the assistant.
- **Server messages:** make sure `end-of-call-report` is ticked. If you set the list yourself, it replaces Vapi's default, so include it.
- Recording off, as on the existing assistant.

### 2. Give it a phone number

Get a **second free Vapi number** (Phone Numbers → Create, area code 504) and assign it to Eleos Intake, so the coaching line keeps working. If Vapi won't give a second free number, switch +1 (504) 946-0139 to Intake for the demo and switch it back after. Write down which you did in `context/status.md`.

### 3. Build `POST /api/fill/call-ended` (code)

In `api/src/fill/routes.ts`. Contract:

- **Auth:** require `Authorization: Bearer ${VAPI_FILL_SECRET}` with a constant-time compare. Return `401` if it's wrong and `503` if the env var isn't set.
- **Input (Vapi end-of-call report).** Only the fields we use are listed:

  ```json
  {
    "message": {
      "type": "end-of-call-report",
      "endedReason": "customer-ended-call",
      "call": { "id": "..." },
      "customer": { "number": "+1504..." },
      "artifact": {
        "transcript": "AI: ...\nUser: ...",
        "messages": [{ "role": "bot", "message": "..." }, { "role": "user", "message": "..." }]
      }
    }
  }
  ```

  Vapi sends other message types to the same URL. If `message.type !== "end-of-call-report"`, return `200 {}` and do nothing.
- **Then:**
  1. Run `transcriptOf(message)` from `vapi.ts` to get the transcript.
  2. Run `extract(transcript)`.
  3. Turn the fields into `values` (`id` → `value`), then call `fillPdf(valuesForPdf(values))`.
  4. Get the email from the field with `id === "email"`. If it's missing or doesn't look like an email, return `200 { sent: false, reason: "no email" }` and send nothing.
  5. Send the email (step 4) with the PDF attached as `BHSF-1A-pages-1-2.pdf`.
  6. Return `200 { sent: true }`.
- **Respond fast.** Vapi may time out on slow webhooks, and extraction plus email takes about 10 seconds. Return `200` right away and do steps 1-5 in the background (a promise you don't await, with a `.catch` that logs only the error name).
- **Log** only the call id and success or failure. Don't log the transcript, answers or email address.

### 4. Email sending

Suggested: **Resend** (free tier, one API key, attachments). Call `POST https://api.resend.com/emails` with `Authorization: Bearer ${RESEND_API_KEY}` and a body of `{ from, to, subject, text, attachments: [{ filename, content: <base64> }] }`. Use `fetch`, as `assemblyai.ts` does, so there's no new dependency. Put it in a small `api/src/fill/email.ts` so tests can mock it.

- **From:** until a domain is verified, Resend only allows `onboarding@resend.dev`, and only to the account owner's own email. That's fine for testing on yourself. For other people, verify a domain in Resend, e.g. `eleos.solutions`. That needs DNS access for the domain.
- **Email text:** short and friendly. "Here's your Louisiana Medicaid application, pages 1 and 2, filled in from your call. Please check every answer (you can edit the PDF), write your Social Security number on paper, sign it, and send it to: P.O. Box 91278, Baton Rouge, LA 70821-9893, or fax 1-877-523-2987."

### 5. Tests

Add to `api/test/fill.test.ts`, mocking the model and email the way the AssemblyAI tests do:

- wrong or missing secret → 401
- a message type other than end-of-call-report → 200 and no email
- a sample report built from `samples/call-marcus-williams.txt` → email called once, with a PDF attachment, sent to the caller's address
- no email in the call → no send

Run `cd api && npm test` and `npm run typecheck`.

### 6. Test on yourself

Run everything locally (below), call the Intake number, answer as yourself, and hang up. The PDF should arrive in about 30 seconds.

## Running it locally

```bash
cd api && npm install && cp .env.example .env    # fill in the env vars below
npm run dev                                       # API on http://localhost:8787/api
cloudflared tunnel --url http://localhost:8787    # second terminal; prints https://....trycloudflare.com (ngrok http 8787 also works)
```

The Intake assistant's Server URL is `<that https URL>/api/fill/call-ended`. A quick tunnel gets a new URL every time it restarts, so update the Server URL in Vapi when that happens.

If you're running on Max's Mac, the API on port 8787 also serves the coaching phone line. Restart it on the latest `main`, then rerun `npm run vapi:setup` if the tunnel URL changed.

Optional web app (the rep screen at /assist, handy for seeing what the engine pulls from a transcript): `cd web && npm install && npm run dev`, then open http://localhost:3000/assist.

## Env vars (`api/.env`; names only, never commit values)

| Name | Needed for | Status |
| --- | --- | --- |
| `MODEL_PROVIDER`, `MODEL_API_KEY` | extraction (Groq) | exists; Max has the key |
| `VAPI_API_KEY` | `npm run fill -- --vapi latest` and `vapi:setup` | exists; Max has it |
| `VAPI_FILL_SECRET` | **new**: bearer secret for `/api/fill/call-ended` (make one with `openssl rand -hex 24`) | add it, plus an empty line in `.env.example` |
| `RESEND_API_KEY` | **new**: sending the email | add it, plus an empty line in `.env.example` |
| `EMAIL_FROM` | **new**: sender address (`onboarding@resend.dev` until a domain is verified) | add it, plus a line in `.env.example` |
| `ASSEMBLYAI_API_KEY` | not needed for this flow (Vapi transcribes the call) | optional |

## What Leigh needs from Max

- [ ] **Vapi dashboard access**: invite Leigh to the Vapi org, or Max does steps 1-2 himself. Also the `VAPI_API_KEY` (private key).
- [ ] **Groq key** (`MODEL_API_KEY`), unless she runs everything on Max's Mac, where `api/.env` already has it.
- [ ] **A Resend account and API key**: Max creates it, or Leigh makes her own. With no verified domain, test emails only go to the account owner's address.
- [ ] **DNS access for eleos.solutions** (or whoever controls it) to verify a sending domain, needed before emailing anyone else.
- [ ] **Where it runs**: Max's Mac (already has `.env` and the tunnel) or Leigh's own machine with her own `.env`. Leigh is a repo collaborator, so she can push branches and open PRs.
- Not needed: the AssemblyAI key or the Twilio account.

## Privacy: decision in progress

Up to now Eleos has stored nothing. This feature changes that: Vapi keeps the call transcript, the model reads it, and a filled Medicaid application (address, date of birth, health answers) goes out by plain email. On 2026-12-14 Max said the team may drop the "store nothing" line, so build the feature as specified. The decision is tracked in [privacy-and-compliance.md](privacy-and-compliance.md). What matters now:

- For the demo, use your own info or the fake sample persona.
- Before real applicants: BAAs with Vapi, the model host and the email provider; a consent line at the start of the call (step 1 has one); turn off Vapi transcript retention where possible; and consider emailing a link that expires instead of an attachment.
- No human checks the answers in this flow. The AI reads them back, and the email tells the person to check every answer.

## When you finish

Update `context/status.md` (what's live, which number, new env vars), `context/product.md`, `context/timeline.md` and `api/FILL.md`. Then mark this file done or replace it with the next feature.

Sources for the Vapi details: [end-of-call report](https://docs.vapi.ai/server-url/end-of-call-report), [server authentication](https://docs.vapi.ai/server-url/server-authentication), [setting server URLs](https://docs.vapi.ai/server-url/setting-server-urls). Checked 2026-12-14.
