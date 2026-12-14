# Eleos go-to-market research (2026-11-28, updated 2026-11-29)

Original research notes, kept as written. Later direction: [business-direction.md](business-direction.md). Fuller LDH report: [ldh-landscape.md](ldh-landscape.md).

Status: considering making Eleos a real company. MVP UI built, $3,000 capital (hackathon prize).

## SHIP / MIPPA (New Orleans)
- NOCOA (2475 Canal St Ste 400, 504-827-7843): AAA + ADRC + SHIIP site for SE region. FY25 MIPPA $58,700 of $2.35M federal / $5.87M total revenue; nearly all restricted (Title III meals $975K). No subrecipients.
- Jefferson COA (Metairie): MIPPA $9,770 + LDI $8,860 (FY24).
- VIET (New Orleans East, 504-255-0400): SHIIP language-access partner (Vietnamese), no visible SHIIP funding; also LDH application center.
- Funding is formula (80% Medicare pop, 10% <150% FPL, 10% rural), cost-reimbursement, never per enrollment. Incentive = reported contacts (5 measures, STARS/ACL). Conclusion: channel/credibility, not payer.
- Auto-counting calls as contacts = data inflation / FCA risk. Valid version: auto-drafted contact record, counselor confirms.
- Bot can't be SHIP-certified (certification is per person). Viable: AI intake + certified human closes; inbound only (FCC AI-voice robocall rule); must sit behind official line; no plan recommendations; rules-based eligibility. Contact: Jessica.Ross@la.gov (GOEA MIPPA, 2024).

## Payers analysis
- Hospitals = strongest: self-pay -> Medicaid conversion, existing contingency market (~18% of paid accounts; competitors Optum, Meduit, Elevate). Ochsner = 47 hospitals. Caution: LDH bans soliciting apps for unpaid claims; get lawyer.
- Insurers: can't steer enrollees (LA auto-assigns via broker), can't cold-call; insurer money = TPMO rules and kills SHIP neutrality. Real insurer product = renewal/retention (H.R.1 work reqs + 6-month renewals start 2027-01-01). 6 LA Medicaid plans (Healthy Blue exits 2026-12-31).
- Enrollment broker = Maximus (LA since 2012, ~$5M/yr); RFP issued 2026-06-11, opened 2026-10-28, award pending. Year-2 subcontract path (check Hudson Initiative). Brokers barely interact with SHIP counselors (duals excluded from plans).
- LDH = long-term buyer. ~297K affected by work reqs, ~210K lacking verified income. Admin 50% federal match, 75% for eligibility-system call-center work. Act 5 of 2025: consulting sole-source threshold $150K (but tech purchases go via OTS).

## LDH Medicaid Application Centers
- ~800 listed sites (~41 pages), hospitals, CHCs, nursing homes, nonprofits. Pay: $14 per app/case change via Self-Service Portal.
- Trusted users act for Medicaid, must interview face-to-face; NO phone/mail interviews; can't screen/determine eligibility or solicit for unpaid claims; data usable only for Medicaid application. Phone apps only via LDH CSU 1-888-342-6207.
- Contact: ApplicationCenter.Service@la.gov, (225) 342-6312.

## Current recommended direction
- Build in-person voice-to-form tool (tablet in interview room, pre-fills portal, trusted user submits). Sell subscriptions to providers (hospitals, CHCs, nursing homes). Phone bot only later for LDH CSU (renewal surge).
- Buy voice (Vapi/Retell/Twilio), don't build. LLC + BAA + consent + cyber/E&O insurance before real patient data.
- Customer discovery = buyer interviews first (patient access directors at LCMC/UMC, Ochsner, CrescentCare; NOCOA; state SHIIP; application center team).

## Update 2026-11-29 (LDH research thread; full report ../files/research/LDH-tools-contractors-phone-model.docx)
- One Door, One Call: LDH RFI #305PUR-OneDoorOneCall (Nov 19 2025), outsourced AI Medicaid+SNAP contact center, ~150K+95K calls/mo, vendor-funded, per call/task, FedRAMP. Still RFI only as of 2026-11-29 (no RFP/award). Q274: LDH open to conversational-AI pilots/co-development; Q104: up to 12% points for Hudson/veteran small biz -> subcontract angle; Q192: LA accents voice need.
- No one has proposed phone -> application center handoff. Viable version: call center starts app in LDH system, AI books center slot + texts doc checklist, trusted user finishes in person. Don't try to replace the call center.
- Medicaid app line = ~100 state staff (1-888-342-6207). Deloitte runs eligibility system ($70M->$145M).
- Harshith: co-founded Episource (risk adjustment/coding services, acquired by Optum 2023); has AI tool that listens to calls and fills PACE intake forms. Pitch: his engine + Eleos LA form logic/channel; pilot at app centers or PACE intake; then Hudson sub on One Door. Get roles/ownership in writing first. Also LDH PACE Expansion RFP 305PUR-OAAS-ADM-26-021 (opened 2026-09-04).
- $5-15M = HigherGov aggregator estimate for whole One Door prime (LDH refused to price, Q6). Looks low vs LDH $40M+/yr call-center spend. Eleos sub share would be far smaller. Pitch it honestly as unpriced.
- 2026-11-29: Public records request filed with LDH (GovQA), ref P006768-112926: One Door RFI responses, RFP timeline, SNAP CSU contract (likely YoungWilliams 4400015405, through 2027-03-10), IVR vendor contract. Response due ~Dec 2; follow up Dec 3. RFI coordinator: Stephanie.Horvath2@la.gov. Also: McKinsey $12.7M LDH consulting (11/2025-11/2028); Maximus broker extended to 1/31/2027.
- Max's stance (2026-11-29): Eleos wants to BE the winning One Door bid (prime) on lowest cost via AI, not a sub to a prime. Don't reframe his pitch as subcontracting. Prime hurdles: staff all reps + 75-150 surge in 24-48h (Q91), FedRAMP (Q10), 2 sites/48h restore (Q89-90), vendor-funded build (Q100). Suggested structure: Harshith's firm/JV as prime + call-center operator sub for staffing.
