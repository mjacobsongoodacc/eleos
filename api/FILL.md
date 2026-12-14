# Agent assist: call transcript -> Medicaid application, pages 1-2

A call-center rep talks with someone applying for Louisiana Medicaid. Eleos reads the call, proposes an answer for every field on the first two printed pages of BHSF Form 1-A (rev. 3/1/2026), and says how sure it is. The rep confirms or fixes each answer, asks anything still missing, and downloads the real form, filled in and still editable. A person submits it.

## Try it

```bash
cd api
npm run fill                                   # the fake sample call (samples/call-marcus-williams.txt)
npm run fill -- samples/call-partial.txt       # a call that hangs up early: shows "still to ask"
npm run fill -- path/to/your-transcript.txt    # any transcript
npm run fill -- --vapi latest                  # the most recent call on the Vapi line
```

Each run prints every field with its status and writes `api/out/<name>.pdf` (open at page 3) and `api/out/<name>.json`. `api/out/` is gitignored because it holds personal information.

**Rep screen:** with the API running (`npm run dev`), open `http://localhost:8787/api/fill/assist`. Paste a transcript, load the sample, record a call with the microphone (Whisper transcribes it), or upload audio. Then edit any answer, tick each one as confirmed with the caller, and download the PDF.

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
src/fill/routes.ts       /api/fill/{assist,sample,extract,review,pdf}
src/fill/assist-page.ts  the rep's screen
src/fill/vapi.ts         pulls a call transcript from Vapi
scripts/fill.ts          npm run fill
samples/                 fake calls for testing
```
