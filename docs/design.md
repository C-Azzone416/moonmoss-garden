# Moonmoss Garden: rules for 0.1

**Historical design:** This document records the 0.1 proposal and does not describe all current behavior. See the [README](../README.md#how-to-play) for current controls and rules, and the [live content](../src/content/quiet-hollow-v7.ts) and [rules](../src/rules/) for current behavior.

The spec the milestone 0.1 issues build against. It covers only what 0.1 needs. Lines marked **default** are calls the proposal left open; change them freely, and update this file when you do.

## What 0.1 proves

That watching critters choose is fun and readable. One island, four critters, placeholder art.

## Board

- Hexes in axial coordinates `(q, r)`. Pointy-top.
- An island is a hand-made set of about 22 hexes with one **mooring stone** in the middle. The mooring stone is planted from the start as stone terrain.
- A hex is **planted** once a pod half sits on it. Unplanted hexes are **wild**. A planted hex with no critter on it is **open**.
- A hex is on the **edge** if any of its six neighbours is off the island.
- Islands are drawn as text maps (`parseIslandMap` in `src/rules/island.ts`), and the mooring stone always sits at `(0, 0)`, so "nearest the mooring stone" is plain hex distance from the origin.
- A **patch** is a connected group of planted hexes of one terrain.

## Pods and the drift

- Terrain: moss, pond, moonflower, stone. Some pod halves also carry a **wind chime**.
- A pod is two joined hexes. It can be rotated to any of the six directions.
- A pod is placed on two wild hexes, with at least one of them next to a planted hex (the mooring stone counts).
- The **drift** shows three pods. Take one, the other two slide along, and a new one floats in from the island's seeded pod bag.
- **Default:** 0.1's pod bag uses moss, pond and moonflower. Stone stays in the model for later critters.
- **Default:** if no pod can be placed anywhere, that night has no planting and the visitor still arrives. Island shapes are tuned so this shouldn't happen.

## Nights

A garden is 9 nights. Each night:

1. **Dusk.** Show tonight's visitor, the next two, and the drift.
2. **Evening.** Place one pod. Hearts preview live while you hover. Undo is free until you end the evening.
3. **Nightfall.** The visitor settles (below).
4. **Midnight.** Hearts are recomputed for every critter. Hearts are always a function of the board, so neighbours' reactions need no special rule.

**Default:** one visitor per night in 0.1, so 9 visitors. The visitor order is fixed per island and fully visible three nights ahead.

## Settling

- A visitor moves to the open hex, on a terrain it accepts, where it would have the most hearts right now (counting the board as it will be with the visitor on that hex).
- Ties go to the hex nearest the mooring stone.
- **Default** for remaining ties: the lowest `r`, then the lowest `q`. This only needs to be deterministic and shown correctly in the preview.
- A visitor with no open hex it accepts floats away with 0 hearts. It still counts as a visitor at dawn.
- One critter per hex. Critters never move once settled.

## The four 0.1 critters

Hearts are capped at 0 to 3. "Within 1 hex" means its own hex and its six neighbours (**default**). "Next to" means its six neighbours only.

| Critter | Name | Settles on | Hearts |
|---|---|---|---|
| Roly-poly | Pip | Moss | Size of the moss patch it sits in: 1 heart at 2+ hexes, 2 at 4+, 3 at 6+ |
| Axolotl | Nib | Pond | 1 heart per pond hex next to it |
| Goat kid | Ringo | Any terrain | 1 heart per wind chime within 1 hex |
| Tortoise | Pebble | Moss or moonflower | Starts at 3. Loses 1 per critter next to it and 1 per chime within 1 hex |

A moss patch is a connected group of planted moss hexes.

## Dawn

- **Hearts:** 1 point each, across every critter.
- **Quilt:** 1 point per hex in the largest moss patch.
- **Full moon:** +4 if every visitor has at least 1 heart.
- Each island sets three star targets.

## Preview

`preview(state, move)` must tell the player, before they commit: where tonight's visitor would settle (or that it would float away), its hearts there, every resident's heart change, and the score change. It must always agree with what nightfall then does. If playtests still feel out of the player's hands, the fallback is that the visitor offers its top two spots and the player picks.

## Not in 0.1

Capybara, pangolin, snail, ducklings, moonbeams, the Moon Calendar, saves, Daily Island, Critter Journal, final art, sound, PWA install.
