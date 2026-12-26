# Decisions

- Keep `IslandShape` geometry-only. A required `GardenIsland` composes the shape with an immutable visitor order and finite pod bag, so a game cannot be initialized without its content.
- First playable v1 is desktop-browser only. Phone/touch layouts, phone Playwright projects and performance checks are deferred; the scripted playthrough runs at 1280×720 and 2722×1534 desktop. Existing phone CSS may remain but is not maintained for v1.
- First playable Level 1 is radius 2 (19 hexes), seed 3, stars [2, 4, 6]. An exhaustive oracle over all 1,910,304 complete sequences found an exact maximum of 9 (3 hearts + moss 2 + Full Moon 4), with 102,768 sequences at 3 stars. Seed 2026 never dealt Still Water, so Nib could never earn a heart and the maximum was 6 at both radius 3 and radius 2. Radius 2 enlarges the critter tokens with no loss of reachability. `tests/first-playable-route.test.ts` pins the best route and a policy that only follows the in-game preview, which also reaches 3 stars.

## Deferred phone performance check

Issue #8 tracks the physical-phone check for a future mobile milestone. When it resumes, run `npm run dev -- --host 0.0.0.0 --port 4173` on the local test computer. On a phone on the same network, open `http://<computer-local-IP>:4173/?debug=1&board=critters&perf=1`.

Watch the swaying board for about 30 seconds. Check token and badge readability, clipping and visible stutter. Record the approximate stable and lowest frame rates alongside the device model, OS, browser version and orientation. Use browser performance tools to corroborate the one-second FPS readout when available. The issue's 60 fps check requires a physical phone run.
