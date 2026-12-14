# Eleos: Repo and Submission Briefing

**For:** Max Mansourian's AI, to use while writing the Freeman AI Innovation Challenge submission (Qualtrics, due **Mon Oct 26, 5:00 PM CT**; submit by 4:30).
**From:** Max Jacobson. Compiled Mon Oct 26, updated 2:45 PM CT after reading the final repo (`origin/main` at `18907be`, Leigh, 1:32 PM).

> **Two things to know before writing anything:**
> 1. **The live site (eleos.solutions) is not running the AI right now.** Tested at 2:40 PM: its chat returns the app's hardcoded fallback answers instantly (a test prompt asking the model to say a specific word came back as a canned glossary line). The site has no backend connected, and its own AI route isn't reaching a model. **Do not put the live link in the submission unless Max Jacobson or Leigh fixes this and the Section 14 test passes.** The video, if recorded against Max's local backend, does show the real AI. Confirm with Leigh how it was recorded.
> 2. **Multi-state is real, and it's described exactly in Section 7.** Louisiana has the full guided walkthrough. 13 other states plus DC open their own official application. The other 36 states open the federal CMS model application as practice. All 50 states + DC get their own Medicaid office contacts.

---

## 0. Read this first: how to use this document

1. **Treat every fact here as the ceiling, not the floor.** Don't add statistics, features, partners or results that aren't in this document. Judges in healthcare punish overclaiming more than underclaiming.
2. **Three confidence levels are used:**
   - **Verified:** checked in code, in a live run, or against an official source.
   - **Reported:** the team says it's done, but the person who wrote this brief couldn't inspect the code after 11:35 AM today. Use the wording suggested, or confirm with Max Jacobson first.
   - **Estimate:** our own calculation. Label it as an estimate if used.
3. **Section 13 lists words and claims to avoid.** Check every answer against it before submitting.
4. **Section 12 has draft answers for all four boxes.** Use them as a starting point. Edit them; don't paste them unread.

---

## 1. One-paragraph summary

Eleos is a web app that sits next to a state's paper Medicare Savings Program (MSP) application and coaches an older adult through it one question at a time, by text or voice. For each question, it explains in plain language what the form is asking, and shows a picture with the spot highlighted: where the answer goes on the form, and where to find it on the person's own paperwork (Medicare card, Social Security award letter, bank statement, pay stub, pension statement). The person writes every answer on the paper form themselves; the app never asks for or stores their personal information. An AI model answers open-ended questions about the question on screen, in the person's own words and language, and hands off to free human counselors whenever someone asks whether they qualify. Plain code, not the AI, controls the form logic: which questions apply, what's next, when the form is complete, and the masking of Social Security and Medicare numbers. Louisiana's form (BHSF Form 1-MB) is fully built out, all 60 fields. The app also covers all 50 states and DC: every state gets its own Medicaid office contacts, 13 states plus DC open their own official application with tap-to-explain help, and the rest practice on the federal model application (see Section 7).

---

## 2. The submission form (Qualtrics), verified 11:40 AM today

URL: https://tulane.co1.qualtrics.com/jfe/form/SV_bNsG0kMf7E8CVtI. Page 1 is the whole form; page 2 is blank. No word limits; no box is marked required.

| Item | Type | Notes |
| --- | --- | --- |
| Team name, primary contact name + email, all team members | Text | Team: Diego, Leigh, Max Jacobson, Max Mansourian |
| At least one Tulane student? | Yes/No | Yes |
| What healthcare problem are you solving, and who is affected? | Text box | Scored as **Healthcare Problem** (x1) |
| What does the AI do in your product, what data does it use, and what would the product lose without it? | Text box | Scored as **AI Integration** (x2) |
| What did you build? | **Radio, only one choice**: Working Prototype / Mockup / Tested on real or sample data / Spoke with a patient, clinician or expert / Other | Pick **Working Prototype**. Put testing and any expert conversation in the next box. |
| Describe what you built | Text box | Scored as **Build Evidence** (x2) with the video |
| Who would use this first, who would pay for it, and what is the biggest risk to making it work? | Text box | Scored as **Feasibility** (x2) |
| Demo | **File upload only**, no link box | Upload the video file (2:00 or less; keep it under ~100 MB). Paste any live link into "Describe what you built." |

---

## 3. How it's scored (from the official kickoff deck)

**Written round (decides the top 5 of 14 teams).** At least two judges score each area 1 to 4.

