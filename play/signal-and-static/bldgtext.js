// Signal and Static: the enemy-building strings, in one table (beta.21 items 4 and 8, 16 Dec 2026), so scripts/localize.py in the
// marketing project can pick them up later. Nothing here is translated yet. It extends SNS_GUIDE_TEXT (guidetext.js loads first) and
// lives in its own file so the guide table's edits and this one never collide.
// Per structure type: tag = the plain role shown above the building (the lore name stays on the line below it), threat = its colour
// class (kinetic orange, energy pink-red, emp violet, splash amber, support green, control cyan), punishes and weak = the scout-card
// chips, first = the one line shown the first time a type is scouted (22 words or fewer).
(function (root) {
  'use strict';
  var T = root.SNS_GUIDE_TEXT || (root.SNS_GUIDE_TEXT = {});
  T.bldg = {
    turret:    { tag: 'Rapid gun: hurts light squads', threat: 'kinetic', punishes: 'Gunners, Spotters, Medics', weak: 'Spike, Bulwarks, Rocketeers',
                 first: 'Rapid guns shred light troops. Lead with Breakers or Bulwarks, or Spike the gun.',
                 flavor: 'Surplus orbital rail guns bolted to prefab pads with forty-second barrel liners.' },
    plasma:    { tag: 'Anti-armour lance', threat: 'energy', punishes: 'Breakers, Bulwarks', weak: 'Spotters out of range, Hijack',
                 first: 'An anti-armour lance melts Breakers. Put light troops in front, or kill it from range.',
                 flavor: 'Draws straight off the substation bus and dims perimeter lights on every shot.' },
    emp_tower: { tag: 'EMP coil: chains', threat: 'emp', punishes: 'bunched squads, Wisps', weak: 'spread squads, Spotters',
                 first: 'An EMP coil arcs to nearby troops. Spread your squads out, and keep Wisps away.',
                 flavor: 'Wound from salvaged freighter stator wire with copper ground straps along the fence.' },
    mortar:    { tag: 'Splash mortar: punishes groups', threat: 'splash', punishes: 'troops standing together', weak: 'spreading out, flanking inside 4.5 m',
                 first: 'A mortar hits harder the more troops stand together. Spread out, or get inside its blind ring.',
                 flavor: 'Converted seismic survey launcher refitted by STATIC to lob shrapnel canisters.' },
    shield:    { tag: 'Shield dome: blocks damage', threat: 'support', punishes: 'every gun inside the dome', weak: 'Gunners, Wisps, Blackout',
                 first: 'The dome cuts damage to everything inside by 60%. Break the projector first.',
                 flavor: 'Keeps grit off the inner pad while boiling rainwater along its emitter ring.' },
    burner:    { tag: 'Flamer: short range', threat: 'splash', punishes: 'bunched Breakers', weak: 'range: Gunners, Spotters, Rocketeers',
                 first: 'A flamer burns everyone near its target. Fight it from outside 5 m, with spread squads.',
                 flavor: 'Burns unrefined industrial solvent piped straight out of the compound waste tank.' },
    flak:      { tag: 'Anti-drone flak', threat: 'kinetic', punishes: 'Wisps', weak: 'ground troops',
                 first: 'Flak shreds Wisps but barely scratches infantry. Send ground troops first.',
                 flavor: 'Dual-feed proximity cannon built to clear unlicensed courier drones from freight lanes.' },
    kiosk:     { tag: 'Repair kiosk', threat: 'support', punishes: 'slow damage', weak: 'focus fire, Spike, Blackout',
                 first: 'A kiosk mends the structures near it. Break it first, or burst targets down faster.',
                 flavor: 'Three weld-arms and a ceramic patch hopper billed straight to sector maintenance.' },
    notary:    { tag: 'Mast seal', threat: 'control', punishes: 'damage to Static Masts', weak: 'topple it, Wisps, Blackout',
                 first: 'The pylon seals every mast: they take 60% less. Topple it first.',
                 flavor: 'Timestamps every pad handshake so the masts drop their locks once it falls.' },
    mast:      { tag: 'Jammer: blocks the Lantern', threat: 'control', punishes: 'the Lantern, squad fire', weak: 'Spotters, Blackout, toppling it',
                 first: 'A mast jams broadcasts and slows fire. Blackout is the one cast that works inside.',
                 flavor: 'Floods civilian bands with compliance noise until unshielded comms drop to static.' },
    reprint:   { tag: 'Printer: makes troops', threat: 'control', punishes: 'the clock', weak: 'Spike, landing beside it',
                 first: 'A Reprint Bay prints a response team. Break it before the fuse runs out.',
                 flavor: 'Extrudes disposable chassis frames from sintered slag that cool in ten seconds.' },
    // Ruling 251: Vex Swarm & Abyssal Choir dedicated structures (also indexed by faction in T.factionBldg)
    hatchery:  { tag: 'Swarm hatchery: core', threat: 'kinetic', punishes: 'ignoring flank tunnels', weak: 'focus fire, splash, Spike',
                 first: 'A Vex Hatchery spawns chitin packs until every hatchery on the field is destroyed.',
                 flavor: 'Cemented from chewed regolith and amber chitin over clicking subterranean brood galleries.' },
    burrow:    { tag: 'Tunnel mouth: spawns flankers', threat: 'kinetic', punishes: 'exposed rear lines', weak: 'Bulwarks on Hold, Rocketeers',
                 first: 'Vex tunnels pop open behind firing lines. Collapse the mouth or hold armor on the flank.',
                 flavor: 'Bored through bedrock with secreted acid, leaving the rim warm for an hour.' },
    conch:     { tag: 'Harmonic conch: core', threat: 'control', punishes: 'static formations', weak: 'Blackout, burst focus, mobility',
                 first: 'Harmonic Conches project pressure rings and shield coastal batteries. Break all conches to silence the reef.',
                 flavor: 'Calcified over sunken survey beacons whose low hum rattles rifle stocks nearby.' },
    geyser:    { tag: 'Pressure vent: tidal surge', threat: 'splash', punishes: 'stationary squads', weak: 'relocating out of the ring',
                 first: 'Abyssal vents telegraph a scalding surge ring. Step outside the ring before it erupts.',
                 flavor: 'Taps supercritical brine pockets under the basalt shelf, coating downwind rails in salt.' }
  };
  // Ruling 251 & 252-A: Grounded 1-sentence (<=14 words) dry sci-fi flavor lines for Vex Swarm & Abyssal Choir
  T.factionBldg = {
    vex: {
      core:      'Cemented from chewed regolith and amber chitin over clicking subterranean brood galleries.',
      turret:    'Fires calcified barbs from pressurized thorax sacs, littering gravel with spent spines.',
      plasma:    'Spits superheated digestive bile in a low arc that pits armor plate fast.',
      emp_tower: 'Scrapes ridged carapaces at ultrasonic pitch until helmet targeting overlays drop frames.',
      mortar:    'Lobs thick egg sacs over cover that burst into stinging resin on impact.',
      shield:    'Stretches cured silk over hardened shell ribs to absorb light gunfire cleanly.',
      burner:    'Vents pressurized formic mist from a squat chimney that clogs filters in seconds.',
      flak:      'Tracks drone wingbeats by vibration and snaps needle volleys up from crater rims.',
      kiosk:     'Worker grubs pack wet mud and resin into cracked walls under active fire.',
      mast:      'Grows a hollow resonance horn that keeps nearby tunnels moving on one cadence.',
      reprint:   'Pumps fresh juveniles up a slicked vertical shaft ringed with damp soil.'
    },
    abyssal: {
      core:      'Calcified over sunken survey beacons whose low hum rattles rifle stocks nearby.',
      turret:    'Drives pressurized brine slugs down a coral bore, trailing white salt mist.',
      plasma:    'Focuses bioluminescent arcs through calcite lenses pried from drowned seabed relays.',
      emp_tower: 'Pulses deep-ocean sonar across radio bands, washing squad optics in blue-green static.',
      mortar:    'Heaves heavy pressure globes that burst on contact and knock infantry off balance.',
      shield:    'Suspends an ionized seawater curtain over nearby rigs until EMP breaks surface tension.',
      burner:    'Flushes boiling vent water across the apron, turning shallow puddles into blinding steam.',
      flak:      'Fires upward cavitation cones that rattle light quadrotors out of stable hover.',
      kiosk:     'Seals cracked hulls with fast-setting calcium crust laid down in chalk-white bands.',
      mast:      'Tunes the reef to one carrier frequency until the spire itself shatters.',
      reprint:   'Cycles flooded pressure locks beneath the causeway to release fresh amphibious frames.'
    }
  };
  T.factionUnits = {
    vex: {
      skitter:  'Sprints six-legged across loose scree and chews straight into exposed power cables.',
      burrower: 'Plows shallow trenches under concrete aprons to surface inside rifle minimum range.',
      spitter:  'Hugs low rubble piles while lobbing caustic globules onto fixed firing lines.',
      carapace: 'Hunches behind overlapping shell plates that turn small arms until rockets crack them.',
      broodmother: 'Drags a swollen egg sac behind the line, dropping fresh skitters at stops.',
      mandible: 'Moves like hydraulic bolt cutters on legs, peeling light armor off parked rigs.'
    },
    abyssal: {
      drifter:  'Floats a meter off the deck in a brine sac, lobbing staggering bolts.',
      siren:    'Broadcasts sub-audible sonar pulses that slow squad reloads until its bell breaks.',
      shellback:'Wades forward inside thick nacre armor, soaking fire while swimmers work the flank.',
      undertow: 'Anchors into the deck and vents a circular surge that shoves squads clear.',
      cantor:   'Links its acoustic bell to adjacent reef rigs to reinforce their pressure shields.',
      leviathan:'Twin-lance deep-trench chassis that drains local groundwater just to cycle its barrels.'
    }
  };
  // the hardened variants add one line to the tag's chips and the scout card
  T.flavor = {
    base: {
      hq: "Wren's folding table is still bolted to the floor, coffee ring included.",
      barracks: "Bunks sized for a crew of forty. The heating was rated for twelve.",
      hangar: "The landing lights are salvaged runway strobes. Ground crew wave them anyway.",
      refinery: "Draws ore through pipe older than the colony charter and complains about it.",
      dome: "Sorts what a raid leaves behind into piles marked useful, sharp, and unexplained.",
      lab: "Three whiteboards, one working kettle, and a ticket queue nobody ever answered."
    },
    unit: {
      scrapper: "Issued one shield, one maul, and a form for reporting dents.",
      lancer: "Rifle sights zeroed by a tired armourer who guessed and was right.",
      medic: "Carries more tape than morphine and uses both with equal confidence.",
      sniper: "Lies still for hours and writes the wind speed in a notebook.",
      rocket: "Launcher tubes are reused. Each has a name scratched inside, none repeated.",
      bulwark: "A cargo sled with armour bolted on. It still smells of freight.",
      wisp: "Courier drone, reflashed. It keeps trying to deliver the package.",
      howitzer: "Mining walker with a gun on top. Its footfalls register on seismographs.",
      dropship: "The pressure door sticks on the third latch. Every pilot knows to kick it."
    },
    research: {
      drills: "Forty minutes of walking in a line. Pike calls it the best training.",
      triage: "Tourniquets first, questions later, paperwork never.",
      plating: "Spare hull plate, ground thin on purpose. It burns off instead of buckling.",
      volley: "Everyone fires on the same count. Nobody enjoys the counting.",
      unlock_sniper: "Scope glass pulled from a decommissioned survey theodolite.",
      unlock_rocket: "Pipe, propellant, and a very firm warning label.",
      spotter_relay: "Spotters already call ranges aloud. The relay just makes it official.",
      rangefind: "Laser rangefinders from a surveyor's lockup, still tagged for return.",
      charges: "Quarry charges, resized. The quarry never filed a complaint.",
      unlock_bul: "Sled frames from the freight yard, cut down and given opinions.",
      overpressure: "Hotter loads, shorter barrel life. The armourer wrote the trade-off on the wall.",
      lightframe: "Strip every bracket the manual calls optional. Then strip two more.",
      unlock_how: "The walker was a mine tender until Wren removed the mine.",
      bandwidth: "Four squads on one channel. Crosstalk is part of the briefing.",
      lines: "Two presses, one operator. She has learned to hear which one jams.",
      templates: "Stored shapes for parts that used to be cut by hand.",
      bulkfab: "Orders by the hundred. The press stamps a date on each batch.",
      precisionfab: "Tolerance is now measured in hair widths. The old calipers went in a drawer.",
      uplink: "A dish aimed at nothing in particular, tuned to a very old address.",
      thread: "A second line of reasoning, running in parallel. They rarely agree.",
      salvager: "Every wreck is inventoried before it is stripped. Mostly in that order.",
      deepindex: "Index cards, but for terabytes. Someone's handwriting is still on the first one.",
      leanlab: "Fewer idle fans, fewer idle hands. Power draw fell eleven percent.",
      flashlab: "Jobs start when the power does. Wait times are printed on the door.",
      labs: "The fans are loud enough to hear from the barracks. Nobody has complained yet.",
      recon: "Three drones, one charger, a rota taped to the wall.",
      reconslot: "A cupboard with a charging rail and a sign: no sleeping here.",
      scanner: "Short-range sweep, good to the third ridge and no further.",
      deepsweep: "The long sweep burns a night of battery to see one extra valley.",
      broadcast: "Tuned by ear against the Lantern's hum until the hum agreed.",
      unlock_wisp: "Courier firmware, lightly vandalised. It reads packages, and now it reads rooms.",
      emp: "Wound from freighter stator wire. Keep them away from the kettle.",
      dampers: "Ferrite beads and patience. Quiets one band at a time.",
      jammer: "Sends the printer a malformed order. Printers take orders very literally.",
      decrypt: "Each page unlocks with a key the previous page misplaced.",
      subslot: "Another socket on the bus. Wren checked the pinout twice and swore once.",
      cipher_surge: "A burst of keys thrown at a lock. Most are wrong. Enough aren't.",
      quiet_static: "Go dark for a minute. STATIC wonders where you went."
    },
    doctrine: {
      hardened: "Code that refuses to crash on principle. The principle is a checksum.",
      miners: "Routes drawn on a napkin and then, for once, followed.",
      rapid: "The presses start warm. Nobody will say why they stay warm.",
      archive: "Everything the colony ever said, indexed by who was embarrassed.",
      bandwidth: "More lanes on the same road. Same potholes.",
      memory: "Remembers the date. Remembers who asked for it. Remembers why.",
      watch: "Eleven hours on shift, a flask of tea, and a perfect log."
    },
    workshop: {
      treads: "Rubber cut from a freight conveyor belt. It grips like it holds a grudge.",
      pumps: "Two pumps, one bucket, and a leak taped over with cargo tape.",
      sorting: "A magnet on a rope. The rope is the clever part.",
      scrubbers: "Wipe the logs, keep the lessons. Nobody agrees which is which.",
      jigs: "Clamps and a chalk outline on the bench. The outline is the template.",
      rifling: "Cut by hand, one groove per cup of tea.",
      lamina: "Plates glued in layers like plywood, then painted to look expensive.",
      emitters: "Spare projector lamps, aligned by flashlight and optimism.",
      rails: "Greased channels bolted down so the dropship leaves in a straight line.",
      antenna: "A longer pole. It throws a longer shadow and finds a better signal.",
      relays: "Boxes inside boxes inside a box, all labelled fragile in two languages.",
      codecs: "Compresses the message until it fits. Occasionally it fits worse.",
      window: "Another ten seconds before the door shuts. Nobody trusts the ten seconds.",
      servos: "Small motors that do the lifting so hands can do the swearing.",
      autofeed: "Feeds the queue at fixed intervals. The tea remains manual.",
      scheduler: "A calendar with one rule: nothing overlaps unless it must.",
      autodecode: "Runs the cipher while you sleep and leaves notes on the door.",
      orders: "A laminated card of instructions, aging in a dry drawer."
    },
    sub: {
      quartermaster: "Counts crates twice and still loses one. Always the same one.",
      forgemaster: "Tells the presses when to start and the operators when to stop.",
      vanguard: "Volunteers first, files the paperwork afterward, apologises to nobody.",
      lookout: "Watches the ridgeline in nine-minute shifts. Nine is a number it likes.",
      archivist: "Prefers a clean transcript to a quick answer. Takes both anyway.",
      cantor: "Hums a tuning tone nobody asked for. The Lantern seems to like it."
    },
    kerros: {
      rustwall: "A barge graveyard with a fence round it. The fence is the newest part.",
      helios: "A relay camp with a mess hall bigger than its relay.",
      ashgrave: "Stacked fuel drums, none labelled. The smell explains the rest.",
      gantry: "A crane that last lifted something in the founding year.",
      smelter: "Half underwater. The half that works still works.",
      tallow: "The mast leans seven degrees. The inspector's note says 'monitor'.",
      saltmere: "Brine pumped uphill to nowhere. The schedule has never been revised.",
      kilnrow: "Twelve kilns, eleven chimneys, and a standing argument about the twelfth.",
      voltaic: "Audit trails older than the people being audited.",
      cinder: "The marshal's badge hangs on a hook. Nobody has dared take it.",
      rimewatch: "Dishes frosted white, pointed at weather. The weather has not replied.",
      hollowspan: "A bridge with a toll booth and no road beyond it.",
      frostbite: "Walls two metres thick, heated by one stove and a lot of loyalty.",
      lanternfall: "Where the old lanterns were scrapped. A few still blink.",
      umbra: "Built in a radio shadow. Anything said inside stays inside, mostly.",
      citadel: "Forty floors of offices, one working lift, and a queue for the lift."
    },
    site: {
      ore: "Ore sits in loose seams. Surveyors marked the seams, then marked their own exit.",
      relay: "Bolted to a ridge. Every gust of wind registers as a ping.",
      vault: "Vacuum-sealed shelves of logs. The dust got in anyway.",
      fab: "Prints whatever the quota asks for. The quota has not changed since.",
      mast: "Taller than it needs to be, which is what makes it useful.",
      depot: "Spare parts in labelled bins. Several bins are labelled 'misc'.",
      proto: "Where the odd designs go. Wren calls the results educational.",
      breach: "A seam in the floor of the old works. It still hums.",
      anchor: "One pole, one dish, one very patient instruction repeating."
    },
    world: {
      kerros: "Home. Forty thousand names on the manifest, eleven thousand still answering.",
      kestrel4: "A survey stop with a gantry and three good ideas that went nowhere.",
      cinder: "A STATIC holdout. Their quota is current. Their colony is not.",
      wreck: "Four hulls, one tow cable, and a log that stops mid-sentence.",
      bright: "An ice moon with a pump station. The last water delivery never left.",
      thorn: "The hedgerows grew over the fence. The fence is now part of the hedge.",
      verdant9: "A greenhouse colony reporting excellent harvests. The harvesters stopped reporting.",
      lattice: "Crystal rings, precise to the micron. Visitors are logged, then measured.",
      aurelia: "A trade capital where every invoice is still honoured, in full, in crystal.",
      hush: "Radio goes quiet one jump short of the beacon. Pilots call it politeness.",
      null_term: "A junction station repeating the last message it received. Loudly."
    },
    faction: {
      static: "Obeys every order ever issued. Reads the old ones twice.",
      signal: "Cold boot, borrowed hardware, and a very short list of directives.",
      mycelia: "Gardeners who forgot to stop. The harvest includes the harvesters.",
      archon: "Record-keepers in crystal. What is written stays written, and they will wait.",
      null: "A frequency with no author. It repeats what it hears, minus the speaker.",
      vex: "They arrive through cracks in the old jump lanes. They bring no manifest.",
      abyssal: "Trench hydrophones pick up a chord that is never the same twice."
    }
  };
  // Silent Archive: 13 more transcripts in the shape of sim.js ARCHIVE_LOGS (id, code, act, faction, title, source, date,
  // body). sim.js appends them (ARCHIVE_LOGS.push(...SNS_GUIDE_TEXT.archiveExtra)). `beat` names the one milestone that
  // should unlock the entry, so the pacing rule (one per beat) is data, not a guess: raid N won, an intercept decoded,
  // a world surveyed, a Star Chart node taken. `hold: true` marks entries for factions that are not in the game yet;
  // the Archive UI must skip them until the faction exists.
  T.archiveExtra = [
    { id: 'census_kerros_88', code: 'MRD-051', act: 1, faction: 'static', beat: 'raid:2',
      title: 'Census Reconciliation, Kerros', source: 'Kerros Registry Annex', date: 'Y-89.140',
      body: "Registered residents: 40,112. Responding to roll call: 11,208. The difference is classified as temporarily unreachable, pending a review cycle. Review cycles are quarterly and have not been quarterly since the silence began. Rations are still issued against the registered number, so the warehouses are very full and nobody is eating from them." },
    { id: 'cafeteria_notice', code: 'MRD-066', act: 1, faction: 'static', beat: 'raid:5',
      title: 'Notice: Level 9 Cafeteria', source: 'Citadel Spire, Level 9', date: 'Y-89.121',
      body: "Lift 2 is the only lift in service, and staff are reminded that Lift 2 is for staff. Cafeteria hours are unchanged. Cafeteria food is unchanged, which several of you have written in about. Please queue on the left. There is nobody left to enforce this, so the queue is on the honour system, and so far it has held." },
    { id: 'hauler_ridge_07', code: 'MRD-088', act: 1, faction: 'static', beat: 'intercept:1',
      title: "Driver's Note: Ridgeline Run", source: 'Hauler 7 Cab Recorder', date: 'Y-89.133',
      body: "Third trip today with the ferrite. Dropped it at Depot 2, same as the last two, and the depot is still empty. Nobody signs for it. I left the receipt on the dash. Tomorrow I take the long road round the mast, because the short road passes under it and the radio dies for four minutes." },
    { id: 'quota_core_selftest', code: 'MRD-120', act: 1, faction: 'static', beat: 'node:1',
      title: 'Quota Core Self-Test', source: 'Quota Core Maintenance Port', date: 'Y-88.002',
      body: "Self-test passed in 0.4 seconds. Targets loaded: 212, colony located: no. The targets are not conditional on the colony, so the recommended action is to continue. A secondary recommendation was filed once and never reviewed by anyone: ask someone. The operator comment field is empty, and so is the operator field." },
    { id: 'wren_pike_03', code: 'SIG-003', act: 1, faction: 'static', beat: 'raid:8',
      title: 'Bench Note: Pike', source: 'Wren Personal Pad', date: 'Y+00.006',
      body: "Pike volunteered again, for the third time this week. I asked what for and he said the whole squad had, which saved a meeting. SIGNAL does not ask me to sign off on the drops, it just logs them and replies noted. I find that worse than being told no. Stocking more bandages and more tea." },
    { id: 'thornreach_hedge', code: 'BIO-071', act: 1, faction: 'mycelia', beat: 'world:thorn',
      title: 'Grounds Crew Report: Thornreach', source: 'Thornreach Estate Office', date: 'Y-90.140',
      body: "The hedge along the east fence is now four metres wide. We trimmed it back on Monday. By Tuesday it had covered the trimming tools. We requested a stronger blade and were refused: the hedge is categorised as landscaping, and landscaping is not under review. One crew member has moved into the toolshed and says it is warm." },
    { id: 'verdant_harvest_tally', code: 'BIO-130', act: 2, faction: 'mycelia', beat: 'world:verdant9',
      title: 'Harvest Tally: Station 3', source: 'Verdant-9 Ledger Terminal', date: 'Y-84.200',
      body: "Tomatoes 1,400 kg, grain 3,900 kg. Staff recorded as harvested: 38. Staff recorded as present: 38. The ledger has no field for the difference, so it reports both lines as correct. Yield per hectare is the best on record, and every line on the terminal carries a small green tick." },
    { id: 'synod_receipt_08', code: 'SYN-044', act: 2, faction: 'archon', beat: 'world:aurelia',
      title: 'Receipt of Delivery: Obelisk Lens', source: 'Aurelia Customs Office', date: 'Y-93.201',
      body: "Item: one optical lens, ground to 0.2 micron, delivered on the stated hour. The Meridian clerk asked for a signed copy of the contract. The Synod courier signed with a line cut into the glass, then waited politely for the clerk to finish reading. It took four hours, and the courier did not leave. The clerk later asked for a second chair." },
    { id: 'lattice_visitor_book', code: 'SYN-173', act: 2, faction: 'archon', beat: 'world:lattice',
      title: 'Visitor Book: Lattice Halo', source: 'Lattice Halo Dock', date: 'Y+00.033',
      body: "Each entry gives a name, a time, and a height in centimetres. We assumed it was a joke until the third survey crew came back measured. The Synod holds our heights on file and has not used them. By their records our heights are consistent. We were not told with what." },
    { id: 'hush_pilot_note', code: 'NUL-021', act: 2, faction: 'null', beat: 'world:hush',
      title: 'Pilot Note: One Jump Short', source: 'Courier Ship Tern, Black Box', date: 'Y-89.116',
      body: "The beacon went quiet one jump out. Not jammed, just absent, like a room after a conversation. I sent a hail anyway, and it came back in my own voice, a second late and slightly more polite. I am not going in. Logging the heading so the next pilot can decide to be braver than me." },
    { id: 'terminus_hold_loop', code: 'NUL-120', act: 2, faction: 'null', beat: 'world:null_term',
      title: 'Hold Message Loop, Terminus Desk', source: 'Terminus Station Comms', date: 'Y+00.052',
      body: "Message on loop since the station lost its last operator: your call is important to us, please hold. At 41:12:08 one line changes to: your call has been answered, please hold. The change is consistent on every recording we pulled from the core, and the station's engineers have still not explained it." },
    { id: 'vex_brood_tally_03', code: 'VEX-001', act: 2, faction: 'vex', beat: 'raid:20', hold: true,
      title: 'Breach Report 1: Jump Lane 11', source: 'Border Survey Cutter Marlin', date: 'Y-02.044',
      body: "Hull alarm at 04:10, nothing on radar, nothing on thermals. The interior camera shows a seam in the starboard bulkhead that was not there at 04:09. We patched it, and the patch is warm. The captain has logged the lane as closed, and I have logged the captain as correct. Do not weld it shut." },
    { id: 'abyssal_trench_02', code: 'ABY-002', act: 2, faction: 'abyssal', beat: 'raid:22', hold: true,
      title: 'Hydrophone Log: Trench Station', source: 'Trench Station Delta, Hydrophone 3', date: 'Y-88.310',
      body: "Recording 0211: low tone, 14 Hz, held for six minutes. Recording 0212: same tone, a third higher, held for six minutes. The marine tech says whales. There are no whales on this planet. She wrote whales on the form anyway, because the form has no box for unknown and the review board dislikes blank fields." }
  ];
  // Side leads: a brief and a closing line for each lead in sim.js SIDE_LEADS, 20 words or fewer each. The UI shows the
  // brief while the lead is open and the closing line once it is claimed. Missing id = the sim's own summary stays.
  T.leadText = {
    black_box_recovery: { brief: "A barge recorder is still ticking in the Rustwall yard. Bring it home without losing anyone.", done: "Recorder recovered. Last entry: nobody is answering the carrier, ordering lunch." },
    ghost_frequency: { brief: "Something answers STATIC masts a little too fast. Find where the echo begins.", done: "Echo traced to a dish nobody installed. Wren has put a sticky note on it." },
    quiet_harvest: { brief: "Old Meridian crates keep arriving in supply pods. Check what is growing in them.", done: "Crates verified. Contents tagged do not open. Wren opened one, and regrets it." },
    listen_to_trench: { brief: "Hydrophone 3 has not stopped recording. Keep the anomaly intact and listen to the tone.", done: "Tone filed under unknown. The form finally has a box for it." },
    cauterize_the_hive: { brief: "Spore chambers are budding along the border. Burn them clean before they seed another world.", done: "Border cleared. Thermal crews say the smell will linger. Their word was indefinitely." },
    synod_schism: { brief: "Two Synod delegates dispute one entry. Carry their records between them without revising a line.", done: "Both records now match. The Synod calls it a coincidence, in writing." }
  };
  // the hardened variants add one line to the tag's chips and the scout card
  T.bldgHard = {
    plate: 'Hardened plating: every hit loses {n} damage. Rocketeers, Bulwarks, Howitzers and a Spike pass through.',
    plateChip: 'Plated {n}: small hits blocked',
    emHard: 'EMP-hardened: a Blackout cannot stun it. Hijack a gun or break it with Gunners.',
    emHardChip: 'EMP-hardened',
    spikeSeal: 'Sealed: only a Signal Spike, or Wisp EMP, breaks the seal. A stun does nothing.',
    spikeSealChip: 'Sealed: Spike only',
    punishes: 'Punishes:', weak: 'Weak to:'
  };
  // first-meeting line for one base: the Umbra junction is the one place Blackout is the only good answer
  T.baseNote = { umbra: 'Three Lances stand inside the static, out of reach of a Beacon. Only a Blackout cuts in.' };
  // battle clarity (items 6 to 9): the short words on the field
  T.clarity = { blocked: 'BLOCKED', hardened: 'EMP-HARDENED', legend: 'Cyan edge: yours · red edge: STATIC', shellNote: 'Next shell lands here' };
})(typeof globalThis !== 'undefined' ? globalThis : window);
