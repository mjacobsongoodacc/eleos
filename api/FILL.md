# Agent assist: call transcript -> Medicaid application, pages 1-2

A call-center rep talks with someone applying for Louisiana Medicaid. Eleos reads the call, proposes an answer for every field on the first two printed pages of BHSF Form 1-A (rev. 3/1/2026), and says how sure it is. The rep confirms or fixes each answer, asks anything still missing, and downloads the real form, filled in and still editable. A person submits it.


## The short version

**Open it:** run the API (`cd api && npm run dev`) and the web app (`cd web && npm run dev`), then go to **http://localhost:3000/assist**. There's no link from the home page yet.

1. **Get the call in (left side).** Press **Record call** and talk, then press it again to stop. You can also **Upload audio**, load the **Sample call**, or paste a transcript. The big text box *is* the transcript, so you can read and fix it before going on.
2. **Read the call.** Press **Read the call and fill the form**. In about 6 seconds the AI pulls out every answer it heard.
3. **Check the answers (right side).** Every question on the form's first two pages shows the answer, how sure the AI is, and the exact words it came from. Green means heard, yellow means check it, and red means never said, with the line to ask. The rep presses **Confirm** on each answer or changes it.
4. **See the form.** **Fill the PDF** shows the real Louisiana form filled in right on the page, still editable, and **Download** saves it.

**Transcripts** come from Whisper. If `ASSEMBLYAI_API_KEY` is in `api/.env`, they come from AssemblyAI instead, with Rep/Caller labels and translation into English. The transcript only lives in that text box: nothing is saved, and SSNs are removed.

**What's where:** the engine is in `api/src/fill/` (transcript to answers, checks, PDF), the page is `web/src/app/assist` (`web/src/components/AgentAssist.tsx`), and the command-line version is `npm run fill` in `api/`.

## Try it

```bash
cd api
npm run fill                                   # the fake sample call (samples/call-marcus-williams.txt)
npm run fill -- samples/call-partial.txt       # a call that hangs up early: shows "still to ask"
npm run fill -- path/to/your-transcript.txt    # any transcript
npm run fill -- --vapi latest                  # the most recent call on the Vapi line
npm run fill -- --audio call.m4a               # a recording of a call
```

Each run prints every field with its status and writes `api/out/<name>.pdf` (open at page 3) and `api/out/<name>.json`. `api/out/` is gitignored because it holds personal information.

**Rep screen (web app):** run the API (`cd api && npm run dev`) and the web app (`cd web && npm run dev`), then open `http://localhost:3000/assist`. The page calls `NEXT_PUBLIC_FILL_API_URL` (or `NEXT_PUBLIC_API_URL`), default `http://localhost:8787/api`. Record or upload a call, or load the sample; read it; tap Confirm on each answer (or fix it); Fill the PDF shows the filled form right there, still editable, with a Download button.

**Plain fallback screen:** with the API running (`npm run dev`), open `http://localhost:8787/api/fill/assist`. Paste a transcript, load the sample, record a call with the microphone (Whisper transcribes it), or upload audio. Then edit any answer, tick each one as confirmed with the caller, and download the PDF.

## Recorded calls: AssemblyAI or Whisper

With `ASSEMBLYAI_API_KEY` in `api/.env` (read on each request, so no restart needed), recordings (from the rep screen or `--audio`) go to AssemblyAI with:

- **speaker labels**, so each line says Rep or Caller (the rep is whoever asks more questions);
- **Medical Mode** (`domain: "medical-v1"`) for medication and medical terms;
- **language detection and translation to English**: a caller can answer in Spanish, and each line keeps their own words next to the English, so names stay spelled right;
- SSNs redacted on AssemblyAI's side too; the transcript is deleted from AssemblyAI as soon as we've read it.

Without the key, recordings go to Whisper (English, no speaker labels). **Before any real applicant's audio goes to AssemblyAI, sign their BAA.**

## How it decides

1. The privacy filter removes Social Security numbers from the transcript before the model sees it.
2. The model (same open model as the rest of Eleos, via `src/model/client.ts`) returns, per field: value, confidence, and a short quote from the call.
3. Code checks everything: unknown fields and paper-only fields are dropped; dates, states, ZIPs and phones are normalized; yes/no and checkbox answers must match the form's boxes; a quote that isn't in the transcript caps confidence at 50%.
4. Code decides which questions apply (e.g. no foster-care follow-ups when the answer was No; no health questions when the caller doesn't need coverage) and which are still missing, with a line the rep can say to ask.

Statuses: **Heard** (confident), **Check** (under 85% or couldn't verify, confirm with the caller), **Ask** (required and not heard), **Optional**, **Skip** (doesn't apply), **On paper** (SSN, alien and document numbers: never taken on a call).

## Privacy

Nothing is stored or logged: the transcript and answers live in the rep's page or in the local `out/` files. SSNs and immigration document numbers are never extracted and never written to the PDF. Vapi transcripts can be pulled only from the command line, not over HTTP, because the server sits behind a public tunnel for the phone line.

## Files

```
src/fill/fields.ts       the fields on printed pages 1-2, their PDF field names, and when each applies
src/fill/extract.ts      prompt, normalizing, grounding check, statuses
src/fill/pdf.ts          fills the real AcroForm fields (stays editable)
src/fill/routes.ts       /api/fill/{assist,sample,transcribe,extract,review,pdf}
src/fill/assist-page.ts  the rep's screen
src/fill/vapi.ts         pulls a call transcript from Vapi
src/fill/assemblyai.ts   recorded call -> labeled, translated transcript
scripts/fill.ts          npm run fill
samples/                 fake calls for testing
```
