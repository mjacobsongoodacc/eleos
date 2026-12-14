# Privacy and compliance

Last updated: 2026-12-14

## Design rules (keep these unless the team decides otherwise)

- **Store nothing.** No database, no logging of answers or transcripts. Logs hold only error name/status/code. In agent assist, the transcript and answers live in the rep's browser tab until the PDF is downloaded. Decided again for the MVP on 2026-12-14.
- **SSNs and document numbers stay on paper.** Typed or spoken SSNs/MBIs are masked before any model sees them. SSN and immigration document numbers are never extracted or written into a PDF.
- **Code, not the model, enforces rules:** field lists, value formats, skip logic, grounding checks, phone transfer numbers.
- **No eligibility determinations.** Eleos explains and fills; it doesn't tell people whether they qualify.
- **Ask the team before** switching to any design that records or stores applicant answers. It drops the core privacy pitch.

## Before real applicant data

- BAA with every vendor that touches PHI: AssemblyAI (transcription), the model host, the phone provider, and any future database.
- LLC, consent language, cyber/E&O insurance.
- When a database is needed (saved drafts, supervisor review queue, audit logs), use a HIPAA-eligible one with encryption and a BAA (e.g. Postgres on AWS, Supabase HIPAA plan). Audit logs can record who confirmed what and when without storing the answers.
- Set a Groq spending cap before any public endpoint.

## Louisiana rules that shape the product

- **Application centers** (~800 sites; paid $14 per app/case change via the Self-Service Portal): trusted users act for Medicaid, must interview face to face (no phone or mail interviews), can't screen or determine eligibility, can't solicit apps for unpaid claims, and may use the data only for the Medicaid application. Phone applications go through LDH's line 1-888-342-6207.
- So a phone call can't stand in for an application-center interview, and a trusted user can't "approve" answers they didn't hear. Any pre-fill tool for centers needs written sign-off from the Application Center team (ApplicationCenter.Service@la.gov).
- 42 CFR 435.907(d): the state can't require an in-person interview for MAGI applicants. 435.907(f): states must accept telephonic signatures.
- SHIP: a bot can't be SHIP-certified (certification is per person); auto-counting calls as SHIP "contacts" is data inflation / False Claims Act risk; AI voice must be inbound only (FCC robocall rule); no plan recommendations.
- Hospitals: LDH bans soliciting applications for unpaid claims; get a lawyer before selling self-pay conversion.
- Insurers: can't steer enrollees or cold-call; insurer money brings TPMO rules.

## Numbers we can and can't say

Use only the verified stats in Diego's packet (`files/research/`) and the archived REPO_REPORT. Don't use "roughly half never apply," "5 million unenrolled," "33-39% more likely," or "18% less likely." Never use 1-800-259-5301 (a misprint on LDH's site); LaSHIP is 1-800-259-5300.
