// Moon Sweepers 1.1.2 field notes: the whole dataset.
// Every entry carries a source tag:
//   official = DragDrop Games' Steam patch notes
//   data     = a constant read from the 1.1.2 game files (tools/extract_metadata.py)
//   text     = an in-game description or help line in the 1.1.2 game files
//   computed = arithmetic on the values above
//   community = figures from player-written guides that agree with each other; not confirmed from the game files
window.MS_DATA = {
  meta: {
    gameVersion: "1.1.2",
    steamBuild: "27596448",
    patchDate: "2026-12-22",
    checked: "2026-12-26",
    steamAppId: 5335510
  },

  headline: [
    { value: "6", label: "factory products", src: "official" },
    { value: "47", label: "research projects", src: "official" },
    { value: "8", label: "belt marks", src: "official" },
    { value: "90 / 93", label: "milestones, Normal / Grind", src: "official" }
  ],

  // Production chain. Names are the in-game names.
  chain: [
    { machine: "Pressure chamber", inputs: ["Moon dust"], output: "Moon sand",
      note: "Up to 5 kg of dust into 5 kg of sand every 12 s: 25 kg/min.", src: "community" },
    { machine: "Stone press", inputs: ["Moon dust", "Moon sand"], output: "Moon stone",
      note: "1 kg dust + 1 kg sand make one 2 kg block every 6 s: 20 kg/min.", src: "community" },
    { machine: "Crusher", inputs: ["Moon stone"], output: "Stone gravel",
      note: "Default recipe. 2 kg in, 2 kg out, every 6 s: 20 kg/min.", src: "community" },
    { machine: "Crusher", inputs: ["Stone gravel"], output: "Refined stone",
      note: "Second recipe, switched at the machine. 2 kg in, 2 kg out, every 8 s: 15 kg/min.", src: "community" },
    { machine: "Furnace", inputs: ["Moon sand", "Moon stone"], output: "Lunar glass",
      note: "1 kg sand + 2 kg stone make 2 kg of glass every 10 s: 12 kg/min.", src: "community" },
    { machine: "Forming press", inputs: ["Lunar glass"], output: "Glass panels",
      note: "2 kg in, 2 kg out, every 15 s: 8 kg/min.", src: "community" }
  ],

  numbers: [
    { group: "Production", rows: [
      ["Pressure chamber batch", "5 kg of dust", "data"],
      ["Stone press recipe", "1 kg dust + 1 kg sand → 2 kg block", "data"],
      ["Product hand-off interval", "0.35 s", "data"],
      ["Packager buffer", "100 kg", "data"],
      ["Packager capsule interval", "0.35 s", "data"],
      ["Belt capsule", "1 kg", "data"]
    ]},
    { group: "Sell price per kg, against dust", rows: [
      ["Moon sand", "3×", "community"],
      ["Moon stone", "7×", "community"],
      ["Stone gravel", "8×", "community"],
      ["Lunar glass", "10×", "community"],
      ["Refined stone", "12×", "community"],
      ["Glass panels", "13×", "community"]
    ]},
    { group: "Belts and logistics", rows: [
      ["Mk 8 belt", "480 capsules a minute", "text"],
      ["Mk 8 belt, 1 kg capsules", "480 kg/min", "computed"],
      ["Belt spacing", "0.75 m", "data"],
      ["Capsules a save can hold", "90,000", "data"],
      ["Capsule catcher storage", "100 kg", "data"],
      ["Catcher group radius", "100 m", "data"],
      ["Catcher counts as busy above", "80% full", "data"],
      ["Launch capsule", "20 kg", "data"]
    ]},
    { group: "Storage", rows: [
      ["Storage silo", "5,000 kg", "data"],
      ["Collector with one silo", "6,000 kg, one output belt", "text"],
      ["Collector with twin silos", "12,000 kg, two output belts", "text"],
      ["Collector unload speed", "600 kg/s", "data"],
      ["Compressed dust container", "up to 1,800 kg", "text"]
    ]},
    { group: "Power", rows: [
      ["Battery station", "20 kWh", "data"],
      ["Power pole range", "34 m", "data"],
      ["Jumper cable range", "8 m", "data"],
      ["Batteries on one grid", "share one energy balance (new in 1.1.2)", "official"]
    ]},
    { group: "Progress", rows: [
      ["Research queue", "3 slots", "data"],
      ["Pinned milestones", "3", "data"],
      ["Quick slots on the toolbelt", "up to 6", "data"],
      ["Railing", "$0.60 per metre base", "data"],
      ["Vehicle speed upgrade step", "0.1 per level", "data"],
      ["Vehicle hopper upgrade step", "0.3 per level", "data"]
    ]}
  ],

  vehicles: [
    { name: "Push sweeper", sweep: "1.35 m", hold: "100 kg hopper", note: "Walk behind it." },
    { name: "Ride-on sweeper", sweep: "2 m", hold: "500 kg hopper", note: "The fast one." },
    { name: "Lunar sweeper", sweep: "2.8 m", hold: "1,200 kg hopper", note: "Three brushes, driven from a cab." },
    { name: "Mega vacuum rover", sweep: "3.7 m", hold: "3,000 kg tank", note: "Six wheels, 4 m intake roller." },
    { name: "Crater crawler", sweep: "n/a", hold: "1,500 kg container", note: "Swaps containers at a Mk 2 collector. Carries Leviathan pods." },
    { name: "Leviathan", sweep: "54 m", hold: "drops pods", note: "One per Moon, shared by the crew. Unloads within 90 m of a dust collector." }
  ],

  // Which research step brings which belt mark, from the research unlock lines.
  beltLadder: [
    { mk: 1, comesWith: "Available from the start" },
    { mk: 2, comesWith: "The splitter and the merger" },
    { mk: 3, comesWith: "Robot vacuum Mk II" },
    { mk: 4, comesWith: "Three-way splitter and merger" },
    { mk: 5, comesWith: "Filters for splitter outputs and merger inputs" },
    { mk: 6, comesWith: "J.O.O.N.A.S. and the capsule catcher" },
    { mk: 7, comesWith: "Its own research step" },
    { mk: 8, comesWith: "Its own research step: 480 capsules a minute" }
  ],

  modes: [
    { name: "Normal", text: "The full catalogue from day one. Earn money and buy what you want. No research lab.", src: "official" },
    { name: "Grind", text: "Keeps research. Bigger Moons need more research materials. Shop prices match the pre-1.1 list.", src: "official" },
    { name: "Creative", text: "Whole building catalogue, unlimited funds, free flight, infinite supply boxes. Achievements are off.", src: "official" },
    { name: "Legacy", text: "A world saved in 1.0.7. Pick Update to 1.1 in Saved Worlds to get a Normal or Grind copy; the original stays playable.", src: "official" }
  ],

  difficulty: [
    { name: "Relaxed", multiplier: 1 },
    { name: "Standard", multiplier: 2 },
    { name: "Challenging", multiplier: 4, note: "Needs a Medium or Large Moon." }
  ],

  patches: [
    { version: "1.1.2", date: "2026-12-22", title: "Patch", groups: [
      ["Vehicles and co-op", [
        "A crewmate can take over a parked Leviathan and keep its dust.",
        "The catalogue shows when the Moon's Leviathan is in use.",
        "Hopper upgrades apply to every driver. Older saves get the right capacity back.",
        "Shared achievements no longer skip players who just joined."
      ]],
      ["Conveyors", [
        "Slow Dust Collector output in Normal and Grind is fixed.",
        "Splitters use their connected exits after loading a save.",
        "Mergers pause when the output belt fills and resume when it clears.",
        "Stacking and extending belts of the same Mark is more predictable, including stacked turns."
      ]],
      ["Power", [
        "Batteries on the same grid share one energy balance.",
        "The power chart has a green line for stored energy across the whole grid, in kWh.",
        "Nearby batteries on one grid show short cables between them."
      ]],
      ["Capsules and storage", [
        "Capsule launchers use any available catcher instead of waiting behind a long flight.",
        "Capsules stay in hand when the toolbelt is full.",
        "Silo tooltips show units and weight."
      ]],
      ["Building and milestones", [
        "Holding Ctrl to adjust placement height no longer crouches.",
        "Team milestones subtract removed structures and refunds. Rewards already earned are kept."
      ]],
      ["Steam Deck and controllers", [
        "Less text overlap on small screens, plus fixes for dialogs, the map, custom bindings and passengers."
      ]]
    ]},
    { version: "1.1.1", date: "2026-12-18", title: "Price fix", groups: [
      ["Prices", [
        "Relaxed is the base price for every purchase. Standard doubles it. Challenging quadruples it.",
        "This covers upgrades, vehicles, buildings and each metre of conveyor belt.",
        "Existing Normal and Grind worlds use the new prices. You keep your money and upgrades.",
        "Dismantling a building refunds its current price."
      ]],
      ["Modes and milestones", [
        "Normal has the full catalogue from day one and no research lab. Grind keeps research.",
        "90 milestones in Normal, 93 in Grind. Each player can pin three."
      ]],
      ["Fixes", [
        "The Leviathan copes with uneven ground and can back out when wedged.",
        "Machines fit better on foundation edges and in tight rows.",
        "In multiplayer a vehicle only needs buying once, except the Leviathan.",
        "Splitters and mergers can hang from raised belts with no support."
      ]]
    ]},
    { version: "1.1", date: "2026-12-17", title: "Factories and research", groups: [
      ["New", [
        "Production lines: Moon Sand, Moon Stone, Gravel, Refined Stone, Lunar Glass and Glass Panels.",
        "47 research projects across six material categories, shared with the crew.",
        "Creative mode, milestones with payouts, and a new ending.",
        "Eight belt speeds, plus splitters, mergers and filters.",
        "Solar panels, batteries and wiring. Redesigned Collector stations.",
        "Relaxed, Standard and Challenging difficulties."
      ]]
    ]},
    { version: "1.0.7", date: "2026-12-02", title: "Steam Deck", groups: [
      ["Highlights", [
        "Everything works with the Deck's own controls, and small-screen text is readable.",
        "Money achievements count what the whole crew earns.",
        "The Moon's owner can remove other players' vehicles from the garage.",
        "The host now prices everything a crewmate builds, changes or removes."
      ]]
    ]},
    { version: "1.0.6", date: "2026-11-16", title: "Factory building", groups: [
      ["Highlights", [
        "Belts snap to the grid with 45°, 90° and 180° turns, and climb ramps and stairs.",
        "A whole route is one belt, up to 30 m.",
        "Railings are drawn by the metre.",
        "DLSS and frame generation, full key rebinding, a crew menu with permissions, and macOS support.",
        "Worlds saved in 1.0.6 no longer open in 1.0.5."
      ]]
    ]}
  ],

  // Factory planner defaults. One recipe per product: kg in and kg out per cycle, seconds per cycle,
  // Relaxed price and kW. Cycle times, prices and kW are not readable from the 1.1.2 files: they come
  // from community guides dated December 2026 (see Sources on the page) that agree with each other and
  // with the constants that are readable (5 kg chamber batch, 1 + 1 -> 2 kg stone block).
  // The guides quote Standard prices; Relaxed is half of Standard (1.1.1 patch notes).
  planner: {
    beltKgPerMin: 480, // Mk 8, 1 kg capsules
    recipes: [
      { id: "dust", machine: "Packager", out: "Moon dust", outKg: 1, seconds: 0.35, inputs: [], src: "data" },
      { id: "sand", machine: "Pressure chamber", out: "Moon sand", outKg: 5, seconds: 12, price: 500, kw: 10, inputs: [["dust", 5]], src: "community" },
      { id: "stone", machine: "Stone press", out: "Moon stone", outKg: 2, seconds: 6, price: 1000, kw: 18, inputs: [["dust", 1], ["sand", 1]], src: "community" },
      { id: "gravel", machine: "Crusher", out: "Stone gravel", outKg: 2, seconds: 6, price: 2500, kw: 15, inputs: [["stone", 2]], src: "community" },
      { id: "refined", machine: "Crusher", out: "Refined stone", outKg: 2, seconds: 8, price: 2500, kw: 15, inputs: [["gravel", 2]], src: "community" },
      { id: "glass", machine: "Furnace", out: "Lunar glass", outKg: 2, seconds: 10, price: 4000, kw: 30, inputs: [["sand", 1], ["stone", 2]], src: "community" },
      { id: "panels", machine: "Forming press", out: "Glass panels", outKg: 2, seconds: 15, price: 6000, kw: 25, inputs: [["glass", 2]], src: "community" }
    ]
  },

  unknowns: [
    "Anything tagged Community is not confirmed from the game files: machine cycle times, prices, power draw and sell prices. The game sets these in code, so they are not readable as constants.",
    "Packager price and power draw.",
    "Capsules a minute for belt Marks 2 to 7. Guides give 30 a minute for Mk 1.",
    "Whether a 2 kg block or product takes one belt slot or two. The planner counts belts in kg, which is the cautious reading.",
    "Solar output per panel, and the length of the lunar day and night in play time."
  ]
};
