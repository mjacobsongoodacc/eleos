# Next up: dial in, AI fills the form, PDF emailed to the caller

Owner: **Leigh** (handed off by Max, 2026-12-14). Status: not started.

## The goal (Max, 2026-12-14)

> I want to be able to dial in and talk to the AI then have the transcripts from that call go into the form, then the form pdf is emailed to the person who called.

So: someone calls the Eleos number, an AI asks them the questions on printed pages 1-2 of the Louisiana Medicaid application (Form 1-A), they hang up, and within a minute they get an email with the filled, still-editable PDF.

## What already exists

| Piece | Where | Notes |
| --- | --- | --- |
| Phone number +1 (504) 946-0139 | Vapi dashboard, assistant "Eleos" | Today it **coaches** a caller through their paper form; it doesn't ask and record answers. Runs through Max's Mac (`npm run dev` + cloudflared tunnel). See [status.md](status.md). |
| Transcript → answers → filled PDF | `api/src/fill/` (`extract.ts`, `pdf.ts`), `api/FILL.md` | Works today: 37/37 fields on the sample call. `npm run fill -- --vapi latest` already pulls the latest Vapi call's transcript and fills the PDF from the command line. |
| Spoken question for every field | `api/src/fill/fields.ts`, the `ask:` line on each field | Copy these, in order, into the new assistant's prompt. |
| Rep screen | http://localhost:3000/assist | Not used in this flow (no rep), but handy for checking what the engine pulls from a transcript. |

## What's missing

1. A phone AI that **asks** the questions (an "intake" assistant).
2. A way to get the transcript to our server when the call ends (Vapi end-of-call webhook).
3. Collecting the caller's **email address** on the call (spelled back letter by letter).
4. Sending the email with the PDF (an email service; suggestion: **Resend**: free tier, one API key, PDF attachments).
5. Consent and privacy handling (below).

## Steps

1. **Create an "intake" assistant in the Vapi dashboard.** It runs on Vapi's own model, not our server. Prompt = the `ask:` lines from `api/src/fill/fields.ts` in order, plus these rules:
   - Say up front that it's an automated assistant and that the form will be emailed to them; get a yes.
   - Spell back the name and the email address letter by letter.
   - Never ask for a Social Security number or immigration document numbers; tell the caller to write those on paper.
   - Read the answers back before ending, since no rep checks them in this flow.
   - End with "I'll email your form to ___."
2. **Point a number at it.** Either switch +1 (504) 946-0139 to the intake assistant for the demo, or get a second free Vapi number so the coaching line keeps working. Write down which one you did in [status.md](status.md).
3. **Turn on the call-ended webhook.** In the intake assistant, set Server URL to `<tunnel URL>/api/fill/call-ended` and tick `end-of-call-report` under server messages. Docs: https://docs.vapi.ai/server-url/end-of-call-report
4. **Build `POST /api/fill/call-ended`** in `api/src/fill/routes.ts`:
   - Check the request is really from Vapi (shared secret, like `VAPI_LLM_SECRET` on the existing `/vapi` route).
   - Take the transcript from the end-of-call report, run the existing extract → PDF code.
   - Pull the caller's email out of the transcript (add it as a field, or a separate extraction step).
   - Email the PDF via Resend (`RESEND_API_KEY` in `api/.env`, never committed; add it to `api/.env.example` empty). Short, friendly email: here's your application, check every answer, sign it, mail or fax it in (P.O. Box 91278, Baton Rouge, LA 70821-9893; fax 1-877-523-2987).
   - Don't log the transcript, answers or email address. Don't keep the PDF after sending.
   - Add tests with a mocked Vapi payload and mocked Resend, like the AssemblyAI tests in `api/test/fill.test.ts`.
   - The Claude thread that built agent assist offered to build this step in about an hour; it needs a Resend key from Max.
5. **Test on yourself.** Call, answer as yourself, hang up; the PDF should arrive in about 30 seconds. Then run the fake sample persona so the demo doesn't use anyone's real info.

## Privacy caveats (read before demoing to anyone outside the team)

- Emailing a filled Medicaid application breaks our "store nothing" line: it puts address, date of birth and health answers in an unencrypted email. Fine for a demo on our own info. For real use, email a link that expires instead of the attachment, and say so in the pitch.
- Vapi's own model hears the whole call, and Vapi keeps call recordings/transcripts by default. Before real applicants: turn off Vapi recording/storage where possible, and get BAAs with Vapi, the model provider and the email service. See [privacy-and-compliance.md](privacy-and-compliance.md).
- No human reviews answers in this flow, so the email must tell the person to check every answer before signing. The PDF stays editable so they can fix mistakes.

## When you finish

Update [status.md](status.md) (what's live, which number, env vars), [product.md](product.md) and [timeline.md](timeline.md), and mark this file done or delete it.
