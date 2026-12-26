# Pre-v7 Quiet Hollow static deal certificates

All deals use the exact baseline 14-hex `quiet-hollow` shape, mooring, five nights,
visitor identities, pod halves and star targets `[10, 15, 19]`. Original is first
and retains the exact original island object and seed. Seeds plus the authored
bag order determine all offers and replacements; no random deal selection is added.

| ID | Label | Seed | Night 1 → 5 | Maximum |
| --- | --- | --- | --- | --- |
| `original` | Original | 3 | Nib, Pebble, Ringo, Pip, Ripple | 20 |
| `chime-first` | Chime & Quiet | 11 | Ringo, Nib, Pip, Ripple, Pebble | 19 |
| `moss-first` | Moss & Moonwater | 23 | Pip, Nib, Ringo, Ripple, Pebble | 19 |

Each maximum is proved by an inventory upper bound that is met by the real legal
route below. The bounded beam search only discovered witnesses; its search result
is not used as a global optimality claim. CI replays static routes and evaluates
56 inventories per bag, with no solver or expensive search.

Coordinates are axial `(q,r)` and directions are the unchanged rules directions.
Each line is one night, followed by its arriving visitor. All routes reach Dawn,
plant five pods (11 occupied hexes including the mooring), settle all five visitors,
and earn the four-point Full Moon bonus.

## Original, seed 3

| Night / visitor | Pod ID | Anchor | Direction |
| --- | --- | --- | --- |
| 1 / Nib | `still-water` | (0,-2) | 5 |
| 2 / Pebble | `moss-bank` | (1,-2) | 0 |
| 3 / Ringo | `chiming-flowers` | (-2,1) | 0 |
| 4 / Pip | `moss-bank-pocket` | (2,-1) | 4 |
| 5 / Ripple | `still-water-ripple` | (-1,-1) | 5 |

Chosen inventory: 4 pond, 4 moss, 2 moonflower; 1 chime. Resident hearts in arrival
order: `[3,3,1,2,3]`. Dawn: 12 hearts + 4 Quilt + 4 Full Moon = **20**, three stars.

## Chime & Quiet, seed 11

| Night / visitor | Pod ID | Anchor | Direction |
| --- | --- | --- | --- |
| 1 / Ringo | `chiming-flowers` | (0,-2) | 5 |
| 2 / Nib | `still-water` | (1,-2) | 0 |
| 3 / Pip | `moss-bank` | (1,0) | 4 |
| 4 / Ripple | `pond-bank` | (1,-1) | 0 |
| 5 / Pebble | `moss-bank-pocket` | (-1,0) | 5 |

Opening offers: chime, water, stone. Choosing chime earns Ringo a heart now;
water at the same legal opening prepares two ponds for tomorrow's Nib but gives
Ringo zero. The route keeps the lower-left moss pocket quiet for late Pebble.
The mixed pond bank raises both axolotls to two hearts and joins the moss quilt.

Chosen inventory: 3 pond, 5 moss, 2 moonflower; 1 chime. Resident hearts in arrival
order: `[1,2,2,2,3]`. Dawn: 10 hearts + 5 Quilt + 4 Full Moon = **19**, three stars.

## Moss & Moonwater, seed 23

| Night / visitor | Pod ID | Anchor | Direction |
| --- | --- | --- | --- |
| 1 / Pip | `moss-bank` | (0,-2) | 5 |
| 2 / Nib | `still-water` | (1,-2) | 0 |
| 3 / Ringo | `chiming-flowers` | (-1,-1) | 4 |
| 4 / Ripple | `moss-bank-pocket` | (1,-1) | 0 |
| 5 / Pebble | `moss-bank-meadow` | (-1,0) | 4 |

Opening offers: moss, mixed pond, stone. The route grows Pip's first moss patch
through two late pure-moss pods; the mixed pond offer remains available. One
Still Water supports both axolotls at one heart, preserving room for a six-hex
quilt and a quiet late Pebble at (-2,1).

Chosen inventory: 2 pond, 6 moss, 2 moonflower; 1 chime. Resident hearts in arrival
order: `[3,1,1,1,3]`. Dawn: 9 hearts + 6 Quilt + 4 Full Moon = **19**, three stars.

## Proof scope

For every five-pod inventory, let `p`, `m`, `c` count its pond, moss and chime
hexes. An upper bound on hearts is

`2*min(3,max(0,p-1)) + 3 + min(3,c) + min(3,floor(m/2))`.

The terms bound the two axolotls, Pebble, Ringo and Pip. Quilt is at most `m`.
Full Moon is at most four, and is impossible unless `p>=2`, `m>=2`, `c>=1`.
This deliberately ignores offer timing, geometry, settlement ties and crowding,
so it cannot exclude any legal route. Exhausting all `choose(8,5)=56` inventories
produces bounds 20, 19, 19 respectively. The legal replays meet them exactly.

The original exhaustive occupancy-prefix proof in `tests/quiet-hollow.test.ts`
checks all reachable occupancies through night five and cross-checks the real
placement rules. The catalog tests assert that every deal shares the exact same
shape object, night count and two-hex pod meanings, so the same no-softlock proof
covers all three deals without repeating the occupancy search.

`quiet-hollow-deals.ts` pins every authored bag, route, before/after offer order,
preview, live-heart sequence, Quilt size, final resident coordinate and score.
It is a static certificate checked against the real production rules.
