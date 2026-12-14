# Eleos handoff (Sun Oct 25, 2026, 3:35 PM CT)

Max Jacobson builds the backend. Leigh builds the frontend. Diego did the research (packet in this project). Max Mansourian edits the white paper and submits by **5:00 PM Monday Oct 26**. Finals are Thu Oct 29, 2:30–4:25 PM, GWBC 470.

## What the app is
A guide that walks an older adult through Louisiana's Medicare Savings Program paper application (**BHSF Form 1-MB, Rev. 3/22**) one question at a time, by text or voice. It explains each question and highlights where the answer goes on the form and where to find it on their documents. The user writes every answer on paper; the app never collects their data.

## Where things are
- **Repo:** github.com/mjacobsongoodacc/eleos, branch `main` (Leigh is a collaborator and pushes to main too). Local copy: `~/Desktop/Eleos`. `api/` = backend, `web/` = Leigh's frontend.
- **Latest backend commit:** `a46a75f`. **Latest frontend commit:** `5a84fd8` (Leigh, 3:14 PM); she is still working.
- **Frontend brief:** `api/contract/FRONTEND_SPEC.md` (this project's `claude/FRONTEND_SPEC.md` is an older copy; the repo is the source of truth).
- **Workflow:** Claude Code on Max's Mac runs anything that needs the network (Groq is blocked from Claude's cloud shells). The cloud chat writes prompts for Claude Code and reviews its reports, and can read the public repo directly.
- **Running both together locally:** API on http://localhost:8787/api (live Groq), web on http://localhost:3000 with `NEXT_PUBLIC_API_URL` pointing at the API; `CORS_ORIGINS` and the API URL are passed through `.claude/launch.json`.

## Backend (api/), as of a46a75f
Node + TypeScript + Hono. Endpoints under `/api`: `GET /health`, `GET /spec`, `GET /counselors`, `POST /progress`, `POST /chat`, `POST /filter`, `POST /transcribe` (multipart field `audio`, 4 MB limit).
- **Model:** Groq `openai/gpt-oss-120b`, reasoning_effort low; Whisper `whisper-large-v3-turbo`. No key = mock mode. Groq on the paid Developer tier; set a spending cap before the API is public.
- **Key:** `api/.env` on Max's Mac only. Never print or commit it.
- **Form spec:** `src/spec/form-1mb.ts`, 60 fields. Exported via `npm run contract` to `contract/form-spec.json`, `contract/spec-types.ts` and `contract/engine.ts` (generated copy of the server engine; a test fails if it drifts).
- **Section 7 medical-bills gate is `clientOnly`.** `stripClientOnly()` drops its answer and the done ids of the fields it controls; the server strips at the request boundary and the frontend strips before every /chat call. /chat still works for Section 7 fields.
- **Languages:** /chat accepts `language` (sanitized: letters/spaces/hyphens/apostrophes/parentheses, max 4 words, else English) and replies in it, quoting form words in English first. /transcribe accepts a `language` field and passes a Whisper hint for en/es/vi/fr/ht. Spoken-digit masking covers es/fr/ht/vi digit words (compound numbers like "forty-five" are not caught in any language).
- **Code safety nets (all five languages):** if a reply says a picture is on the screen without `show_aid`, the server attaches the field's default aid; if it says free help/a counselor is on the screen without `handoff`, the server attaches the counselor card.
- **Logging:** only error name/status/code is logged. Invalid JSON gets a 400.
- **Prompt:** lists the app's real controls; no invented buttons; handoff replies name no phone numbers. Length guard 7,000 chars.
- **Tests:** 105 pass. Smoke 5/5 on 3 consecutive runs (award letter, SSN, income voice, eligibility, Spanish).
- **Vercel (not yet deployed):** Framework Hono, Root Directory `api`; env `MODEL_PROVIDER=groq`, `MODEL_API_KEY`, `CORS_ORIGINS=http://localhost:5173,http://localhost:3000` + Leigh's deployed URL, `NODE_ENV=production`.

