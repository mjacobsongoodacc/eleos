# Timeline and decisions

Newest at the bottom. Add a dated line for every milestone or decision.

## Hackathon (Oct 2026)

- 2026-10-25/26: Built Eleos for Tulane's Freeman AI Innovation Challenge (AI in healthcare): a guide that walks older adults through Louisiana's paper Medicare Savings Program application (BHSF Form 1-MB) one question at a time, by text or voice, without collecting their data. Written submission due 2026-10-26 5 PM. Docs in [archive/hackathon-2026-10/](archive/hackathon-2026-10/README.md).
- Design decisions then: open models (Groq inference, pitched as self-hostable); the AI shows where to find each answer and where to write it, and never collects sensitive data (SSNs typed or spoken are masked/rejected); nonprofit funding model via grants and government outreach money (pharma ads dropped).
- 2026-10-26: Final frontend `18907be` (Leigh). Live site eleos.solutions built from Leigh's repo `ddd1109l-lgtm/eleos-site`.
- 2026-10-29: Made top 5, pitched in the final, **won**. Harshith Ramesh was a judge.

## Turning it into a company (Nov 2026)

- Nov 2026: Call with Harshith Ramesh after the win; he offered pieces of software from a similar project of his.
- 2026-11-27: Max's "Eleos next steps" plan: MVP built, $3,000 capital; next a voice/phone smart form; then customer discovery (1 doctor's office + 1 hospital, ~10 users each); LLC before or after discovery. See [strategy/business-direction.md](strategy/business-direction.md).
- 2026-11-28/29: Go-to-market research: SHIP/MIPPA funding, payers, Maximus, LDH application centers. Lean: in-person voice-to-form tool for application centers, sold to hospitals/CHCs. See [strategy/go-to-market-research.md](strategy/go-to-market-research.md).
- 2026-11-29: LDH landscape and One Door, One Call research. See [strategy/ldh-landscape.md](strategy/ldh-landscape.md). Max filed LDH public records request P006768-112926.
- 2026-11-29: Product framing settled as "smart forms you fill out on the web or by voice." The One Door, One Call prime-bid idea was shelved (at most a demand signal).
- by 2026-12-03: Max emailed Harshith asking to see his voice software, naming hospitals and LDH as payers.
- 2026-12-03: LDH quoted ~$600 for the records request.

## Build-out (Dec 2026)

- 2026-12-04: Built the call-in phone line (PR 1). Twilio trial couldn't buy a number or run ConversationRelay, so the live line runs on Vapi's free number +1 (504) 946-0139 with Eleos as the custom LLM, served from Max's Mac through a cloudflared tunnel. First live calls worked 2026-12-04.
- 2026-12-04: Added the full Louisiana Medicaid application, BHSF Form 1-A rev. 3/1/2026, to the web app and phone line with a form picker (PR 2).
- 2026-12-06: PRs 1 and 2 merged to `main` (`b7ee4a8`).
- 2026-12-14: Phone line brought back up for the Harshith meeting (tunnel had expired).
- 2026-12-14: Found that eleos.solutions still serves a late-November build; Leigh needs to redeploy from `main`.
- 2026-12-14: **Meeting with Harshith.** Advice: sell to call-center companies; phase 1 = agent assist (rep on the call, Eleos fills the form, human confirms and submits); use AssemblyAI; no database for the MVP. Homework: a tool that takes a call transcript and fills the first two pages of the form, tested on ourselves. See [meetings/2026-12-14-harshith.md](meetings/2026-12-14-harshith.md).
- 2026-12-14: Built the homework: agent assist for Form 1-A printed pages 1-2 (API engine, CLI, /assist rep screen in the web app, AssemblyAI hook). Output PDF stays editable (Max's requirement). Merged to `main` (PR 3).
- 2026-12-14: Decision: no database for the MVP. Nothing is stored; "we store nothing" is the pitch line. A HIPAA-eligible DB with a BAA comes later, only for saved drafts, supervisor queues, or audit logs.
- 2026-12-14: Created this `context/` folder as shared context for every person and AI on the team.
- 2026-12-14: Max handed the next feature to Leigh: dial-in call where the AI asks the questions, the transcript fills Form 1-A, and the PDF is emailed to the caller. See [next-up.md](next-up.md).
- 2026-12-14: Max said the team may drop the "store nothing" privacy line (the emailed-PDF feature crosses it). Decision in progress; see [privacy-and-compliance.md](privacy-and-compliance.md).
