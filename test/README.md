# Case Files — acceptance tests

Headless verification for the single-file game in `../index.html`. Nothing here ships with the
game; the game itself has zero dependencies. These scripts exist to prove the acceptance criteria.

## Run

```bash
cd test
npm install      # pulls jsdom (dev-only)
npm test         # runs content.js then integration.js
```

## What they check

**`content.js`** loads the game's data/logic under a tiny DOM shim:
- every question is structurally valid (4 choices, exactly one correct, each distractor trap-tagged with an explanation, a clue, item text within spec, no duplicate choices);
- Case 1 domain weighting (~50% Craft & Structure, ~35% Conventions) and difficulty curve (easy→medium→hard);
- 2–3 data-table (Command of Evidence) questions exist;
- Fisher-Yates keeps the correct answer uniform across A–D over 12,000 renders;
- a 10-question spot-check printing each correct answer against its own passage.

**`integration.js`** drives the real DOM in jsdom:
- onboarding → menu; case intro with pacing toggles; Exam Pace clock;
- a full playthrough: strike-through, hint elimination, wrong answer with named-trap feedback, right answer cracking a lead, advancing;
- keyboard answering (A–D) and striking (1–4);
- cold cases populate on a miss and list for reopen;
- resume with the "Previously on…" recap;
- corrupted-save recovery (no crash, falls back to a usable screen);
- settings persistence and the type-RESET safeguard;
- the full accusation sequence: wrong charge → dismissed with specific reasoning → board → correct charge → solved report with per-skill and pace stats;
- no uncaught runtime errors.

You still want a human pass for the things a headless run can't judge: audio (it should be silent until first interaction, then respect mute/volume), animations vs. reduced-motion, and screen-reader output.
