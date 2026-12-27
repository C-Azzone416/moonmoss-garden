# Moonmoss Garden

A cozy solo tile-laying puzzle with pastel paper-cut art. Plant garden pods, choose homes for visiting critters, and count their hearts at dawn.

**Version 0.1.0** is the first release, for desktop browsers. Progress is not saved between page loads. See the [release notes](CHANGELOG.md).

Start with the fixed Tutorial, or choose Small (4 visitors), Medium (6), or Large (8). Each new garden has a fresh seed and a sky that travels from dusk through moonlight to dawn.

- **Design:** [docs/design.md](docs/design.md) preserves the historical 0.1 design. Current rules are below. The full proposal (cast, campaign, art, stack and platform choices) is the Moonmoss Garden proposal page in Claude.
- **Process:** [docs/process.md](docs/process.md) describes the project workflow.
- **Plan:** milestone **0.1 One island** is laid out as issues. Start from the tracking issue, #16.

## How to play

Choose a pod from the drift and place it on empty hexes touching the planted garden. Rotate with the Rotate button, R, or right-click. Hover to preview and click to plant. On the board, arrow keys move the aim and Enter or Space plants. Undo lets you try again before Nightfall. Skip animations is available in the drift controls.

The three-night Tutorial settles each visitor automatically in its best eligible home. In Small, Medium, and Large gardens, pods can cover two or three hexes. After planting, choose an eligible home for the visitor before Nightfall. A visitor with no eligible home floats away. If no offered pod fits, the night still proceeds. Residents stay put, and their hearts change with the garden.

At dawn, hearts and the largest moss patch contribute points, with a full-moon bonus when every visitor has a heart. Each garden has certified star targets and requires all but one hex planted for the third star. At dawn, Same garden replays the original seed, draws, visitors and targets; New garden starts the same size with a fresh seed. Tutorial offers Restart. Garden picker returns to the choices. The seed is inside How to play; URLs never override it. No progress or seed is stored.

## Garden generation

The pure `generateGardenCandidate(size, seed, attempt = 0)` API in `src/content/random-garden.ts`
provides Small (11 hexes / 4 nights), Medium (16 / 6), and Large (21 / 8) candidates,
including the mooring stone. Their fill requirement is all but one hex. These are candidates
only: the size picker uses the certified API below for solvability and verified targets.

Candidates reuse the shared twelve-pod catalogue, with replacement and bounded repeats.
The `pods` array is the opening three followed by chronological replacement draws. Pass the
candidate to `newGame`, then reuse `plantEvening`, `undo`, `endEvening`, and `dawnScore`.
`drawMode: 'ordered'` prevents a second shuffle; `visitorPreview: 'tonight'` reveals only the
current visitor. After planting, one replacement is drawn immediately, keeping three offers visible before Nightfall. There is no future visitor lineup or pod forecast. Defaults retain the existing seeded bag and three-visitor preview. Replaying
or undoing keeps the same draw stream even when choosing a different offer. Attempt salts let
the solver retry deterministically; provisional star targets must be replaced by verified
route scores before offering these gardens to players.

## Certified random gardens

`generateGarden(size, seed: number)` in `src/content/certified-garden.ts` returns
`{ island, seed, size, route, score, attempts, fallback }`. Each route step has
`{ slot, anchor, direction, home }`: start `newGame(island, seed)`, plant the exact
pod at `state.drift.pods[slot]`, then pass `home` to `endEvening`. Survivors keep
their order. The certificate places one pod each night, houses every visitor,
leaves at most one empty hex, and reaches three stars through the real rules.
Targets are derived from the demonstrated dawn score, with a modest allowance
for alternate choices. Large searches aim for at least 20 reachable points, with
the third target one point below the witness. Full Moon is pursued through home selection but is not
a requirement. The UI consumes only the island and seed; routes and generation diagnostics are never displayed.

Generation tries at most 24 seeded candidates, each with at most 28 real-rule
placement evaluations, pruned by cached geometry tilings and eligible terrains. Fixed replay-tested fallback content bounds unsuccessful
retries. `attempts` and `fallback` report which path produced the result.
Small deterministic replay checks run with `npm test`. For a wider independent
replay, determinism, timing, fill, target, draw, and visitor distribution report:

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
