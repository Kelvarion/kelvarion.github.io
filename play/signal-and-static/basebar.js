// The base without a panel (24 December 2026, the Founder: "Maybe look at Boom Beach's buttons and do something similar").
// Tap a building: its name, one line of state and at most five buttons at the bottom. Tap the ground: they are gone.
// Longer things open in one window (the game's own dialog). What waits hangs as a bubble over its building (world3d.js draws it).
// ui.js hands over what it knows with attach(); nothing here changes a rule of the game and nothing here moves the camera.
window.SNSBaseBar = (() => {
  'use strict';
  const KEYS = 'QWERT', ORDER = ['hq', 'refinery', 'barracks', 'hangar', 'lab', 'dome'];
  const NAME = { hq: 'Forward Command', refinery: 'Extraction Hub', barracks: 'Barracks', hangar: 'Dropships', lab: 'Research Spire', dome: 'Dome', power: 'Power Stations', lantern: 'The Lantern' };
  const STANDS = ['hq', 'power', 'lantern'];   // never built by the player: no entry in the layout, and still a level to raise
  const SHARED = ['power', 'refinery'];        // 1.1.2 (ruling 514): one level for every base, so an outpost's own one opens the same bar
  let U = null, win = null, cmds = [];
  const SNS = () => window.SNS;
  const isTurret = id => /^turret/.test(id || '');
  const n1 = (n, one, many) => `${n} ${n === 1 ? one : many || one + 's'}`;

  // ---- one button: icon, one or two words, under them the price or the state
  function btn(o) {
    const at = Object.entries(o.data || {}).map(([k, v]) => ` data-${k}="${U.esc(v)}"`).join(''), off = o.off || (o.cost && !U.canAfford(o.cost) && !o.open);
    return Object.assign({}, o, { off: !!off, html: key => `<button class="bb-btn${o.main && !off ? ' main' : ''}${o.hot ? ' hot' : ''}${o.cls ? ' ' + o.cls : ''}${U.cue() && U.cue() === o.act && !off ? ' cue' : ''}" data-act="${o.act}"${at}${o.rv ? ` data-rv="${o.rv}"` : ''}${o.guide ? ` data-guide="${o.guide}"` : ''} title="${U.esc(o.tip || o.lbl)}"${o.why ? ` data-why="${U.esc(o.why)}"` : ''}${o.aria ? ` aria-pressed="${o.aria === 'on'}"` : ''}${off ? ' disabled' : ''}><kbd>${U.hkLabel(key)}</kbd>${o.badge ? `<em>${U.esc(o.badge)}</em>` : ''}${U.art(o.art, o.ic)}${o.pre ? `<span class="bb-p">${U.esc(o.pre)}</span>` : ''}<span class="bb-l">${U.esc(o.lbl)}</span>${o.cost ? `<span class="bb-s">${U.costNeed(o.cost, U.fmtBtn)}</span>` : o.sub ? `<span class="bb-s${o.good ? ' good' : ''}">${o.sub}</span>` : ''}</button>` });
  }
  // pick a building up and set it down elsewhere: in its row, or beside its name where the five places are taken (the Founder, 28 Dec 2026)
  const MOVABLE = ['refinery', 'barracks', 'hangar', 'lab', 'dome'];
  const moveBtn = (S, id) => { const m = SNS().canMoveBuilding(S, id); return btn({ ic: 'move', lbl: 'Move', sub: 'Free', act: 'move_building', data: { id }, off: !m.ok, why: m.reason || '', tip: 'Set it down somewhere else' }); };
  const headMove = (S, id) => { const m = SNS().canMoveBuilding(S, id); return `<button class="bb-mv" data-act="move_building" data-id="${U.esc(id)}" ${m.ok ? '' : 'disabled'} title="${U.esc(m.ok ? 'Set it down somewhere else' : m.reason || '')}">${U.ico('move')}Move</button>`; };
  const info = () => btn({ ic: 'help', lbl: 'Info', act: 'bb_win', data: { w: 'info' }, tip: 'What it does, its numbers, Move' });
  const opens = (w, o) => btn(Object.assign({ act: 'bb_win', data: { w } }, o));

  // ---- a structure under construction: finishing it for Beryl is one tap from the bar, never behind a window (29 Dec 2026)
  const bName = id => isTurret(id) ? 'Defense Turret' : NAME[id] || id;
  // everything that can be finished at the base in view: what is being built and, since 1.0.5, what is being upgraded
  const going = S => {
    const L = SNS().activeLayout(S), out = Object.keys(L).filter(id => L[id] && (L[id].status === 'building' || L[id].up));
    return (S.activeBase || 'hq') === 'hq' ? out.concat(Object.keys(S.up || {}).filter(id => !out.includes(id))) : out;
  };
  function finishTile(S, id) {
    const q = SNS().finishNowQuote(S, id); if (!q || q.invalid) return null;
    return btn({ ic: 'keys', art: isTurret(id) ? 'turret' : id === 'power' ? null : id, pre: `${U.fmtSecs(q.secs)} left`, lbl: 'Finish now', sub: `${U.ico('keys')}${U.fmt(q.price)} Beryl`, act: 'finish_now', data: { id }, off: !q.ok, main: true, why: q.ok ? '' : `It takes ${q.price} Beryl. You have ${q.have}.`, tip: `${bName(id)}: finish it now for ${U.fmt(q.price)} Beryl, or let the drone finish it free.` });
  }
  // over Forward Command's row, for whatever will be done first
  function finishStrip(S, skip) {
    const q = going(S).filter(id => id !== skip).map(id => SNS().finishNowQuote(S, id)).filter(x => x && !x.invalid).sort((a, b) => a.secs - b.secs)[0];
    if (!q) return '';
    return `<button class="bb-finish" data-act="finish_now" data-id="${U.esc(q.id)}" ${q.ok ? '' : 'disabled'} title="${U.esc(q.ok ? 'Finish it now, or let the drone finish it free.' : `It takes ${q.price} Beryl. You have ${q.have}.`)}">${U.ico('hammer')}<b>Finish ${U.esc(bName(q.id))}</b><span>${U.ico('keys')}${U.fmt(q.price)} Beryl</span><span>${U.fmtSecs(q.secs)} left</span></button>`;
  }

  // ---- 1.1.0, Hauler Dispatch (Doctrine): one tap fills the worker places at every outpost. The count is made twice a second at most.
  let fill = null, fillAt = -1e9;
  function fillStrip(S) {
    if (U.guide() || !(S.doctrine && S.doctrine.haulers)) return '';
    const now = performance.now();
    if (!fill || now - fillAt > 500) { fill = SNS().fillOutposts(S, true); fillAt = now; }
    const n = fill.haulers + fill.runners;
    if (!fill.open) return '';
    return `<button class="bb-finish" data-act="fill_outposts" ${n ? '' : 'disabled'} title="${U.esc(n ? 'Buys Haulers and Cell Runners at every outpost, cheapest first.' : 'Not enough Alloy for the next worker.')}">${U.ico('alloy')}<b>Fill All Outposts</b><span>${n ? `${n1(n, 'worker')} · ${U.fmt(fill.alloy)} Alloy` : `${n1(fill.open, 'place')} open`}</span></button>`;
  }

  // ---- 1.0.5: a building's next upgrade, one tap over its row: the level, the price, the time, the one Hauler it takes and what
  // it gives. While it runs, Finish for Beryl stands in the same place.
  const perSec = v => v >= 100 ? U.fmt(v) : String(Math.round(v * 10) / 10);
  const uses = (S, baseId) => `Uses 1 Hauler${baseId === 'hq' && (S.activeBase || 'hq') !== 'hq' ? ' at Forward Command' : ''} (-${perSec(SNS().haulerWorth(S, baseId))} Alloy/s while building)`;
  function upButton(o) {
    return `<button class="bb-up${o.fin ? ' fin' : ''}" data-act="${o.act}" data-id="${U.esc(o.id)}" ${o.off ? 'disabled' : ''} title="${U.esc(o.tip)}"${o.why ? ` data-why="${U.esc(o.why)}"` : ''}><span class="bb-up-top">${U.ico(o.fin ? 'keys' : 'growth')}<b>${o.label}</b>${o.cost ? `<em>${U.costNeed(o.cost, U.fmtBtn)}</em>` : ''}</span><span class="bb-up-sub">${U.esc(o.sub)}</span></button>`;
  }
  const finishUp = (act, id, q, what) => upButton({ fin: true, act, id, label: `Finish · ${U.fmt(q.price)} Beryl`, sub: `${what} in ${U.fmtSecs(q.secs)}`, off: !q.ok, why: q.ok ? '' : `It takes ${q.price} Beryl. You have ${q.have}.`, tip: `${what}: finish it now for ${U.fmt(q.price)} Beryl, or wait.` });
  function upStrip(S, id) {
    if (U.guide()) return '';
    if (id === 'hangar') return shipStrip(S);
    const q = SNS().finishNowQuote(S, id);
    if (q && q.upgrade) return finishUp('finish_now', id, q, `Lv.${q.to}`);
    const e = SNS().activeLayout(S)[id];
    if (e && e.status !== 'built') return '';
    if (!e && !STANDS.includes(id)) return '';
    const P = SNS().upgradePlan(S, id);
    if (!P && id === 'lantern') return upButton({ act: 'upgrade', id, label: 'Upgrade', off: true, why: LANTERN_SHUT, sub: LANTERN_SHUT, tip: LANTERN_SHUT });
    if (!P || P.max || P.running) return '';
    return upButton({ act: 'upgrade', id, label: `Upgrade · Lv.${P.to}`, cost: P.cost, off: !!P.reason, why: P.reason || '',
      sub: P.reason || `${U.fmtSecs(P.secs)} · ${uses(S, P.baseId)} · ${P.gain}`, tip: `${P.gain}. ${uses(S, P.baseId)}.` });
  }
  const LANTERN_SHUT = 'Opens when Salvage comes in. Win your first raid.';
  // the Dropship Strip (1.1.2, ruling 514: every ship can refit at the same time). The ship whose pad was tapped comes first: Finish its
  // job, or Upgrade it while others are in work. With no ship picked: the cheapest idle one while a Hauler is free, else the job that ends first.
  const shipShort = n => String(n || '').replace('Dropship ', '');
  function shipFinish(S, d) {
    const q = SNS().stripFinishQuote(S, d.id); if (!q || q.invalid) return '';
    const what = d.job.kind === 'build' ? 'Ready' : `Lv.${d.job.toLvl}`;
    return upButton({ fin: true, act: 'strip_finish', id: d.id, label: `Finish ${U.esc(shipShort(d.name))} · ${U.fmt(q.price)} Beryl`, sub: `${what} in ${U.fmtSecs(q.secs)}`, off: !q.ok, why: q.ok ? '' : `It takes ${q.price} Beryl. You have ${q.have}.`, tip: `${d.name}: finish it now for ${U.fmt(q.price)} Beryl, or wait.` });
  }
  function shipLift(S, q) {
    const full = !q.block && SNS().stripRefusal(S, 'refit', q.shipId, { fill: true }) === SNS().STRIP_FULL, block = q.block || (full ? SNS().STRIP_FULL : ''), wait = !block && SNS().stripInfo(S).busy;
    const gain = q.seatGain > 0 ? `+${q.seatGain} ${q.seatGain === 1 ? 'seat' : 'seats'}` : 'No new seats in this run', how = wait ? 'Waits for a free Hauler' : uses(S, 'hq');
    return upButton({ act: 'ship_upgrade', id: q.shipId, label: `Upgrade ${U.esc(shipShort(q.name))} · Lv.${q.nextLvl}`, cost: q.cost, off: !!block, why: block,
      sub: block || `${U.fmtSecs(q.secs)} · ${how} · ${gain}`, tip: `${gain} on ${q.name}. ${how}.` });
  }
  function shipStrip(S) {
    if (!SNS().isHomeBuilt(S, 'hangar')) return '';
    const sel = U.pickedShip ? U.pickedShip() : null;
    if (sel && sel.job) return shipFinish(S, sel);
    const own = sel && SNS().dropshipUpgradeQuote(S, sel.id);
    if (own && !own.maxed && own.cost) return shipLift(S, own);
    const all = SNS().flyers(S).filter(d => !d.job).map(d => SNS().dropshipUpgradeQuote(S, d.id)).filter(q => q && !q.maxed && q.cost && q.seatGain > 0);   // Dead Air: only the ship that flies
    const sum = q => Object.values(q.cost).reduce((a, v) => a + v, 0), open = all.filter(q => !q.block).sort((a, b) => sum(a) - sum(b));
    if (open.length && !SNS().stripInfo(S).busy) return shipLift(S, open[0]);
    const job = S.dropships.filter(d => d.job).sort((a, b) => a.job.left - b.job.left)[0];
    if (job) return shipFinish(S, job);
    return all.length ? shipLift(S, open[0] || all[0]) : '';
  }
  // the level beside the name
  function lvlOf(S, id) {
    if (U.guide()) return 0;
    if (isTurret(id)) { const e = SNS().activeLayout(S)[id]; return e && e.status === 'built' ? SNS().turretLevel(e) : 0; }
    return ((S.activeBase || 'hq') === 'hq' || SHARED.includes(id)) && SNS().UP_BUILDINGS[id] ? SNS().buildingLevel(S, id) : 0;
  }
  // an outpost's own Extraction Hub and Power Stations open their bar; everything else there is the outpost itself
  const ownBar = (S, op, id) => !op || (!op.offline && !U.guide() && (id === 'power' || (id === 'refinery' && SNS().isBuilt(S, 'refinery'))));

  // ---- what stands in the row for each building
  function seats(S) {   // seats are the only limit on troops. Dead Air: the seats of the ship that flies
    const fly = SNS().flagship(S); if (fly) return { have: Math.min(SNS().seatsOf(fly.units), SNS().shipCap(fly)), cap: SNS().shipCap(fly) };
    const f = SNS().fleetSeats(S); return { have: Math.min(f.aboard, f.cap), cap: f.cap };
  }
  function nextBuild(S) { return SNS().BUILD_ORDER.find(id => SNS().buildingAvailable(S, id) && U.rv(id)); }
  // the way to the site where the next worker pays back soonest, or to the next base (ui.js siteJump)
  function jumpBtn(j, kind, tip) {
    const what = kind === 'harv' ? 'Haulers' : 'Runners';
    return btn({ ic: j.act === 'visit_base' ? 'pin' : 'compass', art: j.act === 'visit_base' ? (kind === 'harv' ? 'hauler' : 'kite') : null, lbl: j.short, sub: j.act === 'visit_base' ? `${j.have}/${j.cap} ${what}` : 'Room for more', act: j.act, data: j.data, cls: 'jump', rv: kind === 'harv' ? 'hauler' : 'kite', tip });
  }
  const soonerBtn = (S, here) => { const j = !U.guide() && U.siteSooner(here); return j ? jumpBtn(j, 'harv', `The next Hauler pays back much sooner at ${j.name}. This takes you there.`) : null; };
  function rigBtn(S, kind, op) {
    const v = U.rigView(kind, op), j = v.full ? U.siteJump(kind, op ? op.id : 'hq') : null;
    if (j) return jumpBtn(j, kind, `All ${v.cap} ${kind === 'harv' ? 'Haulers' : 'Cell Runners'} work here. ${j.act === 'visit_base' ? `The next one pays back soonest at ${j.name}.` : `The next places are at ${j.name}.`}`);
    const hv = kind === 'harv', what = hv ? 'Hauler' : 'Runner', q = hv ? ((op || S).haulerQueue || 0) : 0;
    return btn({ ic: hv ? 'alloy' : 'power', art: hv ? 'hauler' : 'kite', lbl: v.full ? what + 's' : `${what} +${v.n}`, act: op ? 'outpost_rig' : 'rig', data: { k: kind, n: v.n }, cost: v.full ? null : v.cost, off: v.full, rv: hv ? 'hauler' : 'kite', badge: q ? `${q} building` : '',
      sub: v.full ? `${v.have} of ${v.cap}` : '', why: v.full ? 'Every place here is taken.' : '', tip: `${v.have + v.queued} of ${v.cap}. ${hv ? 'Haulers bring Alloy from the Alloy Lodes.' : 'Cell Runners carry cells from the Power Stations.'}${hv && U.haulerPriceNote(op) ? ' ' + U.haulerPriceNote(op) : ''}` });
  }
  function buildBtn(S) {   // in the guide the next building itself, after it the window with everything that can be built
    const L = SNS().activeLayout(S), going = ORDER.find(id => L[id] && L[id].status === 'building'), next = nextBuild(S);
    if (U.guide()) {
      if (going) return btn({ ic: 'hammer', art: going, lbl: U.shortName(going), sub: `${U.fmtSecs(SNS().buildSecsLeft(L[going]))} left`, act: 'bb_win', data: { w: 'build', id: going }, cls: 'building' });
      if (next) { const pl = SNS().BUILDING_PLANS[next], ok = U.canAfford(pl.cost) || SNS().shortfallQuote(S, pl.cost).ok; return btn({ ic: 'hammer', art: next, lbl: `Build ${U.shortName(next)}`, cost: pl.cost, open: true, off: !ok, main: true, act: 'build_start', data: { id: next }, rv: next, tip: `${NAME[next]}: ${pl.line || 'unlocks ' + pl.unlocks}` }); }
    }
    const n = SNS().BUILD_ORDER.filter(id => SNS().buildingAvailable(S, id) && U.rv(id)).length;
    return opens('build', { ic: 'hammer', lbl: 'Build', main: !!(next && U.canAfford(SNS().BUILDING_PLANS[next].cost)), badge: n ? String(n) : '', sub: going ? `${U.shortName(going)} ${U.fmtSecs(SNS().buildSecsLeft(L[going]))}` : `Turrets ${SNS().turretCount(S)}/${SNS().MAX_BASE_TURRETS}`, tip: 'Everything you can build here' });
  }
  const ROW = {
    hq(S) {
      const v = SNS().defenseView ? SNS().defenseView(S) : null, att = SNS().staticAttention(S), alert = U.defenseAlert(), sieged = S.siege && S.siege.target === 'hq', b = [buildBtn(S)];
      if (U.rv('hauler')) b.push(rigBtn(S, 'harv'));
      if (U.rv('kite') && SNS().isHomeBuilt(S, 'refinery')) b.push(rigBtn(S, 'tap'));
      if (!U.guide() || (v && v.turrets.length)) b.push(opens('defense', { ic: 'strike', lbl: 'Defense', hot: alert || sieged, sub: sieged ? 'Under siege' : alert ? (U.wallsUp() ? 'Ready' : 'Place walls') : { dark: 'Dark', normal: 'Normal', loud: 'Loud' }[SNS().broadcastMode(S)], tip: 'Your turrets, Visibility and sieges' }));
      return { line: `${n1(Math.floor(S.rigs.harv || 0), 'Hauler')}, ${n1(Math.floor(S.rigs.tap || 0), 'Cell Runner')}`, mul: true, b: b.concat(info()), att };
    },
    refinery(S) {
      const op = SNS().activeOutpost(S), n = U.enginesToFuel(), open = !SNS().systemOpen || !!SNS().systemOpen(S, 'pipeline'), all = n && S.doctrine && S.doctrine.quartermaster, why = 'The Pipeline opens a little later.';
      if (op) return { line: `${n1(Math.floor(op.rigs.harv || 0), 'Hauler')} of ${SNS().rigCap(true, 'harv')}. Upgrades all Extraction Hubs across every base`, mul: true, b: [   // an outpost's Hub (1.1.2): its own Haulers, the shared level
        rigBtn(S, 'harv', op),
        btn({ ic: 'pipe', lbl: n ? `Fuel ${n}` : 'Pipeline', sub: n ? 'In the Pipeline' : 'Nothing to fuel', act: 'screen', data: { s: 'pipeline' }, off: !open, why, tip: 'Opens Grow, Pipeline: every engine and its fuel' }), moveBtn(S, 'refinery'), info()] };
      return { line: `${n1(Math.floor(S.rigs.harv || 0), 'Hauler')} of ${SNS().rigCap(false, 'harv')}, ${n1(Math.floor(S.rigs.tap || 0), 'Runner')} of ${SNS().rigCap(false, 'tap')}`, b: [
        n ? btn({ ic: 'pipe', lbl: `Fuel ${n}`, sub: all ? 'All at once' : 'In the Pipeline', act: all ? 'fuel_all' : 'screen', data: all ? {} : { s: 'pipeline' }, off: !open, why, main: true, tip: all ? 'Fuel every engine you can pay for' : 'Opens Grow, Pipeline: every engine and its fuel' }) : null,
        btn({ ic: 'pipe', lbl: 'Pipeline', sub: n ? '' : 'Nothing to fuel', act: 'screen', data: { s: 'pipeline' }, off: !open, why, main: !n, tip: 'Opens Grow, Pipeline: every engine and its fuel' }), soonerBtn(S, 'hq'), moveBtn(S, 'refinery'), info()].filter(Boolean).slice(0, 5) };
    },
    barracks(S) {
      const q = seats(S), fl = SNS().fleetRefitCost(S, U.ctx()), ar = SNS().autoRefitUnlocked(S), tr = S.queue.length, up = SNS().readyDropships(S).length;
      // troopers in the reserve whose ship is on the strip: nothing to press, a grey tile with the time (25 Dec 2026)
      const dock = !fl.missing && fl.dock ? btn({ ic: 'time', art: 'dropship', lbl: fl.dockKind === 'build' ? 'Ship being built' : 'Ships in refit', sub: `${U.fmtSecs(fl.dockSecs)} left`, act: 'bb_win', data: { w: 'squads' }, off: true, why: U.dockWhy(fl), tip: U.dockWhy(fl) }) : null, dockMain = dock && !tr && !up;
      return { line: `${q.have} of ${q.cap} seats filled${tr ? `, ${tr} in training` : ''}${dock ? `, ${fl.dock} in reserve` : ''}`, b: [
        fl.missing ? btn({ ic: 'scrapper', art: 'unit:lancer', lbl: `Fill ${n1(fl.missing, 'seat')}`, cost: U.costPlain(fl.cost) ? fl.cost : null, open: true, off: !(fl.missing > 0), sub: 'From the reserve', act: 'refit_fleet', main: true, guide: tr ? 'train' : '', tip: U.fillTip(fl) })
          : tr ? opens('squads', { ic: 'scrapper', art: 'unit:lancer', lbl: `Training ${tr}`, sub: `${U.fmtSecs(U.trainSecs())} left`, guide: 'train', tip: 'See who is in training' })
          : dockMain ? dock : btn({ ic: 'compass', lbl: 'Raid', sub: 'Ready to go', act: 'screen', data: { s: 'world' }, off: !U.canMap(), why: 'Fill your first Dropship to unlock the World Map', main: true, tip: 'Open the World Map' }),
        opens('squads', { ic: 'scrapper', lbl: 'Squads', sub: n1(S.dropships.length, 'ship'), tip: 'Your ships, their squads and squad types' }),
        btn({ ic: 'foundry', lbl: 'Auto-fill', sub: !ar ? 'Win 1 raid' : S.autoRefit ? 'On' : 'Off', good: ar && S.autoRefit, act: 'auto_refit', off: !ar, aria: S.autoRefit ? 'on' : 'off', why: 'Unlocks after your first raid win', tip: 'Fills empty seats by itself when you can pay' }),
        dock && !dockMain ? dock : btn({ ic: 'drone', art: 'dropship', lbl: 'More seats', sub: 'Upgrade ships', act: 'bb_go', data: { id: 'hangar', w: 'ships' }, off: !SNS().isHomeBuilt(S, 'hangar'), why: 'Build the Dropship Strip first', tip: 'Every trooper needs a seat. Upgrade a Dropship or build another one.' }), info()] };
    },
    hangar(S) {
      const cnt = S.dropships.length, st = SNS().stripInfo(S), pend = SNS().stripPendingBuilds(S), cost = cnt + pend >= SNS().MAX_DROPSHIPS ? null : SNS().newDropshipCost(S), full = !!cost && SNS().stripRefusal(S, 'build', null, { fill: true }) === SNS().STRIP_FULL, plan = U.shipUpPlan(), ready = SNS().readyDropships(S).length;
      const refit = st.active.filter(d => d.job.kind === 'refit').length, made = st.active.length - refit, fly = SNS().flagship(S);   // Dead Air: one ship flies
      return { line: [fly ? `${shipShort(fly.name)} flies${cnt > 1 ? `, ${cnt - 1} benched` : ''}` : `${ready} of ${cnt} ready`, refit ? `${refit} refitting` : '', made ? `${made} being built` : '', st.queue.length ? `${st.queue.length} waiting` : ''].filter(Boolean).join(', '), b: [
        btn({ ic: 'compass', lbl: 'Raid', sub: `${ready} ready`, act: 'screen', data: { s: 'world' }, off: !U.canMap(), why: 'Fill your first Dropship to unlock the World Map', main: ready > 0, tip: 'Open the World Map' }),
        btn({ ic: 'drone', art: 'dropship', lbl: cost ? `${st.busy ? 'Queue' : 'Build'} ship ${cnt + pend + 1}` : 'All ships', cost, open: true, off: !cost || full, sub: `${cnt} of ${SNS().MAX_DROPSHIPS}`, act: 'buy_dropship', why: !cost ? `All ${SNS().MAX_DROPSHIPS} landing pads have a ship` : full ? 'The strip has no room in its line' : '', tip: cost ? `${fly ? 'Benched in this run, one more squad in the next.' : 'One more squad.'} Takes ${SNS().fmtSecs(SNS().stripBuildSecs(S))}.` : 'Every landing pad has a ship' }),
        opens('ships', { ic: 'supply', lbl: U.guide() ? 'Upgrade' : 'Ships', sub: plan.all && plan.places ? `${plan.n} of ${plan.all} now` : st.full ? 'Haulers busy' : fly ? (fly.job ? `${shipShort(fly.name)} in work` : `${shipShort(fly.name)} at the top`) : st.active.length ? 'All in work' : 'All at the top', badge: plan.n ? String(plan.n) : '', tip: 'More seats for each ship' }),
        opens('squads', { ic: 'scrapper', art: 'unit:lancer', lbl: 'Squads', sub: (q => `${q.have} of ${q.cap} seats`)(seats(S)), tip: 'Pick and fill the squads' }), info()] };
    },
    lab(S) {
      const rs = U.researchStartable(), run = (S.lab || [])[0], rn = run && SNS().RESEARCH_BY_ID[run.id];
      return { line: rn ? `${rn.name}, ${U.fmtSecs(run.left)} left` : rs ? 'Idle' : 'Nothing to pay for yet', b: [
        rs ? btn({ ic: 'data', pre: 'Start', lbl: rs.name, cost: { data: rs.cost }, act: 'research', data: { id: rs.id }, main: true, tip: 'Start the recommended project' }) : null,
        btn({ ic: 'data', lbl: 'Research', sub: 'All projects', act: 'screen', data: { s: 'research' }, main: !rs, tip: 'Opens Grow, Research' }), moveBtn(S, 'lab'), info()] };
    },
    dome(S) {
      const D = SNS().ensureDome(S), up = U.domeAlert();
      return { line: `${n1(D.beds.length, 'bed')}, ${U.fmt(D.biomass)} Biomass`, b: [btn({ ic: 'leaf', lbl: 'Open Dome', sub: up ? 'Upgrade ready' : n1(D.beds.length, 'bed'), act: 'screen', data: { s: 'dome' }, main: true, good: up, tip: 'Tend the beds, splice strains' }), moveBtn(S, 'dome'), info()] };
    },
    turret(S, id) {
      const e = SNS().activeLayout(S)[id], c = SNS().turretCost(S), away = (S.activeBase || 'hq') !== 'hq';
      return { line: e.status === 'built' ? 'Online' : `Building, ${Math.round((e.progress || 0) * 100)}%`, b: [
        e.status === 'building' ? finishTile(S, id) : null,
        away ? null : opens('defense', { ic: 'strike', lbl: 'Defense', main: true, sub: 'Rating and roles', tip: 'Your turrets, Visibility and sieges' }),
        btn({ ic: 'strike', art: 'turret', lbl: c ? 'New turret' : 'Turrets', cost: c, open: !away, off: !c, sub: 'All built', act: 'build_start', data: { id: 'turret' }, why: c ? '' : 'All turrets are built', tip: 'Place one more turret' }),
        moveBtn(S, id), info()] };
    },
    power(S) {
      const op = SNS().activeOutpost(S), open = !SNS().systemOpen || !!SNS().systemOpen(S, 'pipeline');
      return { line: `${n1(Math.floor(((op || S).rigs || {}).tap || 0), 'Cell Runner')}. Upgrades all Power Stations across every base`, mul: !!op, b: [op || (U.rv('kite') && SNS().isHomeBuilt(S, 'refinery')) ? rigBtn(S, 'tap', op) : null,
        btn({ ic: 'pipe', lbl: 'Pipeline', act: 'screen', data: { s: 'pipeline' }, off: !open, why: 'The Pipeline opens a little later.', tip: 'Opens Grow, Pipeline: every engine and its fuel' }), info()] };
    },
    // The Lantern over the strip (1.1.2, ruling 514): SIGNAL's own ship. Its level is the Lantern Array's.
    lantern(S) {
      const L = SNS().lanternStats(S), ready = SNS().readyDropships(S).length, open = !SNS().systemOpen || !!SNS().systemOpen(S, 'pipeline'), per = L.rate * 60;
      return { line: `In raids: ${L.max} Signal, charges ${per >= 10 ? U.fmt(per) : Math.round(per * 10) / 10} a minute${L.strike > 1 ? `, Spike and Barrage +${+((L.strike - 1) * 100).toFixed(1)}%` : ''}`, b: [
        btn({ ic: 'compass', lbl: 'Raid', sub: `${ready} ready`, act: 'screen', data: { s: 'world' }, off: !U.canMap(), why: 'Fill your first Dropship to unlock the World Map', main: ready > 0, tip: 'Open the World Map. The Lantern comes along on every raid.' }),
        btn({ ic: 'pipe', lbl: 'Pipeline', sub: 'Lantern Array', act: 'screen', data: { s: 'pipeline' }, off: !open, why: 'The Pipeline opens a little later.', tip: 'Opens Grow, Pipeline: the Lantern Array and its fuel' }), info()] };
    },
    op(S, op) {
      const t = SNS().turretCost(S), hub = SNS().isBuilt(S, 'refinery'), going = SNS().isBuilding(S, 'refinery'), plan = SNS().BUILDING_PLANS.refinery, sieged = S.siege && S.siege.target === op.id;
      if (op.offline) { const r = SNS().readyDropships(S).length; return { line: r ? 'STATIC holds it. Land a squad.' : 'STATIC holds it. Fill a Dropship first.', b: [btn({ ic: 'threat', lbl: 'Take it back', sub: `${r} ready`, act: 'raid_start', data: { id: 'reclaim:' + op.id }, off: !r, why: 'Fill a Dropship at Forward Command first', main: true })] }; }
      return { line: sieged ? 'Under siege' : `${n1(Math.floor(op.rigs.harv || 0), 'Hauler')}, ${n1(Math.floor(op.rigs.tap || 0), 'Cell Runner')}`, mul: true, b: [
        sieged ? opens('defense', { ic: 'threat', lbl: 'Siege', sub: 'Fight or wait', hot: true, main: true }) : !hub ? btn({ ic: 'alloy', art: 'refinery', lbl: 'Build Hub', cost: going ? null : plan.cost, sub: 'Building', off: going, act: 'build_start', data: { id: 'refinery' }, main: true, tip: '30% more from this outpost' }) : null,
        rigBtn(S, 'harv', op), rigBtn(S, 'tap', op),
        btn({ ic: 'strike', art: 'turret', lbl: 'Turret', cost: t, off: !t, sub: 'All built', act: 'build_start', data: { id: 'turret' }, why: t ? '' : 'All turrets are built', tip: `${SNS().turretCount(S)} of ${SNS().MAX_BASE_TURRETS}. Guards this outpost.` }), !sieged && hub ? soonerBtn(S, op.id) : null, info()].filter(Boolean).slice(0, 5) };
    },
  };
  function chosen(S) {
    const id = U.sel(); if (!id) return null;
    const op = SNS().activeOutpost ? SNS().activeOutpost(S) : null;
    if (isTurret(id)) return SNS().activeLayout(S)[id] ? Object.assign({ id, name: 'Defense Turret' }, ROW.turret(S, id)) : null;
    const e = !isTurret(id) && id !== 'hq' && SNS().activeLayout(S)[id];
    if (e && e.status === 'building') return { id, name: bName(id), line: `Under construction, ${Math.round((e.progress || 0) * 100)}%`, b: [finishTile(S, id), info()] };
    if (!ownBar(S, op, id)) return Object.assign({ id: 'hq', name: op.name, site: true }, ROW.op(S, op));
    if (!op && (id === 'lantern' ? !SNS().isHomeBuilt(S, 'hangar') : !STANDS.includes(id) && !SNS().isHomeBuilt(S, id))) return null;
    return ROW[id] ? Object.assign({ id, name: NAME[id] }, ROW[id](S)) : null;
  }

  // ---- the windows: title, X, what scrolls, the main button at the foot
  const WIN = {
    build(S) { return { t: 'Build', body: `<div class="build-tray bb-tray">${U.buildCards()}</div>${U.finishRow()}` }; },
    defense(S) { return { t: 'Defense', body: `${(S.activeBase || 'hq') === 'hq' ? U.defenseCard() + U.staticWatch() : U.siegeCard()}` }; },
    squads(S) {
      const ship = U.ship(), fl = SNS().fleetRefitCost(S, U.ctx()), tq = SNS().troopFinishQuote(S);
      return { t: 'Squads', body: `${U.synergies()}${U.fleetCards(ship)}${U.squadTypes(ship)}<div class="bb-line"><button class="btn sm" data-act="squad_custom" aria-pressed="${U.custom()}">${U.custom() ? 'Done' : 'Customize'}</button></div>${S.queue.length ? `<div class="cc-meters">${U.training()}</div>` : ''}${tq ? `<button class="btn finish-btn ${tq.ok ? 'buy' : ''}" data-act="finish_training" ${tq.ok ? '' : 'disabled'}>Finish all training · ${U.ico('keys')}${tq.price} Beryl</button>` : ''}`,
        foot: fl.missing ? `<button class="btn primary bb-pay" data-act="refit_fleet">Fill ${n1(fl.missing, 'seat')} ${U.costNeed(fl.cost)}</button>` : `<span class="mute">${fl.dock ? U.esc(U.dockWhy(fl)) : S.queue.length ? 'Every seat is filled or in training.' : 'Every seat is filled.'}</span>` };
    },
    ships(S) {
      const p = U.shipUpPlan();
      return { t: 'Dropships', body: `${U.shipList()}${U.recon()}`, foot: p.all > 1 ? `<button class="btn primary bb-pay" data-act="ship_upgrade_all" ${p.n ? '' : 'disabled'} title="Each ship takes one Hauler. One Hauler stays on the lodes when it can.">${!p.places ? 'All Haulers are building' : `${p.n && p.n < p.all ? `Upgrade ${p.n} of ${p.all}` : `Upgrade all ${p.all}`} ${p.n ? U.costStr(p.cost) : U.costNeed(p.total)}`}</button>` : '' };
    },
    info(S) {
      const id = U.sel() || 'hq', op = SNS().activeOutpost ? SNS().activeOutpost(S) : null, own = ownBar(S, op, id), I = U.infoOf(id, op, own), mv = !STANDS.includes(id) && (isTurret(id) || own) ? SNS().canMoveBuilding(S, id) : null;
      return { t: isTurret(id) ? 'Defense Turret' : own ? NAME[id] : op.name, body: `<p>${U.esc(I.text)}</p>${I.rows.length ? `<div class="bb-facts">${I.rows.map(([k, v]) => `<div><span>${U.esc(k)}</span><b>${v}</b></div>`).join('')}</div>` : ''}${I.html || ''}`,
        foot: id === 'hq' ? '<button class="btn" data-act="recenter_cam">Center the view</button>' : mv ? `<button class="btn" data-act="move_building" data-id="${U.esc(id)}" ${mv.ok ? '' : 'disabled'} title="${U.esc(mv.ok ? 'Pick it up and set it down somewhere else' : mv.reason)}">${U.ico('move')} Move, free</button>` : '' };
    },
  };
  function winHtml(S) {
    const w = WIN[win](S);
    return `<div class="row sp m-head"><h2 id="bb-title">${U.esc(w.t)}</h2><button class="btn bb-x" data-act="bb_close" aria-label="Close" title="Close (Esc)">✕</button></div><div class="bb-body">${w.body}</div>${w.foot ? `<div class="bb-foot">${w.foot}</div>` : ''}`;
  }
  const box = () => document.querySelector('#modal .box.bb-win');
  function openWin(w) {
    if (!WIN[w]) return;
    if (win === w && box()) { closeWin(); return; }
    win = w; U.modal(winHtml(U.S()), 'bb-win win-' + w);
  }
  function closeWin() { const b = box(); win = null; if (b) U.modal(''); }

  // ---- drawing: the row, the round Build button, the window's numbers
  function render() {
    const S = U.S(), el = document.getElementById('basebar'); if (!el) return;
    const on = !!S && !S.raid && U.screen() === 'base' && !U.placing() && !U.fighting();
    el.hidden = !on;
    document.documentElement.classList.toggle('bb-on', on);
    if (win && !box()) win = null;                       // closed from somewhere else
    if (win && (!on || S.raid)) closeWin();
    if (!on) { cmds = []; U.setCmds([]); return; }
    const c = chosen(S), b = c ? c.b.filter(Boolean) : [];
    cmds = b.slice(0, 5).map((x, i) => ({ hk: KEYS[i], actName: x.act, dataObj: x.data || {}, enabled: !x.off, open: false })); U.setCmds(cmds);
    const away = (S.activeBase || 'hq') !== 'hq', nb = away ? 0 : SNS().BUILD_ORDER.filter(id => SNS().buildingAvailable(S, id) && U.rv(id) && U.canAfford(SNS().BUILDING_PLANS[id].cost)).length;
    el.classList.toggle('open', !!c);
    U.setHtml('basebar', c ? `<div class="bb-head" aria-live="polite"><div class="bb-title"><b>${U.esc(c.name)}${lvlOf(S, c.id) ? ` · Lv.${lvlOf(S, c.id)}` : ''}</b>${MOVABLE.includes(c.id) && !away && !b.slice(0, 5).some(x => x.act === 'move_building') ? headMove(S, c.id) : ''}</div><span>${U.esc(c.line)}</span></div>${c.id === 'hq' ? finishStrip(S, c.id) + fillStrip(S) : ''}${c.site ? '' : upStrip(S, c.id)}<div class="bb-row" role="group" aria-label="${U.esc(c.name)}">${c.mul && U.rv('mult') ? U.mulBar() : ''}${b.slice(0, 5).map((x, i) => x.html(KEYS[i])).join('')}</div>`
      : `<button class="bb-build" data-act="bb_win" data-w="${away ? 'opbuild' : 'build'}" title="Build (B)">${U.ico('hammer')}<b>Build</b>${nb ? `<em>${nb}</em>` : ''}</button>`, false, false, going(S).length > 0);   // a countdown redraws in place, so a tap on Finish is not lost
    if (win && box() && !U.held()) { const h = winHtml(S), x = box(); if (x._bb !== h) { x._bb = h; U.morph(x, h); } }
  }
  const dress = o => { for (const k in o) o[k].ico = U.ico(o[k].ic); return o; };
  // what hangs over a building: at most one each and three in the picture, the most important first. A Supply Pod's own plate counts
  // as one. An attack or a siege has its plate over the attackers and the red line at the top: no bubble says it again.
  function bubbles() {
    const S = U.S(), out = {}; if (!S || S.raid || U.guide() || (S.activeBase || 'hq') !== 'hq') return out;
    let room = 3 - Math.min(3, (S.supplyPods || []).length);
    const add = (id, on, b) => { if (on && room > 0 && U.sel() !== id && SNS().isHomeBuilt(S, id)) { out[id] = b; room--; } };   // the chosen one says it in its row
    add('lab', !!U.researchStartable(), { ic: 'data', txt: 'Start research' });
    const n = U.enginesToFuel(); add('refinery', n && (!SNS().systemOpen || SNS().systemOpen(S, 'pipeline')), { ic: 'pipe', txt: `Fuel ${n1(n, 'engine')}` });
    add('dome', U.domeAlert(), { ic: 'leaf', txt: 'Spend Biomass' });
    if (SNS().autoRefitUnlocked(S) && !S.autoRefit && !S.queue.length) { const f = SNS().fleetRefitCost(S, U.ctx()); add('barracks', f.missing && U.canAfford(f.cost), { ic: 'scrapper', txt: `Fill ${n1(f.missing, 'seat')}` }); }
    return dress(out);
  }
  // 1 to 6 choose a building, B opens Build; Escape closes the window, then lets the building go
  function key(e) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return false;
    const S = U.S(), k = e.key.toUpperCase();
    if (win && box()) { const c = cmds.find(x => x.hk === k && x.actName === 'bb_win' && x.dataObj.w === win); if (c || (k === 'B' && win === 'build')) { closeWin(); return true; } return false; }
    const el = document.getElementById('basebar'); if (!el || el.hidden) return false;
    if (k === 'ESCAPE' && U.sel()) { U.choose(null); return true; }
    if (k === 'B') { openWin((S.activeBase || 'hq') === 'hq' ? 'build' : 'opbuild'); return true; }
    if (/^[1-6]$/.test(k) && !U.numbers()) { const id = ORDER[+k - 1]; if (id === 'hq' || SNS().isHomeBuilt(S, id) || (S.activeBase || 'hq') !== 'hq') { U.choose((S.activeBase || 'hq') !== 'hq' && +k > 2 ? 'hq' : id); return true; } }
    return false;
  }
  WIN.opbuild = () => ({ t: 'Build', body: `<div class="build-tray bb-tray">${U.buildCards()}</div>` });
  // A tap outside the window closes it. The finger's own place decides: next to a window the browser gives the click to the
  // nearest button, and on a phone held sideways only a narrow strip is free beside it.
  // The same for a tap on the base itself: it lets the building go, the round Build button comes back under the finger, and the
  // click that follows would press it. And a finger just above a button is given to that button, which goes down when pressed: the
  // click then misses its edge and the press would do nothing. What the finger touched first is what counts, both ways.
  let out = false, ground = false, near = null;
  document.addEventListener('pointerdown', e => {
    const bar = document.getElementById('basebar'); ground = !!(bar && !bar.hidden && e.target.tagName === 'CANVAS');
    near = e.pointerType === 'mouse' ? null : e.target.closest('.basebar button, .bb-win button');
    const w = win && box(), r = w && w.getBoundingClientRect(), m = w && w.closest('.modal');
    out = !!(w && m && m.contains(e.target) && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom));
  }, true);
  document.addEventListener('click', e => {
    if (!e.detail) return;   // no detail: a key pressed the button
    if (ground && e.target.tagName !== 'CANVAS') { ground = false; e.preventDefault(); e.stopImmediatePropagation(); return; }
    const b = near; near = null;
    if (b && b.isConnected && !b.disabled && !b.contains(e.target)) { e.preventDefault(); e.stopImmediatePropagation(); b.click(); return; }
    if (!win || !out || !box()) return;
    out = false; e.preventDefault(); e.stopPropagation(); closeWin();
  }, true);
  return { attach(u) { U = u; }, render, openWin, closeWin, bubbles, key, ORDER, NAME, get win() { return win; }, get cmds() { return cmds; }, isTurret, rows: ROW, wins: WIN, strip: upStrip, chosen };
})();
