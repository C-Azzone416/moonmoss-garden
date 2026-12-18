# v7 Quiet Hollow browser migration plan (static; no legacy spec edited yet)

Helper: `tests/visual/v7-route.ts` (`plantOffered`, `chooseHome`, `expectHomes`, `driveNight`; radio = `.home-picker input[type=radio][value=hexKey]`, Nightfall = `.home-picker-nightfall`; no-fit night = step without `take`; zero-home night = `{ float: true }`).
Scaffold: `tests/visual/quiet-hollow-v7.spec.ts` (empty route table, nothing invented).

Cross-cutting change in every migrated spec: after planting, the tray `Nightfall` click becomes `chooseHome` + `pickerNightfallPress` (choose islands; the tray Nightfall must not be used). Routes, anchors, turns, homes, previews, totals come from the certificates, replacing `CERTIFICATES`/`l1`/`l2`/hardcoded tuples and `chime-first` deal selection.

| Spec | Contract to preserve | v7 change |
|---|---|---|
| quiet-hollow.spec.ts | fresh-state layout, clues/lineup text, viewport fit, 1280 vs wide, Restart, direct entry/no saved progress, undoDetour (forecast+offers unchanged, Undo restores), per-night preview + rules-disclosure fit, Dawn score sentence/stars/dialog buttons, per-deal complete run + Restart | new copy strings and offers; route + homes via helper; "would settle at" copy becomes chosen-home summary (`chosenSummary`); Tutorial leg only if still shipped |
| dawn-visitor-chime.spec.ts | float (zero-hearts vs floated) reason, zero-star Dawn, close/reopen/keyboard, Garden picker, chime card chip + marker/identity | float = `{float:true}`, zero hearts = explicit home with 0 hearts; keep own pointAt only if not folded into board-point |
| dawn-preview.spec.ts | Dawn projection scores vs actual, before planting and after Undo, 3 cases | cases re-keyed to certified routes with homes; projection numbers from certificates |
| landing.spec.ts | landing prediction (mooring, outside pair, planted key), advice sync through rotation + Undo, valid vs disconnected aim | "predicts landing" becomes chosen-home marker/summary; aim checks unchanged |
| keyboard-zoom.spec.ts | keyboard + pointer mix, zoom, blocked vs fits aim, Dawn total | route/total from certificate; home picked by keyboard (`keyboard:true`) |
| placement-guidance.spec.ts | adjacency/rotation teaching, lone vs good aim | copy only; no Nightfall, aims re-verified against v7 shape |
| board / evening-session / nightfall-* / settle-evidence / first-run* | classic evidence, not Quiet-Hollow-route dependent | untouched (out of scope); recheck only if copy base changes shared strings |

Out of scope: held Tutorial playback, Undo focus. No test-only v6 route kept.
Needs from rustic-beaver: copy base commit, authored certificates (schema), whether the picker's `.home-picker` and the deal selector id/labels change.
