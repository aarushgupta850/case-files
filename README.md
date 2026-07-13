# Case Files

A single-file detective mystery game that trains **SAT Reading & Writing**. Every locked lead in a case is an original SAT-style question; crack it to move the story forward. No frameworks, no build step, no external assets — all sound is synthesized with the Web Audio API and all styling is inline. Open `index.html` directly (works over `file://`).

## Design thesis

The story should be good enough that you'd read it anyway. The SAT questions are "locked leads" that gate story progress. Target player: a high-school junior around 630 on R&W aiming for 700+, weakest in **Craft & Structure** and **Standard English Conventions**.

## Play

Open `index.html` in any modern browser.

- **A–D** — select an answer
- **1–4** — cross out / un-cross a choice (Bluebook-style elimination)
- **Enter** — advance once a lead is cracked
- **Esc** — open the evidence board (or close an overlay)

## Modes

- **Full Cases** — two complete 27-lead mysteries in three acts, each ending in an accusation.
- **Focus Mode** — pick one skill, play a 10-lead mini-case.
- **Cold Cases** — every question missed on the first try is saved for review; reopen to close it.
- **Detective's Record** — lifetime per-skill accuracy, streaks, and your next suggested focus.

## Question design

Questions are original, written to the digital SAT specification across College Board's domains
(Craft & Structure, Information & Ideas, Standard English Conventions, Expression of Ideas). Every wrong
answer is tagged with a named trap (Overstatement, Half-Truth, Red Herring, Wrong Question, Reversal) and
carries its own explanation. Choices are Fisher-Yates shuffled at render time so the correct answer is
uniformly distributed across A–D (verified: max deviation 0.57% over 12,000 renders).

## Dev

- `window.__cfSelfTest(n)` in the console renders `n` questions and logs the correct-answer letter distribution.

## Status

Complete. Built in order: **engine → Case 1 → acceptance tests → Case 2 → Focus Mode → polish.**

- **74 original questions**: 27 (The Final Curtain), 27 (The Cartographer), 20 Focus-pool.
- Two full cases with false trails, mid-act twists, evidence boards, and accusation flows.
- Focus Mode (per-skill 10-lead mini-cases), Cold Cases with a closed archive, Detective's Record with a trend sparkline.
- Verified headlessly: `test/` runs 14 content checks + 46 jsdom integration checks green.

Human pass still recommended for what a headless run can't judge: audio (silent until first interaction, then honoring mute/volume), animation vs. reduced-motion, small-screen layout, and screen-reader output.

## License

MIT
