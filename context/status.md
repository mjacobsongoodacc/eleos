# Status

Last updated: 2026-12-14 (next-up.md expanded into a full handoff for Leigh)

## One-line summary

Eleos started as a hackathon app that walks people through Louisiana's paper Medicare Savings Program application. It now also covers the full Louisiana Medicaid application, has a call-in phone line, and (as of 2026-12-14) has an agent-assist tool that fills the Medicaid application from a call transcript. The current business direction is selling agent assist to call-center companies (see [strategy/business-direction.md](strategy/business-direction.md)).

## What's built (all on `main`)

| Piece | Where | State |
| --- | --- | --- |
| Web guide (Form 1-MB + full Medicaid Form 1-A, form picker, 5 languages, voice) | `web/` (Next.js 16) | Built. Merged 2026-12-06 (PR 2). |
| API (form spec, privacy filter, progress engine, chat, transcribe) | `api/` (Node + TS + Hono) | Built. |
| Call-in phone line (walks a caller through the paper form by voice) | `api/src/phone/`, `api/PHONE.md` | Built. Merged 2026-12-06 (PR 1). Live on Vapi, see below. |
| Agent assist: call transcript → Form 1-A printed pages 1-2, rep confirms each answer, editable PDF out | `api/src/fill/`, `web/src/app/assist`, `api/FILL.md` | Built 2026-12-14. Merged 2026-12-14 (PR 3). 217 API tests pass. |

## What runs where

- **Live website (eleos.solutions): stale.** It builds from Leigh's separate repo `ddd1109l-lgtm/eleos-site`, not from this repo, and Vercel isn't connected to this repo. As of 2026-12-14 it still serves a late-November build (Medicare Savings helper only, no form picker, no Form 1-A, no /assist). **Fix:** Leigh pulls this repo's `main` into eleos-site (or imports this repo into Vercel with Root Directory `web`) and runs `vercel --prod`.
- **Phone line: +1 (504) 946-0139** (Vapi free number, Eleos as Vapi's custom LLM). It only works while the API (`npm run dev`) and a cloudflared quick tunnel are running on Max's Mac. A tunnel restart gives a new URL: update `PHONE_PUBLIC_URL` in `api/.env` and rerun `npm run vapi:setup`. Brought back up 2026-12-14 after the old tunnel expired. Twilio routes (`/phone/incoming`, `/phone/basic`) exist but need a paid Twilio account.
- **Agent assist (/assist):** local only for now. Run `cd api && npm run dev` and `cd web && npm run dev`, then open http://localhost:3000/assist. The page calls `NEXT_PUBLIC_FILL_API_URL` (or `NEXT_PUBLIC_API_URL`), default `http://localhost:8787/api`. Plain fallback screen: http://localhost:8787/api/fill/assist.
  - 2026-12-14: on Max's Mac, the phone-line server on port 8787 was still running pre-PR-3 code, so `/api/fill` was served from a separate copy on port 8791. Restart the 8787 server on `main` (then repoint the tunnel/Vapi if the tunnel restarts) so one server serves both.
- **Model:** Groq `openai/gpt-oss-120b` for chat and extraction, Whisper for speech-to-text. AssemblyAI is wired in for recorded calls and switches on when `ASSEMBLYAI_API_KEY` is in `api/.env` (no restart). Keys live only in `api/.env` on Max's Mac.

## Open to-dos

- [ ] **Next feature, owner Leigh:** dial in → AI asks pages 1-2 → transcript fills Form 1-A → PDF emailed to the caller. Spec: [next-up.md](next-up.md).
- [ ] Leigh: redeploy eleos.solutions from this repo's `main` (see above).
- [ ] Max: get an AssemblyAI API key; sign AssemblyAI's BAA before any real applicant audio.
- [ ] Restart the 8787 API on Max's Mac on current `main` so phone line and /assist share one server.
- [ ] Next.js in `web/` printed a known-security-issue warning on 2026-12-14; upgrade it.
- [ ] Optional: link /assist from the home page (there's no link yet; you type the URL).
- [ ] Agent assist covers printed pages 1-2 of Form 1-A only. Next: more pages, live (streaming) transcription during the call.
- [ ] Customer discovery with call-center companies (see strategy/business-direction.md).
- [ ] LDH public records request P006768-112926: LDH quoted ~$600 (2026-12-03); narrow it or drop it.
