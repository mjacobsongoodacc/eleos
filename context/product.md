# Product

Last updated: 2026-12-14

Eleos helps people fill out Louisiana's health-coverage paper applications. Three surfaces share one backend and one set of form specs.

## The forms

| Form | What | Spec | PDF |
| --- | --- | --- | --- |
| BHSF Form 1-MB (Rev. 3/22) | Medicare Savings Program application. The original hackathon form. 60 fields. | `api/src/spec/form-1mb.ts` | `api/assets/MedicareSavingsProgram.pdf` |
| BHSF Form 1-A (Revised 3/1/2026) | Full Louisiana Medicaid "Application for Health Coverage." 28 PDF pages: cover, Steps 1-6 on printed pages 1-12, Appendices A-E, voter forms. Up to 4 household members. | `api/src/spec/form-1a.ts` | `api/assets/BHSF-Form-1-A-rev-2026-03-01.pdf` |

Form 1-A notes: trust the 3/1/2026 PDF, not older 9/9/2022 copies that show up in search. Persons 2-4 are numbered 2 higher than Person 1. Mail to P.O. Box 91278, Baton Rouge, LA 70821-9893; fax 1-877-523-2987. Appendix E lists 5 health plans. ldh.la.gov blocks cloud servers, so download LDH files from a normal browser. Registry: `api/src/spec/index.ts` (default form stays 1-MB).

Form 1-A design choices: household gates per person; non-applicants skip health and citizenship questions; appendices only when triggered; SSN and document numbers are paper-only; Appendix D trigger is client-only; 1-A explanations are English-only for now.

## 1. Web guide (`web/`)

Next.js 16 (read `web/AGENTS.md`: this Next.js has breaking changes). A clickable copy of the real form with plain-language explanations, glossary highlights, a help chat, picture aids showing where each answer comes from, read-aloud, and 5 built-in languages (en, es, vi, fr, ht) plus model-translated others. The user writes every answer on their own paper form. Form picker: `prefs.laForm`, `/form?form=medicaid`. Multi-state: Louisiana has the full walkthrough; 13 states + DC open their own official application; other states open the federal CMS model application; all states get Medicaid office contacts.

## 2. Phone line (`api/src/phone/`, `api/PHONE.md`)

Call **+1 (504) 946-0139**. The caller keeps the paper form; Eleos reads each question, the caller writes and says "done." Commands (done/yes/no/skip/repeat/back/help, keypad 1/2/#/*/0) are matched in code; only real questions go to the model. Picks Form 1-MB (press 1) or 1-A (press 2). Callers can jump ("start at person 2", "skip to step 4"). Spoken SSNs never reach the model; nothing stored or logged. Transfers only to LaSHIP 1-800-259-5300 (1-MB) or Louisiana Medicaid (1-A). English + Spanish on Twilio; Vapi route is English only.

Hosting: needs a long-running server with WebSockets, not Vercel. Today it runs on Max's Mac via `npm run dev` + cloudflared, Vapi assistant "Eleos" pointing at the tunnel. Twilio ConversationRelay (`/phone/incoming`) and basic mode (`/phone/basic`) are ready for when there's a paid Twilio account (~$20 upgrade; ~$0.08/min + $1.15/mo number). Simulator: `npm run phone:sim`.

## 3. Agent assist (`api/src/fill/`, `web/src/app/assist`, `api/FILL.md`)

Built 2026-12-14 from Harshith's homework. A call-center rep talks with an applicant; Eleos reads the call and proposes an answer for every field on **printed pages 1-2 of Form 1-A** (54 fields), with confidence and the exact quote it came from. The rep confirms or fixes each answer, asks whatever's missing (Eleos gives the line to say), and downloads the real PDF filled in and still editable. A person submits.

- Input: pasted transcript, mic recording, uploaded audio, or a Vapi call (`npm run fill -- --vapi latest`, CLI only).
- Speech-to-text: Whisper by default; AssemblyAI (speaker labels, Medical Mode, translation to English with the caller's own words kept, SSN redaction, transcript deleted from AssemblyAI after reading) when `ASSEMBLYAI_API_KEY` is set.
- Guardrails in code: SSNs masked before the model sees the transcript; SSN and immigration document numbers never extracted or written; values normalized and must match the form's boxes; a quote not found in the transcript caps confidence at 50%; skip logic decides which questions apply.
- Statuses: Heard, Check (<85%), Ask, Optional, Skip, On paper.
- Results: fake sample call fills 37/37 applicable fields correctly in ~6 s. Screenshot and sample output in `files/agent-assist/`.
- Endpoints: `POST /api/fill/{transcribe,extract,review,pdf}`, `GET /api/fill/{assist,sample}`.
- No database: everything lives in the rep's browser tab until download.

## Backend (`api/`)

Node + TypeScript + Hono. Main endpoints under `/api`: `health`, `spec`, `counselors`, `progress`, `chat`, `filter`, `transcribe`, plus `phone/*`, `vapi/*`, `fill/*`. Model via `src/model/client.ts` (Groq `openai/gpt-oss-120b`; Whisper `whisper-large-v3-turbo`; no key = mock mode). Groq is blocked from some cloud sandboxes, so live-model tests run on a local machine. `npm test` runs the suite.