| Area | Weight | What judges look for |
| --- | --- | --- |
| Healthcare problem | x1 | A real problem and a clearly identified group of people |
| AI integration | x2 | The product can't deliver its value without AI; the method and data are named |
| Build evidence | x2 | Something that actually runs, shown in the demo |
| Feasibility | x2 | A believable first user and payer; a plan for the biggest risk |

Max = 28. The three double-weighted areas are where the score is won or lost.

**Final round (Thu Oct 29, 2:30–4:25 PM, GWBC 470; 5-min pitch + 5-min Q&A), only if we make the top 5.** Three judges, seven equal criteria: healthcare problem; AI at the core; what you built; assumptions tested; safety and privacy (patient data, bias, clinical oversight, regulatory path); path to real-world use (who adopts, who pays, next steps, how we'd use the $3,000); presentation quality. One judge is Harshith Ramesh (co-CEO of Episource, which sold to Optum in 2023 and sold to health plans). Expect payer questions.

---

## 4. The healthcare problem: verified facts only

| Fact | Value | Source | Status |
| --- | --- | --- | --- |
| 2026 Medicare Part B premium | $202.90/month ($2,434.80/year, round to $2,435) | CMS fact sheet, Nov 14, 2025 | Verified (official) |
| 2026 Part B deductible | $283 | CMS fact sheet, Nov 14, 2025 | Verified (official) |
| Share of MSP-eligible people not enrolled | "More than one in three." 2021–23 participation: QMB 64.3%, SLMB 62.5%, QI 55.9% | Urban Institute (Caswell and Waidmann), May 13, 2026 | Verified |
| What MSPs pay | QMB: Part A and B premiums, deductibles, coinsurance, copays. SLMB and QI: Part B premium | LDH Eligibility Manual H-1100/H-1300/H-2000 | Verified (official) |
| MSP enrollees get Extra Help (Part D drug subsidy) automatically | Yes | Medicare.gov; LDH H-1300 | Verified (official) |
| Louisiana does not count savings/resources for QMB, SLMB or QI | Since Oct 1, 2019 (CMS SPA LA-19-0023) | LDH MSP page; CMS approval letter | Verified (official) |
| The Louisiana form | BHSF Form 1-MB, Rev. 3/22, 5 pages, 8 sections plus signature; 60 fields in our spec | LDH | Verified (official) |
| Free counseling in Louisiana | LaSHIP, 1-800-259-5300 | Louisiana Dept. of Insurance | Verified (official) |
| About 10 million MSP enrollees in 2021 | of 12.8M dually eligible | MACPAC, June 2024 | Verified; cite MACPAC |

**Do not use:** "roughly half never apply," "5 million unenrolled," "33–39% more likely," "18% less likely" (all unverified or dropped by Diego's verification). **Never use the phone number 1-800-259-5301** (a misprint on LDH's site).

**Who is affected (our framing):** Medicare beneficiaries with low incomes, mostly 65+, many living alone, many with low vision, limited English, or limited comfort with computers.

**Demo persona, Dorothy Sample (made up):** 74, widowed, lives alone in Orleans Parish, Social Security of $1,180/month before the Part B deduction ($977.10 after the $202.90 comes out). One checking account, no other income. Under Louisiana's rules she'd fall in QMB, but **the app never says that**; it's only for our testing.

**The friction, concretely:** 60 questions; branching sections for a spouse, jobs, other income and medical bills; the form asks for a "Medicare Claim Number," which is now the 11-character Medicare Beneficiary Identifier and isn't labeled that way on the card; the form wants income *before* deductions, but people know the smaller amount that hits their bank account.

**Honest gap:** we assume the paperwork, not lack of awareness, is what stops people. We haven't tested that with users. Don't claim it as proven. "The application is a barrier" is fine; "the application is *the* reason" is not.

---

## 5. What the user sees (product walkthrough)

1. **Welcome:** "Get help paying for Medicare." State and language pickers, text size (three sizes), read-aloud toggle, "Prefer a real person? Free counselors" always one tap away. The notice "This is a guide, not the application" is on the page.
2. **Gather your papers:** list of documents to have ready (Medicare card, Social Security award letter, latest bank statement, pension statement or pay stubs, other insurance card).
3. **The guide (main screen):** a checklist of form sections with progress; the current question with its exact printed wording, a plain-language version, tips; the real form page with the answer box highlighted; a sample document with the relevant line highlighted; and a chat panel (text or mic). Buttons only: Yes/No for branching questions, "I wrote it," "Skip" (optional fields), "I've read it." **There are no input fields for personal data anywhere.**
4. **Chat:** the user asks anything about the question on screen. The guide (named "Dr. Fawn," a deer illustration) replies in plain language, can switch the picture to the right document, and opens the counselor card for eligibility questions. Replies can be read aloud.
5. **Finish:** appears only when code confirms every required question that applies has been answered. It shows ways to apply (mail, fax, online, phone, in person, or through Social Security's Extra Help application, which also starts a Louisiana MSP application) and says "Apply even if you're not sure you qualify."

**Live site:** https://www.eleos.solutions. Checked at 2:40 PM today. It's redeployed with the latest frontend: state and language pickers, "AI guide · answers any time," no "Pelly," no "Live chat 24/7." **But its chat is not using an AI model.** No backend URL is built into the site, so chat goes to the frontend's own `/api/chat` route. That route is supposed to call gpt-oss-120b through Vercel AI Gateway, but every test reply came back as the hardcoded fallback text from `web/src/lib/answers.ts`, in under half a second. The most likely cause is that the Vercel project's AI Gateway isn't authorized or funded. Until fixed, a judge clicking the link gets keyword answers labeled "AI guide." Fixes: (a) enable AI Gateway billing/credits on Leigh's Vercel project; or (b) deploy the backend and set `NEXT_PUBLIC_API_URL` (but see Section 7: backend mode doesn't yet pass the chosen state's form to the AI).

---

## 6. Architecture (backend verified at `faac1f1`, unchanged since; frontend at `18907be`)

**Repo:** github.com/mjacobsongoodacc/eleos (branch `main`). Two apps:

- **`api/` (backend, Max Jacobson):** Node + TypeScript + Hono, deployable to Vercel.
- **`web/` (frontend, Leigh):** Next.js 16 + TypeScript. Deployed at eleos.solutions.
- **`api/contract/`:** the shared contract: `form-spec.json` (the whole form as data), `spec-types.ts`, `engine.ts` (a generated copy of the server's branching engine), and example API responses. A test fails if the frontend's copy drifts from the backend's, so both sides always agree on what's next and what's complete.

**Backend endpoints (all under `/api`):**

| Endpoint | What it does |
| --- | --- |
| `GET /health` | Status, provider, model, speech-to-text model, mock flag |
| `GET /spec` | The full form spec (fields, branching rules, document pictures, finish screen) |
| `GET /counselors` | Verified counselor contacts |
| `POST /progress` | Takes the user's yes/no answers and finished question ids; returns the next question, completion status, and per-section status. Pure code |
| `POST /chat` | One AI turn about the current question (see Section 8) |
| `POST /transcribe` | Voice: audio file (≤ 4 MB) → masked text via Whisper |
| `POST /filter` | Masks Social Security and Medicare numbers in any text |

**Key backend files:**
- `src/spec/form-1mb.ts`: the form spec. All 60 Louisiana fields with the exact printed wording, page numbers, plain-language explanation, tips, branching conditions, sensitivity flags, citations to the LDH Eligibility Manual, and which pictures go with each field.
- `src/spec/engine.ts`: branching and completion. A field shows only if its condition passes (e.g., spouse questions only if married and living together); next = first visible unfinished field; complete = every visible required field done.
- `src/privacy/filter.ts`: masking of Social Security and Medicare numbers.
- `src/chat/` (`prompt.ts`, `tools.ts`, `handler.ts`): the AI layer.
- `src/model/client.ts`: one OpenAI-compatible client. Switching providers (Groq, a self-hosted vLLM or Ollama server, Together, OpenRouter) is a config change, no code change.

**Storage:** there is no database and no user accounts. Progress (yes/no answers plus a list of finished question ids, never the answers written on the form) lives only in the browser's local storage. Chat history lives in memory and disappears on reload. Server logs record only error name/status/code, never message content.

**Deployment status:** the frontend is live at eleos.solutions but its AI isn't working (Section 5). **The backend is not deployed**; it runs on Max Jacobson's Mac with the live model. **Two AI paths exist:** Max's backend (Louisiana; full validation and server-side masking) and the frontend's own `/api/chat` route (same open model, gpt-oss-120b, through Vercel AI Gateway; used for other states and whenever no backend URL is set; browser-side masking and a prompt with the same no-eligibility rules, but no tool validation). If the model fails, the frontend falls back to fixed keyword answers.

---

## 7. Multi-state support (verified in code, commits `512acb6`, `496c887`, `18907be`, Mon 12:45–1:32 PM)

**Three tiers:**

| Tier | States | What the user gets |
| --- | --- | --- |
| Full guided walkthrough | **Louisiana** | The hand-checked 60-question guide: branching, highlighted form boxes, sample documents, Finish screen (everything in Sections 5, 6, 8, 9) |
| The state's own official application | **13 states + DC**: DC, Georgia, Indiana, Kansas, Kentucky, Nebraska, Nevada, New Jersey, New Mexico, New York, South Dakota, Utah, Washington, Wisconsin | The state's real PDF, saved from its official website, with source URL, form number and revision shown. 6 of these (NE, NV, NM, UT, WA, WI) are the state's general Medicaid application, which also covers the savings programs; the app labels them that way |
| Practice form | **The other 36 states** | CMS's federal **model Medicare Savings Program application**, and the app says plainly that it's a practice form because that state's own application isn't built in |

**Every state + DC (51 total)** gets its own Medicaid office name, phone number and website, taken from Medicaid.gov's "Where can people get help with Medicaid & CHIP?" (checked Oct 26), plus the national helpers: shiphelp.org (free SHIP counseling in every state), 1-800-MEDICARE (1-800-633-4227, TTY 1-877-486-2048) and Social Security (1-800-772-1213).

**What works on every state's form (tiers 2 and 3):**
- **Tap any word or line** on the form to get a plain-language explanation. Explanations come from a library of **32 common MSP application topics** (Social Security number, Medicare number, income, bank accounts, spouse, etc.), matched to the form's own wording. A script (`web/scripts/audit-labels.mts`) ran every line of every saved form through the matcher so each match could be checked by eye.
- Glossary highlights, highlight-to-ask, read aloud, and the chat guide.
- **The chat knows which form is open and which line was tapped** (the tapped text is masked before sending). The AI is told not to use Louisiana's section numbers, to explain from the words on the user's form, to point to that state's Medicaid office and free counselors, and never to state that state's rules or limits ("your state's office decides").
- **"Open my own form (PDF)":** a user from any state can open the PDF they were mailed. It's opened in the browser and **never uploaded**; only the line they tap is sent to the guide, masked.
- Sensitive lines (Social Security number, Medicare number) say to write them only on paper.

**Languages (also new):** the language picker searches about 130 languages by English or native name. Five have built-in translations (English, Spanish, Vietnamese, French, Haitian Creole); others translate on the device in Chrome where available, falling back to the AI.

**Guide-only notice:** the opening page and the form page say clearly that the site teaches the form and can't fill it out or send it; the chat says the same.

**Honest limits for the writer:**
- Only Louisiana has hand-checked, field-by-field guidance. For other states, explanations are matched by topic, not written for that exact form. Say "explains any line you tap," not "guides you through every state's form step by step."
- Some saved forms are older revisions (Indiana 2011, Kansas 2013, DC 2018). They're what the states currently post, and the app shows the revision and source. Kansas is labeled "KanCare may have a newer version."
- Other-state chat runs through the frontend's own AI route. Max's backend (with the tool validation and server-side masking in Section 8) handles Louisiana only; in backend mode it doesn't yet receive the other state's form. And as of 2:40 PM the frontend route isn't reaching the model on the live site (Section 5).

**Why it matters for the pitch:** it turns a one-state demo into a national path. Every MSP-eligible person in the U.S. can open the app today, find their own office and free counselor, and get help with the actual form in 14 places. Scaling to full guidance in another state means writing that state's form spec; the engine, privacy filter, AI layer and frontend don't change. Each state sets its own income rules, and that doesn't matter here, **because the app never states eligibility rules in any state.**

**Suggested wording:** "Louisiana has a complete step-by-step guide. In every other state, Eleos shows that state's Medicaid office and free counselors and opens the state's own application (13 states and DC) or the federal model application, where tapping any line explains it in plain language."

---

## 8. The AI layer in detail (verified)

**Models:**
- **Chat:** `openai/gpt-oss-120b`, an open-weight model (Apache 2.0 license), served by Groq with low reasoning effort. Typical reply in 1 to 3 seconds.
- **Speech-to-text:** `whisper-large-v3-turbo` (open-weight, MIT license), also on Groq.
- **Text-to-speech:** the browser's own built-in speech (runs on the device).
- With no API key, the backend runs in mock mode with canned responses so the frontend can be developed without the model.

**What's in the prompt on each turn:** four rules, a "how to help" section that lists the app's real on-screen controls (so it doesn't invent buttons), the current question (exact wording + plain language + tips), the other questions in the current section that apply to this person, the documents for that section, and short verified facts (e.g., "Louisiana does not count your savings for these programs"). **Income limits are never in the prompt**, so the model can't judge eligibility even if asked. Prompt length is held under a 7,000-character test guard.

**Data it's grounded in:** the official Form 1-MB (exact wording, page numbers, branching), Louisiana's Medicaid Eligibility Manual sections H-1100 (QMB), H-1300 (SLMB), H-2000 (QI) and Z-200, Diego's verified research packet, and sample documents with made-up data. **No real applicant data**, ever.

**Tools the model can call, each validated in code:**
- `show_aid`: switch the picture to a specific form box or document line. Code only allows pictures listed on the current question; anything else is rejected.
- `handoff`: open the free-counselor card. The reply itself never names phone numbers; the card shows verified numbers in a fixed order: LaSHIP 1-800-259-5300, then Louisiana Answers 1-877-340-9100, then Louisiana Medicaid 1-888-342-6207.
- If the model writes a tool call as text instead of calling it, code recovers and validates it.

**Code safety nets (in all five built-in languages):**
- If a reply says a picture is on screen but no `show_aid` was called, the server attaches the question's default picture (or removes the sentence).
- If a reply says free help is on screen but no `handoff` was called, the server opens the counselor card.
- If the model returns an empty reply, the server retries; if the model is down, the server answers from the form spec's plain text and offers a counselor, marked `degraded: true` so the UI can say "Answer from the form guide only."

**Languages:** five built-in UI languages (English, Spanish, Vietnamese, French, Haitian Creole), plus model-translated others. Chat replies come back in the person's language, quoting form words in English first so they can match them to the paper form. Spanish uses the formal "usted." Whisper gets a language hint for the five built-in languages.

**What only the AI does (the core of the AI Integration answer):**
1. Answers open-ended questions about the exact question on screen, in the person's own words: "My son sends me $200 a month, does that go here?" "My husband passed in March, do I still fill out the spouse section?"
2. Takes those questions by voice, for people who can't easily read or type.
3. Replies in the person's language.
4. Decides which picture would help and shows it ("Where do I find this?" → the award letter with the before-deductions line highlighted).
5. Recognizes eligibility questions ("Do I qualify?") and hands off to a human counselor instead of guessing.

**What's deliberately *not* AI:** the form logic (which questions apply, what's next, when you're done), the facts, the eligibility rules (absent entirely), the masking of ID numbers. The design principle: **the form logic is code because it has to be correct; the conversation is AI because it has to handle anything.** Today, that conversation is a human counselor's job, and counselor time is limited.

**Be careful with the frontend's offline mode:** if the backend is unreachable, Leigh's frontend can fall back to its own chat route or a small keyword matcher (about 10 patterns). That matcher is a useful *control group* (it shows how little fixed answers cover), but **don't present offline answers as AI** and don't show them in the demo.

---

## 9. Privacy and safety design (verified)

- **The app never asks for a Social Security number, Medicare number, income amount, address or any other answer.** The user writes those on paper. There are no input fields for personal data.
- **Masking, two layers:** the browser masks Social Security and Medicare numbers before a message is sent; the server masks them again before the model sees anything, and masks the model's output too. If someone types `123-45-6789`, their chat bubble shows "[Social Security number removed]" and a friendly note explains why. The number never reaches the AI.
  - Social Security numbers: 3-2-4 with dashes or spaces, 9 digits in a row, and spoken digits in voice transcripts (English, Spanish, French, Haitian Creole, Vietnamese digit words).
  - Medicare numbers: built from CMS's published position rules for the 11-character MBI, with any separators.
  - Leaves phone numbers, dollar amounts, dates and ZIP+4 alone.
  - Known limit: compound number words ("forty-five") in voice aren't caught.
- **Health information:** the form's Section 7 (medical bills) has a yes/no question that controls whether those fields show. That answer is **client-only**: it's stripped before every request, so it never reaches the server. Approved wording: **"The app never asks for health information and never stores it."** (Not "never collects," since a user can type anything in chat.)
- **Account numbers:** the form's asset section tells users not to type account numbers; a bank's name is enough.
- **No eligibility decisions.** No calculator, no income-limit tables, no "you qualify." The prompt doesn't contain income limits. "Do I qualify?" opens the counselor card. The Finish screen says "Apply even if you're not sure you qualify."
- **Sample data only:** every sample document is stamped SAMPLE with made-up data. The sample Medicare number `1EG4-SO5-MK73` deliberately breaks the real format (contains S and O, which CMS never uses), so a real number can't appear.
- **Open-weight models:** a state agency or counseling program can run the same models on its own servers, so applicants' questions never go to an outside AI company and the model version stays fixed for audits. **Today the demo runs on Groq, a third-party provider**, so say "can be self-hosted," not "is self-hosted." Voice audio is sent to Groq for transcription in the current setup. Don't claim Groq retains nothing unless someone has checked Groq's terms.
- **Accessibility:** three text sizes, read-aloud, voice input, large buttons, plain-language copy. A full accessibility audit (WCAG contrast, keyboard navigation, 375px phone width) was **not** completed; don't claim WCAG compliance.

---

## 10. Testing and evidence (what we can honestly claim)

| Evidence | Detail | Status |
| --- | --- | --- |
| Automated backend tests | **120 passing** (verified at `faac1f1`; no backend code has changed since, so this is the final count). Covers branching for all three personas, masking, tool validation, client-only stripping, contract drift, prompt length | Verified |
| Live model tests ("smoke") | 5 live cases against the real model: award-letter picture, SSN masking, income question by voice, eligibility handoff, Spanish. Passed 5/5 on 3 consecutive runs | Verified (Sun) |
| Live voice test | Real Whisper transcription; spoken SSN masked | Verified |
| Lint, typecheck, build | Clean on both apps | Verified 11:35 AM |
| End-to-end browser checks | SSN typed in chat → masked bubble, one privacy note, raw number nowhere on page; Section 6 "Where do I find this?" → award letter with $1,180.00 highlighted | Verified 11:35 AM |
| Three sample personas through every branch | Dorothy (single, Social Security only), Harold & Gloria (married, part-time job), Ray (pension, Medigap, medical bill) | Verified |
| Research verification | Diego checked every claim against official sources (LDH, CMS, SSA): caught **13 errors** in our white paper and a persona placed in the wrong program | Verified |
| Expert conversation | Diego is calling counselors this afternoon and has reached one person so far | **In progress.** Get the person's role, what they said, and one direct quote from Diego. Claim only what was actually said. |
| Real users | None | Don't claim |
| Multi-state form check | Every line of every saved state form run through the topic matcher (`audit-labels.mts`) so matches could be checked by eye | Verified (script exists in repo) |

**One known bug as of 11:35 AM:** after chatting about one question and moving to another, asking "Where do I find this?" could answer about the previous question (the model resolved "this" to the latest chat topic). **The fix did not land** (no backend commits after `faac1f1`). It doesn't affect the written answers. In the video, a page reload between scenes avoids it.

---

## 11. Feasibility facts

**First user:** counselors at LaSHIP (Louisiana's State Health Insurance Assistance Program), Louisiana Answers (the aging and disability resource center) and Councils on Aging, using Eleos with their clients, in person or over the phone. A 74-year-old finding an app on her own is not the first user; she's the beneficiary.

**Payer:** federal MIPPA outreach funding (Medicare Improvements for Patients and Providers Act), extended through 2027 at **$50M a year: $15M each to SHIPs, Area Agencies on Aging and the national benefits center, $5M to ADRCs** (NCOA; amounts confirmed via secondary source; the law is most likely the Consolidated Appropriations Act, 2026). This money exists specifically to help low-income beneficiaries enroll in MSPs and Extra Help. The app is free to the user.

**Cost per guided application (estimate):** about **2 cents**. Basis: Groq's listed rates (about $0.15 per million input tokens and $0.60 per million output for gpt-oss-120b; about $0.04 per hour of audio for Whisper turbo; secondary source, check the Groq console before citing exact prices). Assume ~20 chat turns at ~4,000 input and ~500 output tokens each, plus ~5 minutes of voice: $0.012 + $0.006 + $0.003 ≈ $0.02. Even 5x off, it's under a dime. Label as an estimate. **Put cost in Feasibility, not in the AI answer**; "we used AI because it's cheap" undercuts AI Integration.

**Value per success:** $202.90/month, $2,435/year in Part B premiums alone for each person who enrolls; more for QMB (deductibles, coinsurance), plus automatic Extra Help for drug costs.

**Biggest risk and plan:**
1. *Reach.* The people least likely to enroll are the least likely to find an app. Plan: roll out through counselors and Councils on Aging first; the app extends each counselor's time rather than replacing them.
2. *Wrong guidance.* Plan: code controls the form logic and facts; the model never sees income limits; eligibility questions go to a human; ID numbers are masked; every claim in the spec was verified against official sources.
3. *Forms and rules change.* Plan: the form lives in one spec file per state with citations, so an update is a data change, not a rebuild.

**Scaling:** already started. Louisiana is fully built; all 50 states + DC have their own office contacts; 13 states + DC open their own official application with tap-to-explain help; the rest practice on the federal model form (Section 7). Full step-by-step guidance in a new state = writing that state's form spec, with no change to the engine, AI layer or privacy filter. **Natural rollout:** Louisiana pilot with LaSHIP, then the 13 states + DC whose forms are already in.

---

## 12. Draft answers (edit before use; avoid em dashes, keep 150–250 words)

### Q1. What healthcare problem are you solving, and who is affected?

Every state runs a Medicare Savings Program that pays Medicare premiums for people with low incomes, and the lowest tier also covers deductibles and copays. The 2026 Part B premium alone is $202.90 a month, about $2,435 a year. More than one in three people who qualify aren't enrolled (Urban Institute, 2026), so they keep paying it out of Social Security checks they already live on.

The people affected are low-income Medicare beneficiaries, mostly 65 and older, many living alone, many with low vision, limited English or little experience with computers. Our test case is Dorothy, 74, widowed, in New Orleans, on $1,180 a month from Social Security. Medicare takes $202.90 of that before she sees it.

To get the money back she has to complete Louisiana's BHSF Form 1-MB: five pages, 60 questions, sections that branch for a spouse, a job, other income and medical bills, and terms like "Medicare Claim Number" that don't match what's printed on her card. The form asks for income before deductions, while she only knows what lands in her bank account. Today, the help that gets people through it is a free state counselor answering their questions one by one, and each of those conversations takes a counselor's time.

### Q2. What does the AI do, what data does it use, and what would the product lose without it?

Eleos does the part of a counselor's job a form can't: answering whatever the applicant asks, in their own words, about the exact question in front of them. "My son sends me $200 a month, does that go here?" "My husband passed in March, do I fill out the spouse section?" The AI answers in plain language, by text or voice, in the person's language, picks the picture that helps (the line on her Social Security letter, the box on the form), and recognizes questions like "Do I qualify?" and hands them to a free human counselor instead of guessing.

Models: gpt-oss-120b, an open-weight language model, and Whisper large-v3-turbo for speech, both open models a state agency could host itself. Data: the official Form 1-MB (exact wording, page numbers, branching rules), Louisiana's Medicaid Eligibility Manual, and verified program facts. In the other 50 states and DC, it works from the line the user taps on their own state's form. No user data: Social Security and Medicare numbers are masked before the model sees anything, and income limits are never in its prompt.

We split the work on purpose. Plain code controls which questions apply, what comes next and when the form is done, because that has to be exactly right. The AI handles the conversation, because that has to handle anything. Without the AI, Eleos is a set of tooltips on a form people already aren't finishing: it can't answer an unexpected question, can't listen, and can't speak Vietnamese.

### Q3. Describe what you built.

A working web app [*add "(eleos.solutions)" only if the Section 14 live-AI test passes*] that guides a person through all five pages of Louisiana's Medicare Savings Program application, BHSF Form 1-MB, one question at a time. For each of the form's 60 questions it shows the exact printed wording, a plain-language explanation, the real form page with the answer box highlighted, and a sample document with the matching line highlighted. A chat guide answers questions by text or voice in five built-in languages and reads replies aloud. Yes/no answers change which sections appear, the way the paper form branches. It works for every state: each of the 50 states and DC gets its own Medicaid office and free counselors, and in 13 states plus DC the app opens the state's own official application, where tapping any line explains it in plain language. Everywhere else it opens the federal model application for practice. A person can also open the PDF they were mailed; it stays on their device.

The person writes every answer on paper; there are no fields for personal data. Social Security and Medicare numbers typed or spoken are masked before reaching the AI, health answers never leave the browser, and "Do I qualify?" opens a card with free counselors instead of a guess.

Testing: 120 automated tests; live tests against the real model and speech recognition; three sample applicants (single on Social Security; a married couple with a part-time job; a retiree with a pension and a medical bill) run through every branch of the form. Our researcher checked every rule and statistic against Louisiana Department of Health, CMS and Social Security sources, which caught 13 errors in our own plan before we built it. [*Diego reached at least one person today. Add one sentence: their role, what they said, one short quote. Only what they actually said.*]

### Q4. Who would use this first, who would pay for it, and what is the biggest risk?

First users are the counselors who already help people apply: Louisiana's free Medicare counseling program (LaSHIP), Louisiana Answers and the Councils on Aging. They'd use Eleos with clients in person or over the phone, and send people home with it to finish the form, so one counselor can help more people in the same hours.

It would be paid for by federal MIPPA outreach funding, about $50 million a year through 2027, which already goes to state counseling programs and Area Agencies on Aging for exactly this work: enrolling low-income people in Medicare Savings Programs. It's free to the user. We estimate the AI costs about 2 cents per guided application, against $2,435 a year in premiums for each person who enrolls. Because the models are open, a state or counseling program can host them itself.

The biggest risk is reach: the people least likely to enroll are the least likely to find an app on their own. That's why we start with counselors rather than app stores. The second risk is wrong guidance, and the design handles it: the form logic is code, the AI never sees income limits, eligibility questions go to a person, and every rule we use is cited to the state's own manual. The third risk is scale, and we've started on it: every state's office and counselors are already in, and 13 states plus DC open their own application. Full step-by-step guidance in a new state means writing its form spec, not rebuilding the app.

---

## 13. Wording rules

**Never write:**
- "HIPAA compliant," "secure," "doctor-approved," "clinically validated," "WCAG compliant"
- "never collects data" (say: "never asks for your Social Security or Medicare number" and "never asks for health information and never stores it")
- anything saying or implying someone qualifies, or what the income limits are
- that the guide is a doctor or clinician (the character is named "Dr. Fawn"; in writing, call it "the guide" or "Eleos")
- "self-hosted" as current fact (say "can be self-hosted"; the demo runs on Groq)
- "open models make it free" (cheap small models exist on closed platforms too; say the cost is low and the models can be self-hosted)
- partners, pilots, letters of support, or user results we don't have
- any statistic not in Section 4, and 1-800-259-5301
- that the AI fills out the form (the person writes every answer)
- that Medicaid enrollment is the goal (it's Medicare cost help; Medicaid only administers it)

**Do write:** specific numbers; the name of the form; "the form logic is code, the conversation is AI"; "a counselor is one tap away."

**Max's writing style for these answers:** direct and specific. No em dashes, no "not just X but Y," no "In today's world," no "navigate," no rhetorical-question openers, no stacks of three adjectives, no "incredibly/truly/remarkably."

---

## 14. Confirm before submitting

Resolved from the repo at 2:45 PM: multi-state depth (Section 7), test count (120), the "this" bug (not fixed; video workaround is a reload).

Still open:
1. **Live link, the important one.** As of 2:40 PM the live site's chat returns canned answers, not AI. Leave the link out **unless** someone fixes it and this test passes on eleos.solutions: ask "Explain what a premium is, then say the word BANANA." A real AI reply includes BANANA; the canned fallback doesn't. Then type `123-45-6789` (masked, with a privacy note) and ask "Do I qualify?" (no dollar limits; points to a counselor).
2. **Video:** Ask Leigh whether it was recorded against Max's local backend (real AI) or the live site (canned answers). If the latter, the AI replies in it aren't AI, and it should be re-recorded or at least not described as live AI. Must be 2:00 or less on the player, a file under ~100 MB, uploaded to the form.
3. **Expert conversation:** get the role and one quote from Diego.

## 15. If we make the final (Thursday)

- **Questions we'll definitely get, with 20-second answers ready:** Why does this need AI? (counselor's conversation, not the form) What happens when it's wrong? (code owns the rules; no eligibility; handoff; masking) Who pays? (MIPPA; counselors as first users) Why would a 74-year-old use an app? (she uses it with a counselor or a family member first).
- **Assumptions tested:** frame as "we tested our assumptions about the rules, the form and the AI": 13 research corrections, 120 tests, 3 personas, live model tests. Stronger still: an AI-versus-keyword comparison (the offline matcher answers N of 30 realistic questions vs. the AI's M), and one counselor on record.
- **The $3,000:** have a specific plan (e.g., a two-week pilot with one Council on Aging site, paid user-testing sessions with older adults, a year of hosting and model costs, printed QR flyers for senior centers).
- **Rename consideration:** an AI called "Dr." in a white coat invites a safety-and-oversight question. Either rename to "Fawn" before Thursday or have the answer ready: "It's a friendly guide character, not a clinician; it never gives medical or eligibility advice."
- **Fix before Thursday:** get the AI working on the live site, pass the chosen state's form to the backend in backend mode, land the "this" bug fix, and change the frontend prompt's "You are available 24/7" and "doctor's coat" lines.
- **Judge Harshith Ramesh** sold health-plan tech to Optum. Expect: Could Medicare Advantage or dual-eligible special needs plans pay for this? (Plausible future payer; don't claim interest.)
