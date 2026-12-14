# Brief: write the Eleos demo video script (2:00 hard cap)

You're writing the script and shot list for a screen-recorded demo video of Eleos, our entry in Tulane's Freeman AI Innovation Challenge (AI in healthcare). The video is a **required** part of the submission, due Monday Oct 26 at 5:00 PM CT. **It must be 2:00 or shorter.** Aim for 1:50 so we have slack.

## What Eleos is
A web app that sits next to Louisiana's paper Medicare Savings Program application (BHSF Form 1-MB) and coaches an older adult through it one question at a time, by text or voice. For each question it explains what the form is asking in plain language. It then shows a picture with the spot highlighted: where the answer goes on the form, and where to find it on their own paperwork (Medicare card, Social Security award letter, bank statement). The person writes every answer on the paper form themselves.

## Who's watching and how they score
Judges watch this to score **Build Evidence** ("something that actually runs, shown in your demo"). It counts double. They'll also have the video in mind when scoring:
- **AI integration** (double): what the AI does, what data it uses, why the product fails without it.
- **Healthcare problem:** a real problem and a clearly identified group of people.
- **Feasibility** (double): a believable first user and payer.

Every scene has to show the real app doing something, not slides about it. Spend about 75% of the runtime on the live app.

## Required beats, in this order (rough times)
1. **0:00–0:15, the problem.** Dorothy Sample, 74, widowed, lives alone in New Orleans on $1,180 a month from Social Security. Medicare takes $202.90 a month out of that for Part B. A state program can pay that premium, but more than one in three eligible people never enroll, and the application is a 5-page paper form. Show the real form pages briefly.
2. **0:15–0:25, what Eleos does.** Open the Welcome screen. One line: it walks you through the paper form one question at a time, and you write every answer yourself.
3. **0:25–0:45, privacy.** On the Social Security number field, type `123-45-6789` in the chat. On screen, the number is removed and a friendly privacy note appears. Narration: the app never asks for your Social Security or Medicare number, and if you type one, it's removed before it reaches the AI.
4. **0:45–1:05, the AI.** Go to Section 6, "How much are they paid?", and ask "Where do I find this?" The sample award letter appears with the $1,180.00 line highlighted, plus a plain-language explanation. Narration: this is where the AI earns its place. A form or an FAQ can't answer open questions in your own words about the exact line you're stuck on.
5. **1:05–1:20, voice and language.** Tap the mic and ask "What counts as income?" Show the reply being read aloud. If there's time, switch to Spanish for about 5 seconds and ask one question. Narration: built for people with low vision or who don't read English well.
6. **1:20–1:35, safety.** Ask "Do I qualify?" The app doesn't guess. It opens the free-counselor card with LaSHIP (Louisiana's free Medicare counseling line) at the top. Narration: Eleos never decides eligibility. Louisiana does, and real counselors are one tap away.
7. **1:35–1:55, finish and real-world use.** Show the Finish screen with the ways to apply. Then a closing line on who uses it first: counselors at LaSHIP and Louisiana's Councils on Aging, using it with clients. It's paid for by the federal Medicare outreach grants that already fund that work.
8. **End card (about 3 seconds):** "Eleos" plus the team names: Diego, Leigh, Max Jacobson, Max Mansourian. Include the demo link if we have one.

## Facts you may use (verified, don't change them)
- Part B premium in 2026: $202.90 a month (CMS).
- More than one in three people eligible for Medicare Savings Programs aren't enrolled (Urban Institute, 2026).
- The form: Louisiana BHSF Form 1-MB, 5 pages.
- Free counseling: LaSHIP, 1-800-259-5300.
- How it works under the hood (one sentence at most, optional): an open-weight AI model (gpt-oss-120b) and Whisper speech-to-text, grounded in the form itself and Louisiana's Medicaid eligibility manual, with no personal data stored.

## Don't
- **Don't** have Eleos say, or the narration imply, that anyone qualifies or what the income limits are.
- **Don't** say "HIPAA compliant," "secure," "never collects data," or "doctor-approved." Say exactly: "never asks for your Social Security or Medicare number" and "never asks for health information and never stores it."
- **Don't** call the guide a doctor. Refer to it as "the guide" or "Eleos."
- **Don't** use any statistic not listed above. No "5 million" and no percentages beyond "more than one in three."
- **Don't** fake or mock up any screen. Every reply shown must come from the real app running against our real backend, not the offline mode. If a reply comes out badly, re-take it. Cutting dead time while the AI is "Thinking…" is fine.
- **Don't** show Gloria's or Ray's pay stub or pension screens unless Max confirms they're fixed.
- **Don't** show any terminal, `.env` file, API key, real browser tabs or bookmarks, or notifications.

## Output I want from you
1. A table with **Time | On screen (exact clicks and typing) | Narration | On-screen caption**, one row per beat.
2. Narration word count. Keep it **at or under 240 words** total, since about a third of the runtime is the app on screen without talking.
3. Captions for every spoken line, so the video works with the sound off and is accessible.
4. A 5-item checklist to run before recording: browser zoom 125% so text is readable, notifications off, signed out of personal accounts, the app pointed at the real backend, and one full dry run.

## Delivery
Record the screen at 1080p and the voiceover separately if possible, then burn in the captions. Upload as an **unlisted** YouTube video, or to Drive with "anyone with the link can view." Then open the link in a private window to make sure it plays without signing in. Total length must show 2:00 or less on the player.
