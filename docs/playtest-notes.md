# Playtest notes

Running log of player feedback. Numbered, newest last.

## #1 — 2026-12-02 — first impression of the plain URL

- **Quote:** “something is here but who knows what”
- **Observed:** On develop `d23359f`, the plain dev URL (about 2722×1534) rendered the board-only demo: a small, unlabeled island with no title, goal, pod tray, night counter, controls, legend, or first-action guidance.
- **Screenshot:** `/Users/cazzone/.clubhouse/dispatcher-chat/playtest/moonmoss-first-impression.png` (user-supplied, not committed).
- **Recommendation:** Open the real playable evening flow on the plain URL, with a minimal first-run layer (title, goal, night counter, terrain legend, first-action hint) and a board scaled to the screen. Keep demo routes behind explicit query params.
- **Status:** Addressed by issue #50. `/` now starts the real evening flow in dev and production builds; `?debug=1&board=…` and `?debug=1&evening=<fixture>` remain DEV-only debug routes; plain `?evening=play` no longer auto-starts (it shows Start Garden), `?debug=1&evening=play` does. Awaiting re-playtest.

## #2 — 2026-12-03 — cards stop responding after the first placement

- **Quote:** “after placing the FIRST pod she could not select another to play.”
- **Observed:** After planting the first pod, the three pod cards still looked clickable but did nothing until Nightfall or Undo.
- **Cause:** One pod per night is intentional. `select()` in `evening-controller.ts` ignores selection once `game.history` has a placement, but the tray left the cards visually enabled.
- **Recommendation:** Disable the cards after placement, say why in the live status, make Nightfall the primary next action (and focus it), keep Undo, and re-enable the cards for the next night.
- **Status:** Fixed on this branch for #50; awaiting re-playtest.

## #3 — 2026-12-03 — unclear what to aim for when choosing a pod

- **Quote:** “it's unclear which habitat types to focus on. There's no guidance on what the critters like or which tiles to place where.”
- **Observed:** The goal line said critters settle, but nothing said what each critter likes, so pod choices felt arbitrary.
- **Recommendation:** Show a compact, rules-accurate critter cue in the shell, and a short derived "Helps …" cue on each pod, without implying a score before placement.
- **Status:** Added on this branch for #50 (shell cue plus per-pod "Helps" text); awaiting re-playtest.

## #4 — 2026-12-03 — no Nightfall button on the running build

- **Quote:** “I don't even see a nightfall button”.
- **Observed:** The user ran `http://localhost:5175/?evening=play` on local develop `d23359f` and could not find a Nightfall button. Screenshot: `/Users/cazzone/.clubhouse/dispatcher-chat/playtest/moonmoss-no-nightfall-button.png` (user-supplied, not committed).
- **Cause:** `d23359f` predates PR #51 / `a854d9e`. Its `src/game/drift-tray.ts` `createDriftTray` has no Nightfall button or callback, so the Nightfall advice given earlier was wrong for the running version.
- **Recommendation:** Update to green `a854d9e`, open `?evening=play`, choose and place one pod, then Nightfall appears.
- **Limitation:** `a854d9e` still lacks the #50 plain-route onboarding (title, night counter, habitat guide). Once #50 merges, plain `/` becomes the supported route.
- **Status:** #50 remains the top playtest blocker. It is addressed on the feature branch and awaits final gates and re-playtest.

## #5 — 2026-12-03 — floating island and placement clarity

- **Quote:** “Moonmoss is looking better.” — Caroline
- **Observed:** The thin stray lines make the island look suspended; remove them so it floats.
- **Ideas:** Show valid placement anchors after choosing a pod; add a sky ferry.
- **Decision:** Try subtle dashed anchor guides for the selected pod and its rotation. Defer the charming sky ferry: new vehicle art, staging, and motion risk this quick no-extension pass.
- **Status:** Anchor guide experiment implemented; awaiting playtest. Sky ferry deferred.
