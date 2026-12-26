# Moonmoss Garden

A cozy solo tile-laying puzzle with pastel paper-cut art. Plant garden pods, choose homes for visiting critters, and count their hearts at dawn.

Start with the Tutorial to learn the garden, then explore five-night Quiet Hollow and its choice of deals. Quiet Hollow's sky travels from dusk through moonlight to a warm dawn.

- **Design:** [docs/design.md](docs/design.md) has the rules as built for milestone 0.1. The full proposal (cast, campaign, art, stack and platform choices) is the Moonmoss Garden proposal page in Claude.
- **Process:** [docs/process.md](docs/process.md) describes the project workflow.
- **Plan:** milestone **0.1 One island** is laid out as issues. Start from the tracking issue, #16.

## Run it

Needs Node 22.12 or newer.

```
npm install
npm run dev
```

Then open http://localhost:5175.

```
npm run verify     # tests, build, and dependency audit
npm test           # vitest: rules
npm run typecheck  # app, plus src/rules on its own with no DOM
npm run build      # typecheck + production build into dist/
```

`npm install` automatically configures `.githooks` when no hook path is configured. If you use a custom `core.hooksPath`, integrate `.githooks/pre-push` into your own hooks or run `npm run verify` before pushing.

## Layout

| Folder | What lives there |
|---|---|
| `src/rules/` | Pure TypeScript rules: island, pods, critters, settling, preview, scoring, seeded random numbers. No DOM, no Pixi. Typechecked alone by `tsconfig.rules.json`. |
| `src/game/` | PixiJS 8 board, paper layers, critter animation. |
| `src/ui/` | HTML overlay: top bar, dawn tally, menus. |
| `tests/` | Vitest. Rules tests first; the game layer stays thin. |

## Stack

PixiJS 8, TypeScript and Vite, the same toolchain as Starfin Salvage. Menus are HTML over the canvas. Web first as an installable PWA later; platform calls (saves, fullscreen) stay behind small interfaces so a desktop wrap is easy.

Moonmoss Garden is an original design.

For issue #8 real-phone acceptance, run `npm run dev -- --host 0.0.0.0 --port 4173` and open `http://<computer-local-IP>:4173/?debug=1&board=critters&perf=1` on a phone on the same network. Watch the swaying board for about 30 seconds and check for smooth motion, readable tokens and badges, clipping, and dropped frames. The approximate live FPS readout updates once per second; report its stable and lowest observed values, device model, OS, browser and version, orientation, and any visible stutter. Use browser performance tools to confirm the measurement when available. Headless test artifacts are not physical-phone measurements; #8 cannot close until actual phone 60fps is confirmed.
