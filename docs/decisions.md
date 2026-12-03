# Decisions

- Keep `IslandShape` geometry-only. A required `GardenIsland` composes the shape with an immutable visitor order and finite pod bag, so a game cannot be initialized without its content.
- First playable v1 is desktop-browser only. Phone/touch layouts, phone Playwright projects and performance checks are deferred; the scripted playthrough runs at 1280×720 and 2722×1534 desktop. Existing phone CSS may remain but is not maintained for v1.
- First playable star targets are provisional [2, 4, 6]: a bounded sample of ~570k completions with seed 2026 never exceeded a total of 6. Balance tuning (including Full Moon reachability) is deferred.
