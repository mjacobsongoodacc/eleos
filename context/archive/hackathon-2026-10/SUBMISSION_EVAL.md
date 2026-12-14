# Submission evaluation vs. official criteria (Mon Oct 26, updated 11:15 AM CT)

Source: FINAL Freeman AI Innovation Challenge Kickoff deck. Closes HANDOFF open item 7 (official criteria).

## Written submission (Qualtrics, due Mon Oct 26, 5:00 PM)
At least two judges score each area 1-4. Weighted max = 28.

| Area | Weight | Judges look for | Now | Reachable by 5 PM |
| --- | --- | --- | --- | --- |
| Healthcare problem | x1 | Real problem, clearly identified group | 3 | 4 |
| AI integration | x2 | Can't deliver value without AI; method and data named | 2 | 3-4 |
| Build evidence | x2 | Something that runs, shown in demo. **Demo link or video of 2 min or less is required.** Checkboxes: working prototype, mockup, tested on real/sample data, spoke with patient/clinician/expert | 1-2 | 4 |
| Feasibility | x2 | Believable first user and payer; plan for the biggest risk | 1-2 | 3 |

## Final pitch (top 5 only, Thu Oct 29, 5 min pitch + 5 min Q&A)
Three judges, 1-4, seven equal criteria: healthcare problem; AI at the core; what you built; assumptions tested; safety and privacy (patient data, bias, clinical oversight, regulatory path); path to real-world use (who adopts, who pays, next steps, how you'd use the $3,000); presentation quality. Harshith Ramesh (Episource co-CEO, sold to Optum 2023; sold to health plans) is a judge and hosts the 12:30 lunch Thursday.

## Repo state (Max's local copy, checked 11:15 AM Mon)
- Local main at f0acfc3 (Sun 17:10). Nothing committed since.
- Done: backend problems 1-4 (d2ba751), usted/retry (661bdf5), frontend problems 1, 2 and 4 (f0acfc3: income limits out of chat context, backend-mode privacy notice, Pelly removed).
- d2ba751 and 661bdf5 are on GitHub (Leigh's 206e4e0 sits on top). Whether f0acfc3 was pushed is unconfirmed.
- Still open: pay stub / pension mock docs (only the award letter is mapped in AidViewer), backend not deployed, accessibility / 375px check.
- Local clone has no remote.origin.fetch refspec, so origin/main is stuck at a46a75f and "ahead" counts are meaningless.

## Gaps, in priority order for today
1. Get the Qualtrics questions and any word limits now; cut the white paper into the four answers.
2. Demo video (2 min or less). Required. Use Dorothy only (Gloria/Ray mock docs still unmapped). The spec's demo flow is 3 min and must be cut.
3. Diego's LaSHIP call (or any SHIP counselor / clinician / social worker) = the "spoke with an expert" checkbox.
4. Feasibility answer: first user, payer, biggest risk + plan. Not written anywhere yet.
5. AI integration answer: lead with what only the model does (open-ended questions about the current field, voice in/out, any language, choosing which document aid to show, recognizing when to hand off), name the models and data, and don't demo the frontend's offline mode.
