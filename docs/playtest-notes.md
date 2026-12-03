# Playtest notes

Running log of player feedback. Numbered, newest last.

## #1 — 2026-12-02 — first impression of the plain URL

- **Quote:** “something is here but who knows what”
- **Observed:** On develop `d23359f`, the plain dev URL (about 2722×1534) rendered the board-only demo: a small, unlabeled island with no title, goal, pod tray, night counter, controls, legend, or first-action guidance.
- **Screenshot:** `/Users/cazzone/.clubhouse/dispatcher-chat/playtest/moonmoss-first-impression.png` (user-supplied, not committed).
- **Recommendation:** Open the real playable evening flow on the plain URL, with a minimal first-run layer (title, goal, night counter, terrain legend, first-action hint) and a board scaled to the screen. Keep demo routes behind explicit query params.
- **Status:** Addressed by issue #50. `/` now starts the real evening flow in dev and production builds; `?board=…` and `?evening=<fixture>` remain DEV-only debug routes and `?evening=play` is an alias for the default. Awaiting re-playtest.
