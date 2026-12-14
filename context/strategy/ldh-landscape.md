# LDH landscape: tools, contractors, One Door, One Call

Summary of the 2026-11-29 report [LDH-tools-contractors-phone-model.docx](../files/research/LDH-tools-contractors-phone-model.docx) plus follow-ups through 2026-12-03. Read the docx for sources and full tables.

Last updated: 2026-12-14

## Bottom line

- **No LDH tool helps the in-person application-center interview.** That gap is open.
- **The big upstream move is One Door, One Call:** an LDH RFI (Nov 2025) for a vendor-hosted, AI-IVR contact center taking Medicaid and SNAP applications by phone. Still RFI only as of 2026-11-29; no RFP, no award.
- **Phone call first, then the center approves** doesn't fit the rules: it's a phone interview by proxy, and trusted users don't approve, they interview and submit.
- **Agent assist inside a call center is an allowed channel** (phone applications with verbal e-signature are permitted), which is part of why the 2026-12-14 direction makes sense.

## LDH's own tools

| Tool | What | Threat |
| --- | --- | --- |
| Self-Service Portal (LaMEDS SSP, Deloitte, live Nov 2018) | Online apply/renew/report; trusted users submit here | Low: walk-in applicants are the ones who didn't finish it |
| MARC chatbot (Google + Quantiphi, Nov 2023) | FAQ only, en/es/vi | Low |
| Emmy (CMS, Argyle-based) | Income and work-requirement verification for Jan 2027 work requirements; Louisiana piloted it | Medium for renewal products; don't build income verification |
| Phone, 1-888-342-6207 | ~150K Medicaid calls/month; two call centers cost >$40M/yr | Medium; high if One Door adds AI IVR |
| Secretary Greenstein, Mar 2026 | AI on call centers first (up to 25% savings, ~$10M/yr), human always reachable | Confirms demand |

## Contractors

- **Deloitte**: built and runs LaMEDS. Contract 2000161025: $70.1M raised to $145.2M (2017). Current value unknown.
- **Maximus**: enrollment broker since 2012 (plan choice only, no eligibility role); contract 2000353911; new broker RFP pending; extended to 2027-01-31 ($13.3M).
- **SNAP customer service**: vendor contract inherited from DCFS, ended 2026-10-31; likely YoungWilliams P.C., contract 4400015405 (unconfirmed).
- **McKinsey**: $12.7M LDH strategy contract (Nov 2025 to Nov 2028).
- The Medicaid application phone line is **LDH state staff** (~95-100 CSRs), with telephony from one unnamed vendor.
- Verification vendors (Equifax Work Number, Truv, etc.): crowded market, stay out.

## One Door, One Call (RFI 305PUR-OneDoorOneCall)

- One vendor-hosted, vendor-funded contact center for Medicaid, SNAP, DSNAP, TANF. ~150K Medicaid + ~95K SNAP calls/month; ~5K Spanish.
- Vendor completes full applications by phone with verbal e-signature; state staff make hard eligibility calls.
- AI: "chatbot and IVR at a minimum"; AI virtual assistants, **agent assist**, speech analytics, real-time translation invited as "innovative concepts."
- Paid per task/call/minute; 3 years + two 1-year extensions; no value given. FedRAMP, U.S.-only staff, State API Gateway, surge from 10 to 150 CSRs for disaster SNAP.
- Read all 296 Q&As: no one proposed a handoff to application centers. Openings: Q274 (LDH open to conversational-AI pilots and co-development), Q250/Q275 (proactive renewal and procedural-disenrollment ideas welcome), Q104 (up to 12% of points for Hudson/Veteran small businesses, the path for a small Louisiana subcontractor), Q192 (Louisiana accents need speech + keypad IVR).
- Also on LaPAC: LDH RFP 305PUR-OAAS-ADM-26-021 "PACE Expansion" (opened 2026-09-04), relevant to Harshith's PACE intake work.

## Rules that limit the application-center model

Face-to-face interview only; trusted users act for Medicaid and don't approve; data only for the application; no eligibility screening; the state can't require in-person interviews for MAGI applicants (42 CFR 435.907(d)). The compliant center version was "applicant prep, then Eleos pre-fills at the desk while the trusted user confirms each answer face to face," pending written OK from the Application Center team. See [../privacy-and-compliance.md](../privacy-and-compliance.md).

## Records request

P006768-112926, filed 2026-11-29 via ldh.govqa.us: One Door RFI responses, RFP timeline, SNAP CSU contract, IVR vendor contract. LDH quoted ~$600 (2026-12-03). Advice: narrow to the RFI respondent list, RFP timeline and contract cover pages, or email the RFI coordinator for the timeline.