## Frontend (web/), as of 5a84fd8
Next.js 16 (not Vite), "Dr. Fawn" guide persona, clickable real form pages, 5 built-in languages (en, es, vi, fr, ht) plus model-translated others, read-aloud.
- Correct: uses the shared engine (contract in sync with 642bbbc), strips clientOnly answers, Finish gated on `complete`, `?demo=finish`. Backend mode follows the spec (Sending… → masked userMessage, show_aid/handoff, 4 MB voice). Masks SSN/MBI in the browser before sending. No personal-data inputs. Mock MBI `1EG4-SO5-MK73`.
- Mock documents are React components with the line highlighted, so **pixel boxes for doc aids are no longer needed**.
- Backend switch: `NEXT_PUBLIC_API_URL`. Empty = her own `/api/chat` (Vercel AI Gateway).
- Verified end to end in dev: SSN typed in chat is masked, Groq answers through the API, form picture comes back.

## Known problems
### Backend (prompt sent to Claude Code, 3:35 PM)
1. Chat with no field selected returns 400 → fall back to the engine's nextFieldId, else a general prompt.
2. Spanish replies leaked internal ids like "(ss_award_letter)" → replace with display names in code.
3. Smoke can't tell model-called handoff from code-added → add `addedByCode` debug field.
4. Privacy notice and degraded fallback are English only (low priority).

### Frontend (fix later; agreed to let Leigh keep building)
1. **Her `/api/chat` prompt and offline answers contain QMB/SLMB/QI income limits and phone numbers**, with none of the backend's guardrails. Demo must use the backend; remove limits from `web/src/data/form.ts` FACTS and `web/src/lib/answers.ts`.
2. **No privacy notice in backend mode.** The browser masks the SSN before sending, so the API never flags it and no notice appears (demo step 2 depends on it). Fix in `Chat.tsx` `sendToBackend`: if the local mask caught something, show the translated `privacyNote`.
3. **Missing mock docs:** `doc.pay_stub.gross` and `doc.pension.gross` aren't mapped in `AidViewer.tsx`, so Gloria and Ray show a broken image.
4. Leftover name "Pelly" in `web/src/app/layout.tsx` and `web/src/app/api/translate/route.ts`.
5. Accessibility and 375px layout not yet checked.
Leigh was asked not to build further on the chat route, FACTS or offline answers, and to check before doing the pay stub/pension mocks.

## Decisions already made (don't relitigate)
- Louisiana 1-MB is the demo form. Personas: Dorothy (single, SS only, QMB), Harold & Gloria (married, job, SLMB), Ray (pension + medical bill, QI). The app never states programs or eligibility.
- Handoff replies name no phone numbers; the on-screen card shows LaSHIP 1-800-259-5300 first, then Louisiana Answers 1-877-340-9100, then Medicaid 1-888-342-6207. Never use 1-800-259-5301.
- Mock Medicare numbers use an excluded letter (e.g. `1EG4-SO5-MK73`).
- Text-to-speech is the browser's own (on device).
- Section 7 gate is client-only. White paper wording: "The app never asks for health information and never stores it" (not "never collects", since users can type anything in chat).
- Chat goes to the backend for the demo, not Leigh's `/api/chat`.

## Open items, in order
1. Backend fixes above (in progress in Claude Code).
2. Deploy backend to Vercel; check `/api/health` shows `"mock":false` and `/api/spec` includes `clientOnly`. Groq spending cap.
3. Frontend fix pass (frontend problems 1–4) once Leigh pauses; set `NEXT_PUBLIC_API_URL` in her Vercel project; add her URL to `CORS_ORIGINS`.
4. Integration pass by Tuesday: three personas through her UI against the deployed backend. Wednesday buffer.
5. Max Mansourian: 13 white paper corrections plus the health wording above, due Mon 5 PM.
6. Diego calls LaSHIP Monday for counselor review of the spec.
7. Get the official judging criteria (contact Carl, cbriggs1@tulane.edu) before building the pitch.
