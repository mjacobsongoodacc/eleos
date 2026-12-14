# Eleos shared context

This folder is the shared memory for everyone working on Eleos, people and AI tools alike (Claude, Cursor, Codex, ChatGPT, whatever you use). It holds what the code can't tell you: what we're building and why, who's doing what, what we've decided, what we learned from research and meetings, and what's running where.

Last updated: 2026-12-14

## For AI assistants: read this first

1. **Before you start work, read this README, then [status.md](status.md), [next-up.md](next-up.md) and [timeline.md](timeline.md).** Read any other file below that touches your task. Strategy or pitch work starts with [strategy/business-direction.md](strategy/business-direction.md).
2. **Whenever you change something meaningful, update the matching context file in the same commit.** That means a new feature, a changed endpoint or env var, a decision, a new deployment or URL, a meeting, or new research. Add a dated line (`2026-12-14: ...`) rather than silently rewriting history, and fix any line your change makes wrong. Add a line to [timeline.md](timeline.md) for decisions and milestones.
3. **New topic? Make a new file** in the right subfolder, keep it short and factual, and add it to the index below.
4. **Keep secrets and personal data out.** No API keys, tokens, `.env` contents, passwords, personal phone numbers or emails, or real applicant data. Public agency contacts are fine. Sample data must be fake and labeled as fake.
5. **The code is the source of truth for how the code works.** Context files say what exists, why, and where; link to the code or its README rather than copying it.
6. If something here looks out of date, verify it, fix it, and note the date.

## Index

| File | What's in it |
| --- | --- |
| [next-up.md](next-up.md) | **Next feature (owner: Leigh):** dial in, AI asks the questions, filled PDF emailed to the caller |
| [status.md](status.md) | Where everything stands right now: what's built, what's live, what runs where, open to-dos |
| [timeline.md](timeline.md) | Dated log of milestones and decisions since the hackathon |
| [team.md](team.md) | Who's on the team and who owns what |
| [product.md](product.md) | The product: web guide, API, forms, phone line, agent assist, and how they fit together |
| [privacy-and-compliance.md](privacy-and-compliance.md) | Privacy design rules, HIPAA/BAA notes, Louisiana application-center rules |
| [contacts.md](contacts.md) | Outside people and public agency contacts |
| [strategy/business-direction.md](strategy/business-direction.md) | Current business direction (call-center agent assist) and how we got here |
| [strategy/go-to-market-research.md](strategy/go-to-market-research.md) | Nov 2026 research: SHIP funding, payers, Maximus, LDH, application centers |
| [strategy/ldh-landscape.md](strategy/ldh-landscape.md) | Summary of the LDH tools, contractors and One Door, One Call report |
| [meetings/2026-12-14-harshith.md](meetings/2026-12-14-harshith.md) | Meeting with Harshith Ramesh: sell to call centers, agent assist, homework |
| [archive/hackathon-2026-10/](archive/hackathon-2026-10/README.md) | Freeman AI Innovation Challenge docs (Oct 2026): handoff, repo report, judging criteria, video brief, old frontend spec |

### Files (binary)

| File | What |
| --- | --- |
| [files/research/LDH-tools-contractors-phone-model.docx](files/research/LDH-tools-contractors-phone-model.docx) | Full LDH landscape report (2026-11-29); summary in strategy/ldh-landscape.md |
| [files/research/medicare-enrollment-verified-research-packet-diego.pdf](files/research/medicare-enrollment-verified-research-packet-diego.pdf) | Diego's verified research packet (the stats we're allowed to cite) |
| [files/brand/Eleos-Brand-Guidelines.pdf](files/brand/Eleos-Brand-Guidelines.pdf) | Brand guidelines |
| [files/hackathon/freeman-ai-innovation-challenge-kickoff.png](files/hackathon/freeman-ai-innovation-challenge-kickoff.png) | Hackathon kickoff slide |
| [files/agent-assist/agent-assist-screen.jpg](files/agent-assist/agent-assist-screen.jpg) | Screenshot of the /assist rep screen |
| [files/agent-assist/sample-filled-BHSF-1A-fake-data.pdf](files/agent-assist/sample-filled-BHSF-1A-fake-data.pdf) | Form 1-A pages 1-2 filled from the fake sample call (all data made up) |
| [files/phone-line/sample-call-transcript.txt](files/phone-line/sample-call-transcript.txt) | Simulated phone-line call (Form 1-MB walkthrough) |

Form PDFs live with the code: `api/assets/BHSF-Form-1-A-rev-2026-03-01.pdf` (full Medicaid) and `api/assets/MedicareSavingsProgram.pdf` (Form 1-MB).

## Code docs elsewhere in the repo

- `README.md` (root): repo layout and local dev
- `api/README.md`: backend
- `api/PHONE.md`: phone line (Twilio and Vapi setup)
- `api/FILL.md`: agent assist / transcript-to-form
- `api/contract/FRONTEND_SPEC.md`: current frontend brief (the copy in archive/ is older)
