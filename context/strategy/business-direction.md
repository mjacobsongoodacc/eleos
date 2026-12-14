# Business direction

Last updated: 2026-12-14

## Current direction (since 2026-12-14): agent assist for call centers

Following the 2026-12-14 meeting with Harshith Ramesh ([notes](../meetings/2026-12-14-harshith.md)):

- **Customer:** call-center companies that take health-coverage applications by phone (and later the health plans, states and providers they work for).
- **Phase 1 product: agent assist.** A human rep stays on the call. Eleos listens to (or reads the transcript of) the conversation and fills the application. The rep confirms each answer and a human submits. Eleos doesn't replace the rep and doesn't decide eligibility.
- **First form:** Louisiana Medicaid, BHSF Form 1-A, starting with printed pages 1-2 (built; see [product.md](../product.md)).
- **Pitch lines:** we store nothing (no database, nothing to breach, less HIPAA surface; under review as of 2026-12-14, see ../privacy-and-compliance.md); the rep confirms every answer (human in the loop); answers show the exact words they came from; SSNs never reach the AI.
- **Why it fits what we learned:** LDH's One Door, One Call RFI explicitly invites "agent assist" and AI concepts from contact-center vendors, and LDH said it would consider conversational-AI pilots (Q274). Call centers already finish applications by phone with verbal signatures, so agent assist speeds up a channel that's allowed, instead of fighting the application-center face-to-face rule. See [ldh-landscape.md](ldh-landscape.md).

Next steps: customer discovery with call-center operators; extend beyond pages 1-2; live transcription during the call; AssemblyAI key + BAA.

## How we got here

1. **Hackathon (Oct 2026):** a free guide for older adults filling out the Medicare Savings Program paper form. Nonprofit/grant funding model.
2. **Max's "Eleos next steps" plan (2026-11-27):** MVP UI built, $3,000 capital. Next: a voice/phone smart form, then customer discovery (1 doctor's office + 1 hospital, ~10 users each), LLC before or after discovery, voice software from Harshith or build our own. Candidate payers: insurers, hospitals (fee waivers/uninsured), SHIP-funded nonprofits, LDH. Counseling agencies are poor payers (formula funding).
3. **Go-to-market research (2026-11-28/29):** SHIP funding is formula-based and never per enrollment, so SHIP sites are a channel, not a payer. Hospitals are the strongest payer (self-pay to Medicaid conversion). Recommended then: an in-person voice-to-form tool for LDH application centers, sold to hospitals/CHCs. Details: [go-to-market-research.md](go-to-market-research.md).
4. **LDH landscape (2026-11-29):** no LDH tool helps the in-person application interview; One Door, One Call could create an AI phone channel. Phone-then-center model doesn't fit the rules as framed. Details: [ldh-landscape.md](ldh-landscape.md).
5. **2026-11-29:** framing settled as "smart forms you fill out on the web or by voice." A One Door, One Call prime bid was considered and shelved (prime needs FedRAMP, staffing for all reps plus surge, vendor-funded build, past performance).
6. **Dec 2026:** built the phone line and full Medicaid form, then the 2026-12-14 Harshith meeting pointed us at call centers and agent assist.

## Open questions

- Which call-center companies to talk to first, and who inside them buys.
- Pricing (per application? per seat?) and who pays: the call-center operator or the agency/plan behind it.
- Roles and ownership with Harshith if he partners; get it in writing first.
- LLC timing.
