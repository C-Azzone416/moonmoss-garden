# Decisions

- Keep `IslandShape` geometry-only. A required `GardenIsland` composes the shape with an immutable visitor order and finite pod bag, so a game cannot be initialized without its content.
