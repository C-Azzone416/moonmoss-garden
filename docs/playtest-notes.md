# Playtest notes

Running log of player feedback. Numbered, newest last.

## #1 — 2026-12-02 — first impression of the plain URL

- **Quote:** “something is here but who knows what”
- **Observed:** On develop `d23359f`, the plain dev URL (about 2722×1534) rendered the board-only demo: a small, unlabeled island with no title, goal, pod tray, night counter, controls, legend, or first-action guidance.
- **Screenshot:** `/Users/cazzone/.clubhouse/dispatcher-chat/playtest/moonmoss-first-impression.png` (user-supplied, not committed).
- **Recommendation:** Open the real playable evening flow on the plain URL, with a minimal first-run layer (title, goal, night counter, terrain legend, first-action hint) and a board scaled to the screen. Keep demo routes behind explicit query params.
- **Status:** Addressed by issue #50. `/` now starts the real evening flow in dev and production builds; `?board=…` and `?evening=<fixture>` remain DEV-only debug routes and `?evening=play` is an alias for the default. Awaiting re-playtest.

## #2 — 2026-12-03 — cards stop responding after the first placement

- **Quote:** not supplied to the implementer; the playtester reported that pods stopped responding after the first placement. Add the exact wording when available.
- **Observed:** After planting the first pod, the three pod cards still looked clickable but did nothing until Nightfall or Undo.
- **Cause:** One pod per night is intentional. `select()` in `evening-controller.ts` ignores selection once `game.history` has a placement, but the tray left the cards visually enabled.
- **Recommendation:** Disable the cards after placement, say why in the live status, make Nightfall the primary next action (and focus it), keep Undo, and re-enable the cards for the next night.
- **Status:** Fixed on this branch for #50; awaiting re-playtest.

## #3 — 2026-12-03 — unclear what to aim for when choosing a pod

- **Quote:** not supplied to the implementer; the playtester asked what they were supposed to aim for. Add the exact wording when available.
- **Observed:** The goal line said critters settle, but nothing said what each critter likes, so pod choices felt arbitrary.
- **Recommendation:** Show a compact, rules-accurate critter cue in the shell, and a short derived "Helps …" cue on each pod, without implying a score before placement.
- **Status:** Added on this branch for #50 (shell cue plus per-pod "Helps" text); awaiting re-playtest.
