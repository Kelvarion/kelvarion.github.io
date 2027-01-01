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
      0: 'Tap Build Hub. Shortens every Hauler trip: +30% Alloy.',
      1: 'Tap Hauler until you have four.',
      2: 'Tap Build Barracks, then Build Dropships.',
      3: 'Tap the Barracks, then Fill.',
      4: 'Tap Raid, then pick Rustwall Outpost.',
      5: 'Tap Build Spire, then start one research.'
    },
    // 25 Dec 2026, the first hour: after a lost raid and at a base that is too strong, one button leads to the step that makes
    // the squads tougher today (ui.js toughStep measures it with the rules' own read). Every line has 12 words or fewer.
    tough: { btn: 'Make squads tougher', tag: 'Tougher squads', cost: 'Cost: {c}.', miss: 'Missing: {m}.', missPower: 'Missing: {m}. More Cell Runners bring it faster.', runner: 'Tap Runner. Each Cell Runner brings more Power.', runnerBold: 'Runner', runnerTip: 'Missing: {m}. That is {t} of waiting.', runnerEnd: 'Power comes faster now. The rest takes {t}.', seatsEmpty: 'Seats empty',
      gain: 'This base needs {a} times your squads. After it: {b}.', fair: 'After this step you can win here.', costTap: 'First tap: {c}.', gainTaps: 'This base needs {a} times your squads. After {t} taps: {b}.', fairTaps: 'After {t} taps you can win here.', later: 'Bigger step: {n}. Missing: {m}.',
      say: { fill: 'Fill the empty seats. Full squads fight better.', ship: '{n} brings one more squad to every raid.', seat: 'More seats carry more troops in every raid.',
        fuel: 'Squad Drill gives every squad more health and damage.', research: 'Research {n}: every squad fights better.', refit: '{n} makes every squad stronger.' },
      go: { fill: 'Tap Fill. Full squads fight better.', ship: 'Tap Build ship {i}. It brings one more squad.', seat: 'Tap Upgrade. More seats carry more troops.',
        fuel: 'Tap Add Training Gear. Every squad gets tougher.', research: 'Tap Start. Every squad fights better after it.', refit: 'Tap +1. Every squad gets stronger.' },
      bold: { fill: 'Fill', ship: 'Build ship {i}', seat: 'Upgrade', fuel: 'Add Training Gear', research: 'Start', refit: '+1' },
      first: 'Tap Add Training Gear. Fuel is a boost that stays.', firstTag: 'Pipeline',
      fueled: 'Now +{p}%. The next base needs {a} times your squads.', fueledWin: 'Now +{p}% health and damage.', winLine: 'Your squads can win the next base. Tap Raid.', winBold: 'Raid', fueledAny: 'Now +{p}% health and damage for every squad.', enough: 'Enough for now. Keep the rest for your squads.',
      done: { fill: 'Your squads are filling up.', ship: '', seat: 'More seats are on the way.', fuel: '', research: 'Research runs. It goes on while you play.', refit: 'Done. Every squad is stronger.' },
      bay: 'In the raid: break the Reprint Bay first. It makes troops.',
      medic: 'Its core sends a purge pulse that wipes out squads without Medics. Field Teams have Medics.', medicSay: 'Switch to Field Teams. Their Medics heal the purge pulse.', medicBtn: 'Switch to Field Teams',
      needs: 'Needs about {n}x your squads', needsBig: 'Needs far more squads', hard: 'Even fight with full squads', hardWhy: 'Fill every seat first. Then it is an even fight.', fillFirst: 'Your squads can win this once every seat is filled.', fillBtn: 'Fill squads', trainLeft: 'New squads are training: {t} left.', firstLoss: 'First losses train twice as fast.', firstWait: 'New squads need {t}.', squads: 'Your squads', refill: 'Refill squads, {t}', finish: 'Finish now, {n} Beryl', filling: 'Your squads fill up: {t}. Then tap Raid.', short: 'New squads need more {m}.', finished: 'Squads ready for {n} Beryl. Tap Raid.', trainNow: 'The Barracks can finish them now for {n} Beryl.', trainBtn: 'Barracks', winTrain: 'Now +{p}%. Strong enough once your squads are trained: {t}.', needWhy: 'Needs about {n}x your squads with every seat filled.' },
    // the stars of a raid (25 Dec 2026): why a wiped raid has none, the rule of the third before the core falls, and the end of a won raid
    star: { wiped: 'Star 1 was reached. Stars count only if a squad comes home.', third: 'Star 3: destroy everything before the core falls', node: 'Node online · Your squads head home', razed: 'Heart destroyed · Your squads head home' },
    rollback: 'A Rollback restarts the campaign for a Rank you never lose. You choose when.',
    // what each resource is, where it comes from and what for: said once when it first comes in, and kept under Help
    res: {
      alloy: 'Alloy is metal. Haulers bring it. Buildings and squads cost it.',
      power: 'Power comes from Cell Runners. Squads and raids use it.',
      data: 'Data is knowledge. Raids pay it. Research costs it.',
      salvage: 'Salvage is scrap from raids. It buys better gear.',
      keys: 'Beryl is rare. Raids and tasks pay it. It ends waits.',
      isotopes: 'Isotopes come from worlds you own. They make worlds richer.',
      dp: 'Doctrine Points come from a Rollback. They buy upgrades that stay.',
      medal: 'Commendations come from the Record. The Locker takes them for upgrades.',
      credits: 'Relay Credits come home with expeditions. They help your crews.',
      biomass: 'Biomass grows in the Dome. The Dome uses it to grow more.',
      genome: 'Genome comes from composting the Dome. It buys Dome upgrades that stay.'
    },
    // the first visit to a screen before the third base is online
    early: { pipeline: 'These engines work alone, day and night. Fuel makes them stronger for good.', world: 'Pick a base, press Raid, then land your squad.', research: 'Data buys research. Each project makes you stronger for good.', workshop: 'Salvage buys better gear here. It lasts until a Rollback.' },
    pipeNew: 'New: the Pipeline, under Grow. Fuel makes your squads tougher.',
    // the three paragraphs of the old welcome card, each now said once, when its system first appears
    tips: {
      build: 'Keys: Q, W, E, R and T are these buttons.',
      buildTouch: 'Tap a building. Its buttons appear below.',
      earn: 'Haulers and Cell Runners earn. Workers and research speed things up.',
      raid: 'Fill a dropship, then raid a STATIC base.'
    },
    // the one "Next:" line (item 23): 8 words or fewer, by guide step; after the guide it shows the open goal's own label
    nextLabel: 'Next:',
    next: { 0: 'build the Extraction Hub', 1: 'add Haulers to four', 2: 'build Barracks and Dropships', 3: 'train squads for Dropship Alpha', 4: 'raid Rustwall Outpost', 5: 'build the Spire, start one research' },
    nextRaid: 'win this raid',
    // the Pipeline coach (item 3): three beats of one line each, each pointing at its control; shown the first time the
    // Pipeline opens on a save that has not seen it (new saves, and old saves that are past the guide: item 5)
    pipe: ['Left side: where this engine gets its resource.', 'Press the fill bar on the right to feed it.', 'This engine boosts troop damage.'],
    // Research coach (item 5): one beat, the first time Research opens on a save that never started a project
    research: ['Pick a project, then tap Start.'],
    replay: { label: 'Replay guide', done: 'Guide coaches and first-meeting panels will show again.' },
    // beta.20 item 7: a first-visit coach for every menu. Each is at most three one-line beats of 12 words or fewer, each
    // pointing at its control. Shown once per menu after the guide (S.coachSeen[id]); one tap skips it and marks it done.
    coachNext: 'Next',
    coachName: { base: 'Base', world: 'World Map', proving: 'Proving Grounds', galaxy: 'Star Chart', pipeline: 'Pipeline', workshop: 'Workshop', research: 'Research', crew: 'Crew', intercepts: 'Intercepts', dome: 'Dome', command: 'Rollback', record: 'Record', doctrine: 'Doctrine', locker: 'Locker', seedbank: 'Seedbank', exchange: 'Exchange', settings: 'Settings' },
    coach: {
      base: ['Tap a building to choose it.', 'Its buttons stand here. Tap the ground to let go.', 'The bottom bar moves between Base, Raid, Grow and Legacy.'],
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
      locker: ['Commendations buy permanent upgrades.', 'Head Start lifts every refit each run.', 'Record milestones pay Commendations.'],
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
    news: { id: '1.2.0', title: 'What’s new', close: 'Close', lines: [
      'Enemy bases are alive: Alloy lodes, steaming vents, and miners who run inside when you land.',
      'Building upgrades are rebalanced: a level you build gives double the bonus, and its price grows with your income.',
      'New broadcast, Medkit: a ring that heals your squads. Barrage starts at once and covers twice the ground.',
      'New firmware, Cultivar: the Dome grows faster and its strains give more. Choir is stronger too.',
      'Three new Trials: Slow Muster, Paper Armor and Quiet Sky. Every prize is for good.',
      'Redlines: firmware that gives one thing up and makes another far stronger. Master Choir or Siege to open them.'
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
      build: { refinery: 'A Hauler is building the Hub. {t} left.', barracks: 'A Hauler is building the Barracks. {t} left.', hangar: 'A Hauler is building the Dropship Strip. {t} left.', lab: 'A Hauler is building the Spire. {t} left.' },
      haulWait: 'Haulers are building. {n} of 4 ready.',
      earn: 'Your Haulers earn it: {n} more Alloy for the {b}.',
      cmdTab: 'Tap Forward Command first.',
      toBase: 'Tap Base. The next step is there.',
      toBuild: 'Tap Build, then {b}.',
      toHub: 'Tap the Extraction Hub, then Hauler.',
      barracksNext: 'Dropships unlock when the Barracks is done.',
      hangar: 'Tap Build Dropships, then place it inside the base area.',
      fillTab: 'Tap the Barracks, then Fill.',
      fillGo: 'Tap Fill.',
      fillWait: 'Squads are training, {t} left. The next step starts by itself.',
      fillShort: 'Earn more Alloy or Power, then tap Fill.',
      beryl: 'Optional: Finish all training now for {n} Beryl.',
      berylBuild: 'Optional: Finish it now for {n} Beryl.',
      mapPick: 'Tap Rustwall Outpost.',
      mapPlan: 'Tap Raid on Rustwall Outpost.',
      spireBuilt: 'The Spire is built. Tap it.',
      spireUpgrade: 'Tap Start. The research runs while you play.',
      decrypting: 'Your research runs. {t} left.'
    },
    // the placing bar (D7, D9): where a building may go, said in the same words as the error
    place: { touch: 'Tap in the base area, then Build', mouse: 'Click in the base area · Esc to cancel', blocked: 'Blocked: {reason}' },
    // what the sim says when a spot is refused (sim.js canPlaceBuilding reads these)
    refuse: { outside: 'Outside the base area.', stripFree: 'Kept clear for the Dropship Strip.', strip: 'Too close to the Dropship Strip.' },
    // Replay guide (D6): the six steps run once, on a new save. What the button really does is clear the tip marks.
    replayTips: { label: 'Show tips again', done: 'Tips will show again.', note: 'The six guide steps run once, on a new save.' },
    // beta.23 (ruling 105, wave B). Every line is 12 words or fewer (HINT_MAX_WORDS).
    // item 16: what a new save reveals, one line per guide step done (the key is the number of steps done), shown once with a glow
    reveal: { line: { 1: 'New: Haulers. They bring the ore home.', 2: 'New: Barracks, Dropships, Cell Runners', 4: 'New: Data, spent on Research', 5: 'New: Salvage and the Research Spire', scout: 'New: Turret' } },
    // item 17: the step's pay, said at once as the numbers fly into their counters; {n} is the step number, {gain} the list
    win: { toast: 'Step {n} done: {gain}', next: 'Next up' },
    // item 18: the first raiders' warning, with a pointer on the Turret; {t} is the seconds left
    scout: { warn: 'Scouts arrive in {t} s. Build a Turret here.', built: 'Scouts arrive in {t} s. Your Turret is going up.', ready: 'Scouts arrive in {t} s. Your Turret is ready.',
      tag: 'Scouts', bold: 'Turret' },
    // item 25: commanding units in the first raid, one beat per line, each on its own control (touch says tap, mouse says click)
    raidBeat: {
      launch: { touch: 'Tap Launch to land your squad.', mouse: 'Click Launch to land your squad.', bold: 'Launch' },
      select: { touch: 'Tap a squad to select it.', mouse: 'Click a squad to select it.', key: 'Key: 1', bold: 'squad' },
      move: { touch: 'Tap the ground here. Your squad walks there.', mouse: 'Right-click the ground here. Your squad walks there.', key: 'Right-click ground', bold: 'ground' },
      attack: { touch: 'Tap this building. Your whole squad shoots at it.', mouse: 'Right-click this building. Your whole squad shoots at it.', key: '', bold: 'building' },
      all: { touch: 'Select all squads', mouse: 'Select all squads', key: 'Key: A', bold: 'Select all squads' },
      // ruling 316: an optional, fading tip, never a step. No "pull": that word belongs to the raid's Pull Out button
      retreat: { touch: 'Retreat sends a hurt squad back to its ship. Tap Auto or a target to send it back in.', mouse: 'Retreat sends a hurt squad back to its ship. Click Auto or right-click a target to send it back in.', key: 'Key: X', bold: 'Retreat' },
      retreatPick: { touch: 'Select the hurt squad to retreat just that one.', mouse: 'Select the hurt squad to retreat just that one.', bold: 'hurt squad' },
      autoBack: { touch: 'Tap Auto or a target to send the squad back in.', mouse: 'Click Auto or right-click a target to send the squad back in.', bold: 'Auto' },
      hold: { touch: 'Hold keeps a squad where it stands.', mouse: 'Hold keeps a squad where it stands.', key: 'Key: H', bold: 'Hold' },
      auto: { touch: 'Auto lets a squad pick its own targets.', mouse: 'Auto lets a squad pick its own targets.', bold: 'Auto' },
      n: 'Your squad'
    },
    step: '{n} of {total}',
    skip: 'Skip guide',
    // pointer labels per step (what to press), shown in bold in the bubble
    do: { 0: 'Build Hub', 1: 'Hauler', 2: 'Build Barracks', 3: 'Fill', 4: 'Raid', 5: 'Build Spire' }
  };
  root.SNS_GUIDE_TEXT = T;
})(typeof globalThis !== 'undefined' ? globalThis : window);
