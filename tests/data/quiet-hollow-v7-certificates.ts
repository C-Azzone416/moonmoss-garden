// Static certificates for Quiet Hollow v7, replayed against the real rules in tests/quiet-hollow-v7.test.ts.
// Found once by a bounded width-150 beam (never run in CI). Step: take = offered pod id, or null when no
// offered pod fits; home = chosen eligible landing hex (omit only when none is eligible).
export interface V7Step { readonly take: string | null; readonly anchor?: { readonly q: number; readonly r: number }; readonly direction?: number; readonly home?: { readonly q: number; readonly r: number } }
export interface V7Route { readonly note: string; readonly steps: readonly V7Step[]; readonly score: { readonly hearts: number; readonly quilt: number; readonly fullMoon: number; readonly total: number; readonly stars: number; readonly filled: number }; readonly floated: number; readonly residents: readonly { readonly id: string; readonly hex: { readonly q: number; readonly r: number } }[]; readonly hearts: readonly number[]; readonly nights: readonly { readonly offers: readonly string[]; readonly homes: readonly (readonly number[])[] }[] }
export interface V7Certificate { readonly id: string; readonly label: string; readonly seed: number; readonly visitors: readonly string[]; readonly bag: readonly string[]; readonly stars: readonly number[]; readonly routes: { readonly best: V7Route; readonly competing?: V7Route; readonly noFit?: V7Route } }
export const V7_CERTIFICATES: readonly V7Certificate[] = [
 {
  id: "original",
  label: "Original",
  seed: 3,
  visitors: [
   "nib",
   "pebble",
   "ringo",
   "pip",
   "ripple"
  ],
  bag: [
   "still-water",
   "moss-run",
   "pond-bank",
   "chime-bend",
   "moss-bank",
   "pond-reach",
   "stone-bank",
   "moss-bend"
  ],
  stars: [
   10,
   15,
   20
  ],
  routes: {
   best: {
    note: "Three-star route.",
    score: {
     hearts: 10,
     quilt: 6,
     fullMoon: 4,
     total: 20,
     stars: 3,
     filled: 14
    },
    floated: 0,
    residents: [
     {
      id: "nib",
      hex: {
       q: 0,
       r: -1
      }
     },
     {
      id: "pebble",
      hex: {
       q: -2,
       r: 0
      }
     },
     {
      id: "ringo",
      hex: {
       q: 0,
       r: 0
      }
     },
     {
      id: "pip",
      hex: {
       q: -1,
       r: 1
      }
     },
     {
      id: "ripple",
      hex: {
       q: 1,
       r: -2
      }
     }
    ],
    hearts: [
     1,
     3,
     1,
     3,
     2
    ],
    nights: [
     {
      offers: [
       "moss-run",
       "pond-reach",
       "stone-bank"
      ],
      homes: [
       [
        0,
        -1,
        1
       ],
       [
        1,
        -2,
        1
       ]
      ]
     },
     {
      offers: [
       "moss-run",
       "stone-bank",
       "pond-bank"
      ],
      homes: [
       [
        -2,
        0,
        3
       ],
       [
        -1,
        0,
        2
       ],
       [
        0,
        -2,
        2
       ],
       [
        -1,
        -1,
        2
       ]
      ]
     },
     {
      offers: [
       "stone-bank",
       "pond-bank",
       "moss-bank"
      ],
      homes: [
       [
        0,
        0,
        0
       ],
       [
        -1,
        0,
        0
       ],
       [
        -1,
        1,
        0
       ],
       [
        0,
        -2,
        0
       ],
       [
        1,
        -2,
        0
       ],
       [
        -1,
        -1,
        0
       ],
       [
        -2,
        1,
        0
       ]
      ]
     },
     {
      offers: [
       "stone-bank",
       "pond-bank",
       "chime-bend"
      ],
      homes: [
       [
        -1,
        0,
        3
       ],
       [
        -1,
        1,
        3
       ],
       [
        0,
        -2,
        3
       ],
       [
        -1,
        -1,
        3
       ],
       [
        -2,
        1,
        3
       ],
       [
        1,
        -1,
        0
       ]
      ]
     },
     {
      offers: [
       "stone-bank",
       "pond-bank",
       "still-water"
      ],
      homes: [
       [
        1,
        -2,
        2
       ],
       [
        2,
        -2,
        1
       ]
      ]
     }
    ],
    steps: [
     {
      take: "pond-reach",
      anchor: {
       q: 1,
       r: -2
      },
      direction: 4,
      home: {
       q: 0,
       r: -1
      }
     },
     {
      take: "moss-run",
      anchor: {
       q: 0,
       r: -2
      },
      direction: 4,
      home: {
       q: -2,
       r: 0
      }
     },
     {
      take: "moss-bank",
      anchor: {
       q: -2,
       r: 1
      },
      direction: 0,
      home: {
       q: 0,
       r: 0
      }
     },
     {
      take: "chime-bend",
      anchor: {
       q: 0,
       r: 1
      },
      direction: 1,
      home: {
       q: -1,
       r: 1
      }
     },
     {
      take: "pond-bank",
      anchor: {
       q: 2,
       r: -2
      },
      direction: 5,
      home: {
       q: 1,
       r: -2
      }
     }
    ]
   },
   competing: {
    note: "Night 4: take the top-heart home [-1,0] instead of the best route's choice.",
    score: {
     hearts: 9,
     quilt: 6,
     fullMoon: 4,
     total: 19,
     stars: 2,
     filled: 14
    },
    floated: 0,
    residents: [
     {
      id: "nib",
      hex: {
       q: 0,
       r: -1
      }
     },
     {
      id: "pebble",
      hex: {
       q: -2,
       r: 0
      }
     },
     {
      id: "ringo",
      hex: {
       q: 0,
       r: 0
      }
     },
     {
      id: "pip",
      hex: {
       q: -1,
       r: 0
      }
     },
     {
      id: "ripple",
      hex: {
       q: 1,
       r: -2
      }
     }
    ],
    hearts: [
     1,
     2,
     1,
     3,
     2
    ],
    nights: [
     {
      offers: [
       "moss-run",
       "pond-reach",
       "stone-bank"
      ],
      homes: [
       [
        0,
        -1,
        1
       ],
       [
        1,
        -2,
        1
       ]
      ]
     },
     {
      offers: [
       "moss-run",
       "stone-bank",
       "pond-bank"
      ],
      homes: [
       [
        -2,
        0,
        3
       ],
       [
        -1,
        0,
        2
       ],
       [
        0,
        -2,
        2
       ],
       [
        -1,
        -1,
        2
       ]
      ]
     },
     {
      offers: [
       "stone-bank",
       "pond-bank",
       "moss-bank"
      ],
      homes: [
       [
        0,
        0,
        0
       ],
       [
        -1,
        0,
        0
       ],
       [
        -1,
        1,
        0
       ],
       [
        0,
        -2,
        0
       ],
       [
        1,
        -2,
        0
       ],
       [
        -1,
        -1,
        0
       ],
       [
        -2,
        1,
        0
       ]
      ]
     },
     {
      offers: [
       "stone-bank",
       "pond-bank",
       "chime-bend"
      ],
      homes: [
       [
        -1,
        0,
        3
       ],
       [
        -1,
        1,
        3
       ],
       [
        0,
        -2,
        3
       ],
       [
        -1,
        -1,
        3
       ],
       [
        -2,
        1,
        3
       ],
       [
        1,
        -1,
        0
       ]
      ]
     },
     {
      offers: [
       "stone-bank",
       "pond-bank",
       "still-water"
      ],
      homes: [
       [
        1,
        -2,
        2
       ],
       [
        2,
        -2,
        1
       ]
      ]
     }
    ],
    steps: [
     {
      take: "pond-reach",
      anchor: {
       q: 1,
       r: -2
      },
      direction: 4,
      home: {
       q: 0,
       r: -1
      }
     },
     {
      take: "moss-run",
      anchor: {
       q: 0,
       r: -2
      },
      direction: 4,
      home: {
       q: -2,
       r: 0
      }
     },
     {
      take: "moss-bank",
      anchor: {
       q: -2,
       r: 1
      },
      direction: 0,
      home: {
       q: 0,
       r: 0
      }
     },
     {
      take: "chime-bend",
      anchor: {
       q: 0,
       r: 1
      },
      direction: 1,
      home: {
       q: -1,
       r: 0
      }
     },
     {
      take: "pond-bank",
      anchor: {
       q: 2,
       r: -2
      },
      direction: 5,
      home: {
       q: 1,
       r: -2
      }
     }
    ]
   },
   noFit: {
    note: "A night where no offered pod fits: Nightfall comes without planting.",
    score: {
     hearts: 5,
     quilt: 3,
     fullMoon: 0,
     total: 8,
     stars: 0,
     filled: 10
    },
    floated: 1,
    residents: [
     {
      id: "pebble",
      hex: {
       q: 2,
       r: -1
      }
     },
     {
      id: "ringo",
      hex: {
       q: 0,
       r: 0
      }
     },
     {
      id: "pip",
      hex: {
       q: -1,
       r: 0
      }
     },
     {
      id: "ripple",
      hex: {
       q: 0,
       r: 1
      }
     }
    ],
    hearts: [
     3,
     0,
     1,
     1
    ],
    nights: [
     {
      offers: [
       "moss-run",
       "pond-reach",
       "stone-bank"
      ],
      homes: []
     },
     {
      offers: [
       "moss-run",
       "pond-reach",
       "pond-bank"
      ],
      homes: [
       [
        1,
        -2,
        3
       ],
       [
        2,
        -1,
        3
       ]
      ]
     },
     {
      offers: [
       "moss-run",
       "pond-bank",
       "moss-bank"
      ],
      homes: [
       [
        0,
        0,
        0
       ],
       [
        1,
        -1,
        0
       ],
       [
        1,
        0,
        0
       ],
       [
        0,
        1,
        0
       ],
       [
        0,
        -2,
        0
       ],
       [
        1,
        -2,
        0
       ],
       [
        -1,
        -1,
        0
       ]
      ]
     },
     {
      offers: [
       "moss-run",
       "moss-bank",
       "chime-bend"
      ],
      homes: [
       [
        -1,
        0,
        1
       ],
       [
        -1,
        -1,
        1
       ],
       [
        -2,
        1,
        1
       ],
       [
        1,
        -2,
        0
       ]
      ]
     },
     {
      offers: [
       "moss-run",
       "chime-bend",
       "still-water"
      ],
      homes: [
       [
        1,
        0,
        1
       ],
       [
        0,
        1,
        1
       ],
       [
        0,
        -2,
        0
       ]
      ]
     }
    ],
    steps: [
     {
      take: "stone-bank",
      anchor: {
       q: 1,
       r: -1
      },
      direction: 2
     },
     {
      take: "pond-reach",
      anchor: {
       q: 0,
       r: 1
      },
      direction: 1,
      home: {
       q: 2,
       r: -1
      }
     },
     {
      take: "pond-bank",
      anchor: {
       q: 0,
       r: -2
      },
      direction: 4,
      home: {
       q: 0,
       r: 0
      }
     },
     {
      take: "moss-bank",
      anchor: {
       q: -1,
       r: 0
      },
      direction: 4,
      home: {
       q: -1,
       r: 0
      }
     },
     {
      take: null,
      home: {
       q: 0,
       r: 1
      }
     }
    ]
   }
  }
 },
 {
  id: "chime-first",
  label: "Chime & Quiet",
  seed: 11,
  visitors: [
   "ringo",
   "nib",
   "pip",
   "ripple",
   "pebble"
  ],
  bag: [
   "chiming-flowers",
   "flower-bank",
   "moss-run",
   "moss-bank",
   "stone-ridge",
   "still-water",
   "pond-bank",
   "meadow-run"
  ],
  stars: [
   8,
   12,
   15
  ],
  routes: {
   best: {
    note: "Three-star route.",
    score: {
     hearts: 6,
     quilt: 9,
     fullMoon: 0,
     total: 15,
     stars: 3,
     filled: 13
    },
    floated: 1,
    residents: [
     {
      id: "ringo",
      hex: {
       q: 0,
       r: 0
      }
     },
     {
      id: "nib",
      hex: {
       q: 0,
       r: -2
      }
     },
     {
      id: "pip",
      hex: {
       q: 0,
       r: -1
      }
     },
     {
      id: "pebble",
      hex: {
       q: 2,
       r: -2
      }
     }
    ],
    hearts: [
     0,
     0,
     3,
     3
    ],
    nights: [
     {
      offers: [
       "chiming-flowers",
       "pond-bank",
       "stone-ridge"
      ],
      homes: [
       [
        0,
        0,
        0
       ],
       [
        0,
        -1,
        0
       ],
       [
        0,
        -2,
        0
       ]
      ]
     },
     {
      offers: [
       "chiming-flowers",
       "stone-ridge",
       "moss-run"
      ],
      homes: [
       [
        0,
        -2,
        0
       ]
      ]
     },
     {
      offers: [
       "chiming-flowers",
       "stone-ridge",
       "meadow-run"
      ],
      homes: [
       [
        0,
        -1,
        3
       ],
       [
        1,
        -1,
        3
       ],
       [
        1,
        0,
        3
       ],
       [
        -1,
        1,
        3
       ],
       [
        0,
        1,
        3
       ],
       [
        1,
        -2,
        3
       ]
      ]
     },
     {
      offers: [
       "chiming-flowers",
       "meadow-run",
       "moss-bank"
      ],
      homes: []
     },
     {
      offers: [
       "chiming-flowers",
       "meadow-run",
       "flower-bank"
      ],
      homes: [
       [
        2,
        -2,
        3
       ],
       [
        2,
        -1,
        3
       ],
       [
        -2,
        0,
        3
       ],
       [
        -2,
        1,
        3
       ],
       [
        1,
        0,
        2
       ],
       [
        -1,
        1,
        2
       ],
       [
        0,
        1,
        2
       ],
       [
        1,
        -1,
        1
       ],
       [
        1,
        -2,
        1
       ]
      ]
     }
    ],
    steps: [
     {
      take: "pond-bank",
      anchor: {
       q: 0,
       r: -2
      },
      direction: 5,
      home: {
       q: 0,
       r: 0
      }
     },
     {
      take: "moss-run",
      anchor: {
       q: 1,
       r: -2
      },
      direction: 5,
      home: {
       q: 0,
       r: -2
      }
     },
     {
      take: "stone-ridge",
      anchor: {
       q: -1,
       r: 0
      },
      direction: 5,
      home: {
       q: 0,
       r: -1
      }
     },
     {
      take: "moss-bank",
      anchor: {
       q: 2,
       r: -2
      },
      direction: 5
     },
     {
      take: "flower-bank",
      anchor: {
       q: -2,
       r: 0
      },
      direction: 5,
      home: {
       q: 2,
       r: -2
      }
     }
    ]
   },
   noFit: {
    note: "A night where no offered pod fits: Nightfall comes without planting.",
    score: {
     hearts: 4,
     quilt: 3,
     fullMoon: 0,
     total: 7,
     stars: 0,
     filled: 11
    },
    floated: 0,
    residents: [
     {
      id: "ringo",
      hex: {
       q: 0,
       r: -1
      }
     },
     {
      id: "nib",
      hex: {
       q: -1,
       r: 1
      }
     },
     {
      id: "pip",
      hex: {
       q: -1,
       r: -1
      }
     },
     {
      id: "ripple",
      hex: {
       q: 1,
       r: 0
      }
     },
     {
      id: "pebble",
      hex: {
       q: 2,
       r: -2
      }
     }
    ],
    hearts: [
     0,
     0,
     1,
     0,
     3
    ],
    nights: [
     {
      offers: [
       "chiming-flowers",
       "pond-bank",
       "stone-ridge"
      ],
      homes: [
       [
        0,
        0,
        0
       ],
       [
        0,
        -1,
        0
       ],
       [
        -1,
        -1,
        0
       ],
       [
        -2,
        0,
        0
       ]
      ]
     },
     {
      offers: [
       "chiming-flowers",
       "pond-bank",
       "moss-run"
      ],
      homes: [
       [
        -1,
        1,
        0
       ]
      ]
     },
     {
      offers: [
       "chiming-flowers",
       "moss-run",
       "meadow-run"
      ],
      homes: [
       [
        -1,
        -1,
        1
       ],
       [
        -2,
        0,
        1
       ],
       [
        -2,
        1,
        1
       ],
       [
        1,
        -1,
        0
       ]
      ]
     },
     {
      offers: [
       "chiming-flowers",
       "moss-run",
       "moss-bank"
      ],
      homes: [
       [
        1,
        0,
        0
       ]
      ]
     },
     {
      offers: [
       "chiming-flowers",
       "moss-run",
       "flower-bank"
      ],
      homes: [
       [
        2,
        -2,
        3
       ],
       [
        1,
        -2,
        2
       ],
       [
        2,
        -1,
        2
       ],
       [
        -2,
        0,
        2
       ],
       [
        -2,
        1,
        2
       ],
       [
        1,
        -1,
        1
       ]
      ]
     }
    ],
    steps: [
     {
      take: "stone-ridge",
      anchor: {
       q: 0,
       r: -1
      },
      direction: 3,
      home: {
       q: 0,
       r: -1
      }
     },
     {
      take: "pond-bank",
      anchor: {
       q: -1,
       r: 1
      },
      direction: 3,
      home: {
       q: -1,
       r: 1
      }
     },
     {
      take: "meadow-run",
      anchor: {
       q: 1,
       r: -2
      },
      direction: 5,
      home: {
       q: -1,
       r: -1
      }
     },
     {
      take: "moss-bank",
      anchor: {
       q: 2,
       r: -2
      },
      direction: 5,
      home: {
       q: 1,
       r: 0
      }
     },
     {
      take: null,
      home: {
       q: 2,
       r: -2
      }
     }
    ]
   }
  }
 },
 {
  id: "moss-first",
  label: "Moss & Moonwater",
  seed: 23,
  visitors: [
   "pip",
   "nib",
   "ringo",
   "ripple",
   "pebble"
  ],
  bag: [
   "moss-bank",
   "moss-bend",
   "pond-bank",
   "still-water",
   "chiming-flowers",
   "flower-bank",
   "stone-bank",
   "chime-bend"
  ],
  stars: [
   10,
   15,
   19
  ],
  routes: {
   best: {
    note: "Three-star route.",
    score: {
     hearts: 11,
     quilt: 4,
     fullMoon: 4,
     total: 19,
     stars: 3,
     filled: 13
    },
    floated: 0,
    residents: [
     {
      id: "pip",
      hex: {
       q: 0,
       r: -2
      }
     },
     {
      id: "nib",
      hex: {
       q: -1,
       r: 0
      }
     },
     {
      id: "ringo",
      hex: {
       q: 1,
       r: -1
      }
     },
     {
      id: "ripple",
      hex: {
       q: -2,
       r: 0
      }
     },
     {
      id: "pebble",
      hex: {
       q: 0,
       r: 1
      }
     }
    ],
    hearts: [
     2,
     3,
     2,
     2,
     2
    ],
    nights: [
     {
      offers: [
       "moss-bend",
       "chiming-flowers",
       "pond-bank"
      ],
      homes: [
       [
        1,
        -1,
        0
       ],
       [
        0,
        -2,
        0
       ]
      ]
     },
     {
      offers: [
       "chiming-flowers",
       "pond-bank",
       "flower-bank"
      ],
      homes: [
       [
        0,
        -1,
        1
       ],
       [
        -1,
        0,
        1
       ]
      ]
     },
     {
      offers: [
       "chiming-flowers",
       "flower-bank",
       "chime-bend"
      ],
      homes: [
       [
        1,
        -1,
        1
       ],
       [
        2,
        -2,
        1
       ],
       [
        2,
        -1,
        1
       ],
       [
        0,
        0,
        0
       ],
       [
        0,
        -1,
        0
       ],
       [
        1,
        -2,
        0
       ],
       [
        -1,
        -1,
        0
       ]
      ]
     },
     {
      offers: [
       "chiming-flowers",
       "flower-bank",
       "still-water"
      ],
      homes: [
       [
        -2,
        0,
        2
       ],
       [
        -2,
        1,
        2
       ],
       [
        0,
        -1,
        1
       ]
      ]
     },
     {
      offers: [
       "chiming-flowers",
       "flower-bank",
       "stone-bank"
      ],
      homes: [
       [
        0,
        1,
        2
       ],
       [
        1,
        -2,
        1
       ],
       [
        2,
        -2,
        1
       ],
       [
        1,
        0,
        0
       ],
       [
        -1,
        -1,
        0
       ],
       [
        2,
        -1,
        0
       ]
      ]
     }
    ],
    steps: [
     {
      take: "moss-bend",
      anchor: {
       q: 0,
       r: -2
      },
      direction: 5,
      home: {
       q: 0,
       r: -2
      }
     },
     {
      take: "pond-bank",
      anchor: {
       q: -1,
       r: 0
      },
      direction: 2,
      home: {
       q: -1,
       r: 0
      }
     },
     {
      take: "chime-bend",
      anchor: {
       q: 2,
       r: -1
      },
      direction: 2,
      home: {
       q: 1,
       r: -1
      }
     },
     {
      take: "still-water",
      anchor: {
       q: -2,
       r: 0
      },
      direction: 5,
      home: {
       q: -2,
       r: 0
      }
     },
     {
      take: "chiming-flowers",
      anchor: {
       q: 1,
       r: 0
      },
      direction: 4,
      home: {
       q: 0,
       r: 1
      }
     }
    ]
   },
   competing: {
    note: "Night 1: take the top-heart home [1,-1] instead of the best route's choice.",
    score: {
     hearts: 10,
     quilt: 4,
     fullMoon: 4,
     total: 18,
     stars: 2,
     filled: 13
    },
    floated: 0,
    residents: [
     {
      id: "pip",
      hex: {
       q: 1,
       r: -1
      }
     },
     {
      id: "nib",
      hex: {
       q: -1,
       r: 0
      }
     },
     {
      id: "ringo",
      hex: {
       q: 2,
       r: -2
      }
     },
     {
      id: "ripple",
      hex: {
       q: -2,
       r: 0
      }
     },
     {
      id: "pebble",
      hex: {
       q: 0,
       r: 1
      }
     }
    ],
    hearts: [
     2,
     3,
     1,
     2,
     2
    ],
    nights: [
     {
      offers: [
       "moss-bend",
       "chiming-flowers",
       "pond-bank"
      ],
      homes: [
       [
        1,
        -1,
        0
       ],
       [
        0,
        -2,
        0
       ]
      ]
     },
     {
      offers: [
       "chiming-flowers",
       "pond-bank",
       "flower-bank"
      ],
      homes: [
       [
        0,
        -1,
        1
       ],
       [
        -1,
        0,
        1
       ]
      ]
     },
     {
      offers: [
       "chiming-flowers",
       "flower-bank",
       "chime-bend"
      ],
      homes: [
       [
        2,
        -2,
        1
       ],
       [
        2,
        -1,
        1
       ],
       [
        0,
        0,
        0
       ],
       [
        0,
        -1,
        0
       ],
       [
        0,
        -2,
        0
       ],
       [
        1,
        -2,
        0
       ],
       [
        -1,
        -1,
        0
       ]
      ]
     },
     {
      offers: [
       "chiming-flowers",
       "flower-bank",
       "still-water"
      ],
      homes: [
       [
        -2,
        0,
        2
       ],
       [
        -2,
        1,
        2
       ],
       [
        0,
        -1,
        1
       ]
      ]
     },
     {
      offers: [
       "chiming-flowers",
       "flower-bank",
       "stone-bank"
      ],
      homes: [
       [
        0,
        -2,
        3
       ],
       [
        0,
        1,
        2
       ],
       [
        1,
        -2,
        1
       ],
       [
        -1,
        -1,
        1
       ],
       [
        1,
        0,
        0
       ],
       [
        2,
        -1,
        0
       ]
      ]
     }
    ],
    steps: [
     {
      take: "moss-bend",
      anchor: {
       q: 0,
       r: -2
      },
      direction: 5,
      home: {
       q: 1,
       r: -1
      }
     },
     {
      take: "pond-bank",
      anchor: {
       q: -1,
       r: 0
      },
      direction: 2,
      home: {
       q: -1,
       r: 0
      }
     },
     {
      take: "chime-bend",
      anchor: {
       q: 2,
       r: -1
      },
      direction: 2,
      home: {
       q: 2,
       r: -2
      }
     },
     {
      take: "still-water",
      anchor: {
       q: -2,
       r: 0
      },
      direction: 5,
      home: {
       q: -2,
       r: 0
      }
     },
     {
      take: "chiming-flowers",
      anchor: {
       q: 1,
       r: 0
      },
      direction: 4,
      home: {
       q: 0,
       r: 1
      }
     }
    ]
   },
   noFit: {
    note: "A night where no offered pod fits: Nightfall comes without planting.",
    score: {
     hearts: 4,
     quilt: 4,
     fullMoon: 0,
     total: 8,
     stars: 0,
     filled: 11
    },
    floated: 0,
    residents: [
     {
      id: "pip",
      hex: {
       q: 0,
       r: -1
      }
     },
     {
      id: "nib",
      hex: {
       q: -2,
       r: 0
      }
     },
     {
      id: "ringo",
      hex: {
       q: 1,
       r: -1
      }
     },
     {
      id: "ripple",
      hex: {
       q: 1,
       r: -2
      }
     },
     {
      id: "pebble",
      hex: {
       q: 1,
       r: 0
      }
     }
    ],
    hearts: [
     2,
     0,
     0,
     0,
     2
    ],
    nights: [
     {
      offers: [
       "moss-bend",
       "chiming-flowers",
       "pond-bank"
      ],
      homes: [
       [
        0,
        -1,
        0
       ]
      ]
     },
     {
      offers: [
       "moss-bend",
       "chiming-flowers",
       "flower-bank"
      ],
      homes: [
       [
        1,
        -2,
        0
       ],
       [
        -2,
        0,
        0
       ]
      ]
     },
     {
      offers: [
       "chiming-flowers",
       "flower-bank",
       "chime-bend"
      ],
      homes: [
       [
        0,
        0,
        0
       ],
       [
        1,
        -1,
        0
       ],
       [
        1,
        -2,
        0
       ],
       [
        2,
        -2,
        0
       ],
       [
        -1,
        -1,
        0
       ],
       [
        -2,
        1,
        0
       ]
      ]
     },
     {
      offers: [
       "chiming-flowers",
       "chime-bend",
       "still-water"
      ],
      homes: [
       [
        1,
        -2,
        0
       ]
      ]
     },
     {
      offers: [
       "chiming-flowers",
       "still-water",
       "stone-bank"
      ],
      homes: [
       [
        1,
        0,
        2
       ],
       [
        -1,
        1,
        2
       ],
       [
        0,
        1,
        2
       ],
       [
        2,
        -2,
        1
       ],
       [
        -1,
        -1,
        1
       ],
       [
        -2,
        1,
        1
       ]
      ]
     }
    ],
    steps: [
     {
      take: "pond-bank",
      anchor: {
       q: 1,
       r: -2
      },
      direction: 4,
      home: {
       q: 0,
       r: -1
      }
     },
     {
      take: "moss-bend",
      anchor: {
       q: -1,
       r: -1
      },
      direction: 4,
      home: {
       q: -2,
       r: 0
      }
     },
     {
      take: "flower-bank",
      anchor: {
       q: 2,
       r: -2
      },
      direction: 4,
      home: {
       q: 1,
       r: -1
      }
     },
     {
      take: "chime-bend",
      anchor: {
       q: -1,
       r: 1
      },
      direction: 0,
      home: {
       q: 1,
       r: -2
      }
     },
     {
      take: null,
      home: {
       q: 1,
       r: 0
      }
     }
    ]
   }
  }
 }
];
