# Moonmoss Garden

A cozy solo tile-laying puzzle with pastel paper-cut art. Plant garden pods, choose homes for visiting critters, and count their hearts at dawn.

**Version 0.1.0** is the first release, for desktop browsers. The size picker is available on `develop`. Progress is not saved between page loads. See the [release notes](CHANGELOG.md).

Start with the fixed Tutorial, or choose Small (4 visitors), Medium (6), or Large (8). Each new garden has a fresh seed and a sky that travels from dusk through moonlight to dawn.

- **Design:** [docs/design.md](docs/design.md) preserves the historical 0.1 design. Current rules are below. The full proposal (cast, campaign, art, stack and platform choices) is the Moonmoss Garden proposal page in Claude.
- **Process:** [docs/process.md](docs/process.md) describes the project workflow.
- **Plan:** milestone **0.1 One island** is laid out as issues. Start from the tracking issue, #16.

## How to play

Choose a pod from the drift and place it on empty hexes touching the planted garden. Rotate with the Rotate button, R, or right-click. Hover to preview and click to plant. On the board, arrow keys move the aim and Enter or Space plants. Three pods are offered. Planting draws one replacement immediately. One visitor arrives at Nightfall. Undo restores the previous board and offers before Nightfall. Skip animations is available in the drift controls.

The three-night Tutorial settles each visitor automatically in its best eligible home. In Small, Medium, and Large gardens, pods can cover two or three hexes. After planting, choose an eligible home for the visitor before Nightfall. Residents stay put, and their hearts change with the garden.

Click a settled visitor, or Tab to it and press Enter or Space, to see its preferences, what gives or costs it hearts, and what could still change. Small hearts mark the tiles involved. You can keep aiming to compare a placement with the current score. Click again, click elsewhere, or press Escape to close. At dawn, close the results first to explore the finished garden.

If no pod fits in any rotation, the tray disables the pods and Rotate. Pick a hex with a glowing gold outline or a home in the list, then press Nightfall. Whether you planted or no pod fit, a visitor with no eligible home floats away when you press Nightfall.

At dawn, hearts and the largest moss patch contribute points, with a full-moon bonus when every visitor has a heart. Random gardens have certified star targets and require all but one hex planted for the third star. Tutorial has no fill requirement. At dawn, Same garden replays the original seed, draws, visitors and targets. New garden starts the same size with a fresh seed. Tutorial offers Restart. Garden picker returns to the choices. The seed is inside How to play. URLs never override it. No progress or seed is stored.

## Garden generation

The picker calls `generateGarden(size, seed: number)` in `src/content/certified-garden.ts`.
Small has 11 hexes and 4 nights, Medium 16 and 6, and Large 21 and 8, including
the mooring stone. Each new start uses a fresh unsigned crypto seed. Same garden
retains the original content and seed, including draws, visitor order and targets.

The API returns `{ island, seed, size, route, score, attempts, fallback }`. Its
certificate uses the real rules to house every visitor, fill all but one hex and
reach three stars. Route steps are `{ slot, anchor, direction, home }`: start
`newGame(island, seed)`, plant `state.drift.pods[slot]`, then pass `home` to
`endEvening`. Full Moon is pursued but not required. The UI uses only island and
seed; certificates and generation diagnostics are never displayed.

Seeded candidates reuse the twelve-pod catalogue with bounded repeats and bounded
search. Ordered draws prevent a second shuffle; only tonight's visitor is revealed.
Replay-tested fallback content bounds unsuccessful retries. Candidate generation
alone (`generateGardenCandidate`) does not certify solvability or star targets.
Small replay checks run with `npm test`; a wider deterministic replay and timing
report is available with:

```
GARDEN_SIM_SEEDS=3000 npx vitest run tests/certified-garden-simulation.test.ts
```

## Run it

Needs Node 22.12 or newer.

```
npm install
npm run dev
```

Then open http://localhost:5175.

Install browser binaries before running visual tests or verify:

```
npx playwright install chromium webkit
```

```
npm run verify     # unit and visual tests, build, and dependency audit
npm test           # Vitest unit and game tests
npm run typecheck  # app, plus src/rules on its own with no DOM
npm run build      # typecheck + production build into dist/
npm run test:visual # Playwright browser tests
```

`npm install` automatically configures `.githooks` when no hook path is configured. If you use a custom `core.hooksPath`, integrate `.githooks/pre-push` into your own hooks or run `npm run verify` before pushing.

## Layout

| Folder | What lives there |
|---|---|
| `src/rules/` | Pure TypeScript rules: island, pods, critters, settling, preview, scoring, seeded random numbers. No DOM, no Pixi. Typechecked alone by `tsconfig.rules.json`. |
| `src/game/` | PixiJS 8 board, paper layers, critter animation. |
| `src/content/` | Tutorial, pod catalogue and certified garden generation. |
| `tests/` | Unit tests, historical content certificates, and Playwright visual tests. |

## Stack

PixiJS 8, TypeScript and Vite, the same toolchain as Starfin Salvage. Menus are HTML over the canvas. Web first as an installable PWA later; platform calls (saves, fullscreen) stay behind small interfaces so a desktop wrap is easy.

Moonmoss Garden is an original design.

Issue #8 retains a [deferred phone performance check](docs/decisions.md#deferred-phone-performance-check). The current support and test matrix cover desktop browsers.
