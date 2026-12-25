// Signal and Static: every guide and coach string, in one table (16 Dec 2026, 0.9.0-beta.19, brief item 6), so that
// scripts/localize.py in the marketing project can pick them up later. Nothing here is translated yet. Rule: each guide
// line is 12 words or fewer (HINT_MAX_WORDS) and names the exact button; the ui.js overlay shows it at 16 px or more.
// sim.js reads `hint` for the STAGES lines (with its own copy as the fallback in a bare test), ui.js reads the rest.
(function (root) {
  'use strict';
  var T = {
    HINT_MAX_WORDS: 12,
    // the opening card: one sentence of story, one button
    welcome: { line: 'Caret here. Build an Extraction Hub to wake the base.', button: 'Start', off: 'Turn hints off', offNote: 'You can change this later in Settings, under Caret hints.', offDone: 'Hints off. Settings, Caret hints, brings them back.' },
    // STAGES hints, by step id: one line, the exact button named
    hint: {
      0: 'Tap Hub. Shortens every Hauler trip: +30% Alloy.',
      1: 'Tap +1 Hauler until you have four.',
      2: 'Tap Barracks, then Dropships, and place each one.',
      3: 'Tap Barracks, then Train squads.',
      4: 'Tap Raid, then pick Rustwall Outpost.',
      5: 'Tap Spire to build it, then decrypt one upgrade.'
    },
    // the three paragraphs of the old welcome card, each now said once, when its system first appears
    tips: {
      build: 'Actions: Q, W, E, R, T, Y, or 1 to 6 (Settings).',
      buildTouch: 'Pick a building. Its actions sit in one row.',
      earn: 'Haulers and Cell Runners earn. Workers and research speed things up.',
      raid: 'Fill a dropship, then raid a STATIC base.'
    },
    // the one "Next:" line (item 23): 8 words or fewer, by guide step; after the guide it shows the open goal's own label
    nextLabel: 'Next:',
    next: { 0: 'build the Extraction Hub', 1: 'add Haulers to four', 2: 'build Barracks and Dropships', 3: 'train squads for Dropship Alpha', 4: 'raid Rustwall Outpost', 5: 'build the Spire, decrypt one upgrade' },
    nextRaid: 'win this raid',
    // the Pipeline coach (item 3): three beats of one line each, each pointing at its control; shown the first time the
    // Pipeline opens on a save that has not seen it (new saves, and old saves that are past the guide: item 5)
    pipe: ['Left side: where this engine gets its resource.', 'Press the fill bar on the right to feed it.', 'This engine boosts troop damage.'],
    // Research coach (item 5): one beat, the first time Research opens on a save that never started a project
    research: ['Pick an upgrade, then press Decrypt to start it.'],
    replay: { label: 'Replay guide', done: 'Guide coaches and first-meeting panels will show again.' },
    // beta.20 item 7: a first-visit coach for every menu. Each is at most three one-line beats of 12 words or fewer, each
    // pointing at its control. Shown once per menu after the guide (S.coachSeen[id]); one tap skips it and marks it done.
    coachNext: 'Next',
    coachName: { base: 'Base', world: 'World Map', proving: 'Proving Grounds', galaxy: 'Star Chart', pipeline: 'Pipeline', workshop: 'Workshop', research: 'Research', crew: 'Crew', intercepts: 'Intercepts', dome: 'Dome', command: 'Rollback', record: 'Record', doctrine: 'Doctrine', locker: 'Locker', seedbank: 'Seedbank', exchange: 'Exchange', settings: 'Settings' },
    coach: {
      base: ['These tabs pick a building.', 'Each building keeps its actions in one row.', 'The bottom bar moves between Base, Raid, Grow and Legacy.'],
      world: ['Pick a STATIC base from this list.', 'Raid sends your ready dropships at the recommended base.', 'Fleet shows ready ships. Manage ships opens the Strip.'],
      proving: ['Test bases are tougher than anything on Kerros.', 'Raids here cost nothing and lose nothing.', 'Generate makes a fresh set.'],
      galaxy: ['Each system is a world you can take.', 'Every system you hold raises your income.', 'Tabs above switch between Systems and Factions.'],
      workshop: ['Refits are instant and have no level cap.', 'Tap +1 to buy. The ×10 bar buys in bulk.', 'The Armory below holds hardware from raids.'],
      research: ['Research takes real time, even offline.', 'Start the recommended project here.', 'Every other project is in these branches.'],
      crew: ['Slot a Subroutine into a system for a bonus.', 'Slotted Subroutines earn XP and level up.', 'Expeditions send crew out for loot.'],
      intercepts: ['Each copy you hold adds a small bonus.', 'Spend a Decode Charge to make a level permanent.', 'Overwriting bases earns Decode Charges.'],
      dome: ['Pick a strain for each bed.', 'Beds grow on their own, even offline.', 'Composting resets beds for permanent Genome.'],
      command: ['Rollback restarts the run for permanent bonuses.', 'It pays Doctrine Points, spent on the Doctrine tab.', 'Standing Order shapes what happens while you are away.'],
      record: ['Milestones here pay Commendations.', 'Spend Commendations in the Locker tab.', 'Gold medals pay the most.'],
      doctrine: ['Doctrine Points buy permanent upgrades.', 'Each upgrade has several levels.', 'Every Rollback earns more points.'],
      locker: ['Commendations buy permanent upgrades.', 'Head Start lifts every refit each run.', 'Record milestones and Trials pay Commendations.'],
      seedbank: ['Genome buys permanent Dome upgrades.', 'Compost the Dome to earn Genome.', 'Everything here survives Rollback.'],
      exchange: ['Relay Credits come home with expeditions.', 'They buy berths, bunks and crew power.', 'Repeat sends the crew out again on its own.'],
      settings: ['Sound, music and text size are here.', 'Export Save keeps a backup code.', 'Play stats stay off unless you turn them on.']
    },
    pipeNext: 'Got it',
    pipeSkip: 'Skip',
    // first-meeting panel for a building or an engine (item 4): what it does, what it costs, what it gives
    meet: { cost: 'Costs', gives: 'Gives', fuel: 'Fuel it', free: 'nothing: it earns its keep', got: 'Got it', q: '?', qtip: 'Show this card again' },
    // the Power Station's card (beta.22, ruling 88): shown the first time its tag is tapped, and again on every tap
    vent: { name: 'Power Station', line: 'Cell Runners carry charged power cells from here to your relay', free: 'nothing: it never runs dry', gives: 'Power for every Cell Runner you hire' },
    // what changed, shown once per version to a returning player (item 65). A new id shows it again
    news: { id: 'beta.54', title: 'What’s new', close: 'Close', lines: [
      'In calls, every answer is typed out and spoken. New: a log of the call, and text speed in the settings.',
      'A faction you have a treaty with no longer attacks your base.',
      'Tank shells and rockets now fly where the barrel points.',
      'New in the Workshop: Signal Reserve raises your maximum Signal in raids.',
      'The sign over a Surge stands still. Supply Pods no longer land inside buildings.',
      'Attacks on your base come in waves: two at first, then three. Every fifth attack brings a boss.'
    ] },
    // the Lantern is the capital ship (item 13): named once as such wherever it first appears; the name never changes
    lantern: { header: 'Lantern · capital ship', tip: 'The Lantern, your capital ship, fires broadcasts in raids.', card: 'Broadcasts fire from the Lantern, your capital ship.',
      help: 'SIGNAL’s capital ship. It holds station off the base and fires broadcasts, which cost Signal.', term: 'Lantern', tag: 'Lantern (capital ship)' },
    // action keys (items 10 and 11): keycaps or a plain list, never a spaced word
    keys: { label: 'Action keys', grid: 'Q, W, E, R, T, Y (grid)', numbers: '1 to 6 (numbers)', note: 'With numbers chosen, W, A, S and D also pan the camera. Arrow keys always pan.' },
    // the World Map's system card: one line (item 11)
    worldCard: 'Pick a base, press Raid, then land your squad.',
    // beta.19 guide fix (16 Dec 2026): the card follows the real state. {t} is a m:ss time left, {n} a Beryl price.
    // Every line stays at 12 words or fewer once {t} and {n} are filled in. Waits say so, count down and go on by themselves.
    state: {
      build: { refinery: 'The Rigger is building the Hub. {t} left.', barracks: 'The Rigger is building the Barracks. {t} left.', hangar: 'The Rigger is building the Dropship Strip. {t} left.', lab: 'The Rigger is building the Spire. {t} left.' },
      haulWait: 'Haulers are building. {n} of 4 ready.',
      earn: 'Your Haulers earn it: {n} more Alloy for the {b}.',
      cmdTab: 'Tap the Command tab first.',
      showConsole: 'Tap Show Console first.',
      barracksNext: 'Dropships unlock when the Barracks is done.',
      hangar: 'Tap Dropships, then place it inside the base area.',
      fillTab: 'Tap the Barracks tab, then Train squads.',
      fillGo: 'Tap Train squads.',
      fillWait: 'Squads are training, {t} left. The next step starts by itself.',
      fillShort: 'Earn more Alloy or Power, then tap Train squads.',
      beryl: 'Optional: Finish all training now for {n} Beryl.',
      berylBuild: 'Optional: Finish it now for {n} Beryl.',
      mapPick: 'Tap Rustwall Outpost.',
      mapPlan: 'Tap Raid on Rustwall Outpost.',
      spireBuilt: 'The Spire is built. Tap the Research tab.',
      spireUpgrade: 'Tap an upgrade to decrypt it.',
      decrypting: 'Decrypting an upgrade. {t} left.'
    },
    // the placing bar (D7, D9): where a building may go, said in the same words as the error
    place: { touch: 'Tap in the base area, then Build', mouse: 'Click in the base area · Esc to cancel', blocked: 'Blocked: {reason}' },
    // what the sim says when a spot is refused (sim.js canPlaceBuilding reads these)
    refuse: { outside: 'Outside the base area.', stripFree: 'Kept clear for the Dropship Strip.', strip: 'Too close to the Dropship Strip.' },
    // Replay guide (D6): the six steps run once, on a new save. What the button really does is clear the tip marks.
    replayTips: { label: 'Show tips again', done: 'Tips will show again.', note: 'The six guide steps run once, on a new save.' },
    // beta.23 (ruling 105, wave B). Every line is 12 words or fewer (HINT_MAX_WORDS).
    // item 16: what a new save reveals, one line per guide step done (the key is the number of steps done), shown once with a glow
    reveal: { line: { 1: 'New: Haulers and the Pipeline', 2: 'New: Barracks, Dropships, Cell Runners', 4: 'New: Data, spent on Research', 5: 'New: Salvage and the Research Spire', scout: 'New: Turret' } },
    // item 17: the step's pay, said at once as the numbers fly into their counters; {n} is the step number, {gain} the list
    win: { toast: 'Step {n} done: {gain}', next: 'Next up' },
    // item 18: the first raiders' warning, with a pointer on the Turret; {t} is the seconds left
    scout: { warn: 'Scouts arrive in {t} s. Build a Turret here.', built: 'Scouts arrive in {t} s. Your Turret is going up.', ready: 'Scouts arrive in {t} s. Your Turret is ready.',
      tag: 'Scouts', bold: 'Turret' },
    // item 25: commanding units in the first raid, one beat per line, each on its own control (touch says tap, mouse says click)
    raidBeat: {
      launch: { touch: 'Tap Launch to land your squad.', mouse: 'Click Launch to land your squad.', bold: 'Launch' },
      select: { touch: 'Tap a squad to select it.', mouse: 'Click a squad to select it.', key: 'Key: 1', bold: 'squad' },
      move: { touch: 'Tap ground to move directly.', mouse: 'Right-click ground to move directly.', key: 'Right-click ground', bold: 'ground' },
      attack: { touch: 'Tap a building to focus fire.', mouse: 'Right-click a building to focus fire.', key: '', bold: 'building' },
      all: { touch: 'Select all squads', mouse: 'Select all squads', key: 'Key: A', bold: 'Select all squads' },
      // ruling 316: an optional, fading tip, never a step. No "pull": that word belongs to the raid's Pull Out button
      retreat: { touch: 'Retreat sends a hurt squad to cover. Tap Auto or a target to send it back in.', mouse: 'Retreat sends a hurt squad to cover. Click Auto or right-click a target to send it back in.', key: 'Key: X', bold: 'Retreat' },
      retreatPick: { touch: 'Select the hurt squad to retreat just that one.', mouse: 'Select the hurt squad to retreat just that one.', bold: 'hurt squad' },
      autoBack: { touch: 'Tap Auto or a target to send the squad back in.', mouse: 'Click Auto or right-click a target to send the squad back in.', bold: 'Auto' },
      hold: { touch: 'Hold keeps a squad where it stands.', mouse: 'Hold keeps a squad where it stands.', key: 'Key: H', bold: 'Hold' },
      auto: { touch: 'Auto lets a squad pick its own targets.', mouse: 'Auto lets a squad pick its own targets.', bold: 'Auto' },
      n: '{n} of 4'
    },
    step: '{n} of {total}',
    skip: 'Skip guide',
    // pointer labels per step (what to press), shown in bold in the bubble
    do: { 0: 'Hub', 1: '+1 Hauler', 2: 'Barracks', 3: 'Train squads', 4: 'Raid', 5: 'Spire' }
  };
  root.SNS_GUIDE_TEXT = T;
})(typeof globalThis !== 'undefined' ? globalThis : window);
