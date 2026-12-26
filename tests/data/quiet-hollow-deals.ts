import { type Direction, type Hex } from '../../src/rules';

export interface RouteStep { readonly take: string; readonly anchor: Hex; readonly direction: Direction }

// Static certificates, replayed against the real rules. Search is never run in CI.
export const CERTIFICATES = [
  {
    id: "original",
    label: "Original",
    seed: 3,
    visitors: ["nib","pebble","ringo","pip","ripple"],
    bag: ["still-water-ripple","still-water","pond-bank","moss-bank-pocket","chiming-flowers","moss-bank","stone-bank","flower-bank"],
    route: [
      {"take":"still-water","anchor":{"q":0,"r":-2},"direction":5},
      {"take":"moss-bank","anchor":{"q":1,"r":-2},"direction":0},
      {"take":"chiming-flowers","anchor":{"q":-2,"r":1},"direction":0},
      {"take":"moss-bank-pocket","anchor":{"q":2,"r":-1},"direction":4},
      {"take":"still-water-ripple","anchor":{"q":-1,"r":-1},"direction":5},
    ],
    log: [
      {"offers":["still-water","moss-bank","stone-bank"],"shown":{"visitor":{"status":"settled","at":{"q":0,"r":-1},"hearts":1},"residents":[],"total":{"before":0,"after":1}},"hearts":[1],"moss":0,"after":["moss-bank","stone-bank","pond-bank"]},
      {"offers":["moss-bank","stone-bank","pond-bank"],"shown":{"visitor":{"status":"settled","at":{"q":2,"r":-2},"hearts":3},"residents":[],"total":{"before":1,"after":4}},"hearts":[1,3],"moss":2,"after":["stone-bank","pond-bank","chiming-flowers"]},
      {"offers":["stone-bank","pond-bank","chiming-flowers"],"shown":{"visitor":{"status":"settled","at":{"q":-1,"r":1},"hearts":1},"residents":[],"total":{"before":4,"after":5}},"hearts":[1,3,1],"moss":2,"after":["stone-bank","pond-bank","moss-bank-pocket"]},
      {"offers":["stone-bank","pond-bank","moss-bank-pocket"],"shown":{"visitor":{"status":"settled","at":{"q":1,"r":0},"hearts":2},"residents":[],"total":{"before":5,"after":7}},"hearts":[1,3,1,2],"moss":4,"after":["stone-bank","pond-bank","still-water-ripple"]},
      {"offers":["stone-bank","pond-bank","still-water-ripple"],"shown":{"visitor":{"status":"settled","at":{"q":-1,"r":-1},"hearts":3},"residents":[{"id":"nib","before":1,"after":3}],"total":{"before":7,"after":12}},"hearts":[3,3,1,2,3],"moss":4,"after":["stone-bank","pond-bank","flower-bank"]},
    ],
    residents: [
      {"id":"nib","hex":{"q":0,"r":-1}},
      {"id":"pebble","hex":{"q":2,"r":-2}},
      {"id":"ringo","hex":{"q":-1,"r":1}},
      {"id":"pip","hex":{"q":1,"r":0}},
      {"id":"ripple","hex":{"q":-1,"r":-1}},
    ],
    inventory: {"pond":4,"moss":4,"moonflower":2,"stone":0,"chimes":1},
    score: {"hearts":12,"quilt":4,"fullMoon":4,"total":20,"stars":3},
  },
  {
    id: "chime-first",
    label: "Chime & Quiet",
    seed: 11,
    visitors: ["ringo","nib","pip","ripple","pebble"],
    bag: ["chiming-flowers","flower-bank","moss-bank","moss-bank-pocket","stone-bank","stone-bank-ridge","still-water","pond-bank"],
    route: [
      {"take":"chiming-flowers","anchor":{"q":0,"r":-2},"direction":5},
      {"take":"still-water","anchor":{"q":1,"r":-2},"direction":0},
      {"take":"moss-bank","anchor":{"q":1,"r":0},"direction":4},
      {"take":"pond-bank","anchor":{"q":1,"r":-1},"direction":0},
      {"take":"moss-bank-pocket","anchor":{"q":-1,"r":0},"direction":5},
    ],
    log: [
      {"offers":["chiming-flowers","still-water","stone-bank"],"shown":{"visitor":{"status":"settled","at":{"q":0,"r":-1},"hearts":1},"residents":[],"total":{"before":0,"after":1}},"hearts":[1],"moss":0,"after":["still-water","stone-bank","moss-bank"]},
      {"offers":["still-water","stone-bank","moss-bank"],"shown":{"visitor":{"status":"settled","at":{"q":1,"r":-2},"hearts":1},"residents":[],"total":{"before":1,"after":2}},"hearts":[1,1],"moss":0,"after":["stone-bank","moss-bank","pond-bank"]},
      {"offers":["stone-bank","moss-bank","pond-bank"],"shown":{"visitor":{"status":"settled","at":{"q":1,"r":0},"hearts":1},"residents":[],"total":{"before":2,"after":3}},"hearts":[1,1,1],"moss":2,"after":["stone-bank","pond-bank","moss-bank-pocket"]},
      {"offers":["stone-bank","pond-bank","moss-bank-pocket"],"shown":{"visitor":{"status":"settled","at":{"q":1,"r":-1},"hearts":2},"residents":[{"id":"nib","before":1,"after":2}],"total":{"before":3,"after":6}},"hearts":[1,2,1,2],"moss":3,"after":["stone-bank","moss-bank-pocket","flower-bank"]},
      {"offers":["stone-bank","moss-bank-pocket","flower-bank"],"shown":{"visitor":{"status":"settled","at":{"q":-1,"r":1},"hearts":3},"residents":[{"id":"pip","before":1,"after":2}],"total":{"before":6,"after":10}},"hearts":[1,2,2,2,3],"moss":5,"after":["stone-bank","flower-bank","stone-bank-ridge"]},
    ],
    residents: [
      {"id":"ringo","hex":{"q":0,"r":-1}},
      {"id":"nib","hex":{"q":1,"r":-2}},
      {"id":"pip","hex":{"q":1,"r":0}},
      {"id":"ripple","hex":{"q":1,"r":-1}},
      {"id":"pebble","hex":{"q":-1,"r":1}},
    ],
    inventory: {"pond":3,"moss":5,"moonflower":2,"stone":0,"chimes":1},
    score: {"hearts":10,"quilt":5,"fullMoon":4,"total":19,"stars":3},
  },
  {
    id: "moss-first",
    label: "Moss & Moonwater",
    seed: 23,
    visitors: ["pip","nib","ringo","ripple","pebble"],
    bag: ["flower-bank","moss-bank","stone-bank","moss-bank-pocket","pond-bank","still-water","moss-bank-meadow","chiming-flowers"],
    route: [
      {"take":"moss-bank","anchor":{"q":0,"r":-2},"direction":5},
      {"take":"still-water","anchor":{"q":1,"r":-2},"direction":0},
      {"take":"chiming-flowers","anchor":{"q":-1,"r":-1},"direction":4},
      {"take":"moss-bank-pocket","anchor":{"q":1,"r":-1},"direction":0},
      {"take":"moss-bank-meadow","anchor":{"q":-1,"r":0},"direction":4},
    ],
    log: [
      {"offers":["moss-bank","pond-bank","stone-bank"],"shown":{"visitor":{"status":"settled","at":{"q":0,"r":-1},"hearts":1},"residents":[],"total":{"before":0,"after":1}},"hearts":[1],"moss":2,"after":["pond-bank","stone-bank","still-water"]},
      {"offers":["pond-bank","stone-bank","still-water"],"shown":{"visitor":{"status":"settled","at":{"q":1,"r":-2},"hearts":1},"residents":[],"total":{"before":1,"after":2}},"hearts":[1,1],"moss":2,"after":["pond-bank","stone-bank","chiming-flowers"]},
      {"offers":["pond-bank","stone-bank","chiming-flowers"],"shown":{"visitor":{"status":"settled","at":{"q":0,"r":-2},"hearts":1},"residents":[],"total":{"before":2,"after":3}},"hearts":[1,1,1],"moss":2,"after":["pond-bank","stone-bank","moss-bank-pocket"]},
      {"offers":["pond-bank","stone-bank","moss-bank-pocket"],"shown":{"visitor":{"status":"settled","at":{"q":2,"r":-2},"hearts":1},"residents":[{"id":"pip","before":1,"after":2}],"total":{"before":3,"after":5}},"hearts":[2,1,1,1],"moss":4,"after":["pond-bank","stone-bank","moss-bank-meadow"]},
      {"offers":["pond-bank","stone-bank","moss-bank-meadow"],"shown":{"visitor":{"status":"settled","at":{"q":-2,"r":1},"hearts":3},"residents":[{"id":"pip","before":2,"after":3}],"total":{"before":5,"after":9}},"hearts":[3,1,1,1,3],"moss":6,"after":["pond-bank","stone-bank","flower-bank"]},
    ],
    residents: [
      {"id":"pip","hex":{"q":0,"r":-1}},
      {"id":"nib","hex":{"q":1,"r":-2}},
      {"id":"ringo","hex":{"q":0,"r":-2}},
      {"id":"ripple","hex":{"q":2,"r":-2}},
      {"id":"pebble","hex":{"q":-2,"r":1}},
    ],
    inventory: {"pond":2,"moss":6,"moonflower":2,"stone":0,"chimes":1},
    score: {"hearts":9,"quilt":6,"fullMoon":4,"total":19,"stars":3},
  },
] as const;
