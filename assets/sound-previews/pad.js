(() => {
  const root = document.getElementById('kw-pad');
  if (!root) return;
  const PACKS = [
    { id: 'scifi', name: 'Sci-Fi & Tactical', sounds: 314, spec: '314 sounds (WAV + OGG)', bundle: 1, live: 1, url: 'https://kelvarion.itch.io/sci-fi-tactical-sfx', base: '/assets/sound-previews/sci-fi-tactical-sfx/sounds/',
      hub: ["SCIFI_WPN_Laser_Pistol_01", "SCIFI_WPN_Plasma_Blast_01", "SCIFI_WPN_Railgun_01", "SCIFI_IMP_Shield_Hit_01", "SCIFI_EXP_Medium_01", "SCIFI_TEC_Door_Open_01", "SCIFI_TEC_Shield_Up_01", "SCIFI_UI_Confirm_01", "SCIFI_UI_Radar_Ping_01", "SCIFI_SIG_Radio_Static_01", "SCIFI_ALM_Klaxon_01", "SCIFI_AMB_Command_Bridge_Loop_01"], pads: [["SCIFI_ALM_Klaxon_01", "Klaxon 01", "Alarms", 0], ["SCIFI_AMB_Command_Bridge_Loop_01", "Command Bridge Loop 01", "12s cut", 0], ["SCIFI_AMB_Deep_Space_Drone_Loop_01", "Deep Space Drone Loop 01", "12s cut", 0], ["SCIFI_AMB_Engine_Room_Loop_01", "Engine Room Loop 01", "12s cut", 0], ["SCIFI_EXP_Medium_01", "Medium 01", "Explosions", 0], ["SCIFI_EXP_Small_01", "Small 01", "Explosions", 0], ["SCIFI_IMP_Armor_Hit_01", "Armor Hit 01", "Impacts", 0], ["SCIFI_IMP_Shield_Hit_01", "Shield Hit 01", "Impacts", 0], ["SCIFI_SIG_Glitch_Stutter_01", "Glitch Stutter 01", "Signals", 0], ["SCIFI_SIG_Radio_Static_01", "Radio Static 01", "Signals", 0], ["SCIFI_TEC_Door_Open_01", "Door Open 01", "Tech", 0], ["SCIFI_TEC_Shield_Up_01", "Shield Up 01", "Tech", 0], ["SCIFI_TEC_Teleport_In_01", "Teleport In 01", "Tech", 0], ["SCIFI_UI_Confirm_01", "Confirm 01", "UI", 0], ["SCIFI_UI_Error_Deny_01", "Error Deny 01", "UI", 0], ["SCIFI_UI_Radar_Ping_01", "Radar Ping 01", "UI", 0], ["SCIFI_WPN_Charge_Up_01", "Charge Up 01", "Weapons", 0], ["SCIFI_WPN_Laser_Pistol_01", "Laser Pistol 01", "Weapons", 0], ["SCIFI_WPN_Plasma_Blast_01", "Plasma Blast 01", "Weapons", 0], ["SCIFI_WPN_Railgun_01", "Railgun 01", "Weapons", 0]] },
    { id: 'spaceship', name: 'Spaceship Ambience', sounds: 76, spec: '18 places, 76 sounds: prime-length layers you can stack', bundle: 0, live: 1, url: 'https://kelvarion.itch.io/spaceship-ambience-sfx', base: '/assets/sound-previews/spaceship-ambience-sfx/sounds/',
      pads: [['bridge_mix','Bridge Mix','60s room',1],['bridge_bed','Bridge Bed','61s stem',1],['bridge_detail','Bridge Detail','47s stem',1],['bridge_events','Bridge Events','83s stem',1],['engine_room_mix','Engine Mix','60s room',1],['engine_room_bed','Engine Bed','61s stem',1],['engine_room_detail','Engine Detail','47s stem',1],['engine_room_events','Engine Events','83s stem',1],['docking_bay_mix','Docking Mix','60s room',1],['alarm_near','Near Alarm','16s loop',1],['power_down','Power Down','9s cue',0],['power_up','Power Up','11s cue',0]] },
    { id: 'casino', name: 'Casino Slot Machine', sounds: 90, spec: '90 sounds; the tuned ones are in C major (WAV + OGG)', bundle: 0, live: 1, url: 'https://kelvarion.itch.io/casino-slot-machine-sfx', base: '/assets/sound-previews/casino-slot-machine-sfx/sounds/',
      pads: [['button_spin','Spin Button','UI cue',0],['reel_spin_loop_medium','Reel Spin','4s loop',1],['reel_stop_1','Reel Stop 1','C major',0],['reel_stop_2','Reel Stop 2','C major',0],['reel_stop_3','Reel Stop 3','C major',0],['symbol_scatter_1','Scatter Hit','Symbol',0],['tension_release_hit','Tease Payoff','Suspense',0],['line_win_1','Line Win','Payout',0],['win_big_short','Big Win','Jackpot',0],['countup_loop_120bpm','Countup 120','4s loop',1],['coin_few','Coin Tray','Coins',0],['bonus_multiplier_1','Multiplier x2','Bonus',0]] },
    { id: 'voice', name: 'Ship Computer Voice', sounds: 600, spec: '140 lines / 600 files (Female & Male, Clean & Speaker)', bundle: 0, live: 1, url: 'https://kelvarion.itch.io/ship-computer-voice', base: '/assets/sound-previews/ship-computer-voice/sounds/',
      hub: ["hull_breach_detected_f_speaker", "incoming_missile_f_speaker", "shields_are_down_f_speaker", "oxygen_levels_falling_f_clean", "jump_drive_ready_f_clean", "docking_complete_f_clean", "target_locked_m_speaker", "access_denied_m_speaker", "unable_to_comply_m_speaker", "course_plotted_m_clean", "helm_is_ready_m_clean", "cargo_secured_m_clean"], pads: [["access_denied_f_clean", "Access denied", "Female, clean", 0], ["cargo_secured_f_clean", "Cargo secured", "Female, clean", 0], ["course_plotted_f_clean", "Course plotted", "Female, clean", 0], ["docking_complete_f_clean", "Docking complete", "Female, clean", 0], ["helm_is_ready_f_clean", "Helm is ready", "Female, clean", 0], ["hull_breach_detected_f_clean", "Hull breach detected", "Female, clean", 0], ["incoming_missile_f_clean", "Incoming missile", "Female, clean", 0], ["jump_drive_ready_f_clean", "Jump drive ready", "Female, clean", 0], ["oxygen_levels_falling_f_clean", "Oxygen levels falling", "Female, clean", 0], ["sector_f_clean", "Sector", "Female, clean", 0], ["seven_f_clean", "Seven", "Female, clean", 0], ["shields_are_down_f_clean", "Shields are down", "Female, clean", 0], ["target_locked_f_clean", "Target locked", "Female, clean", 0], ["unable_to_comply_f_clean", "Unable to comply", "Female, clean", 0], ["access_denied_f_speaker", "Access denied", "Female, speaker", 0], ["cargo_secured_f_speaker", "Cargo secured", "Female, speaker", 0], ["course_plotted_f_speaker", "Course plotted", "Female, speaker", 0], ["docking_complete_f_speaker", "Docking complete", "Female, speaker", 0], ["helm_is_ready_f_speaker", "Helm is ready", "Female, speaker", 0], ["hull_breach_detected_f_speaker", "Hull breach detected", "Female, speaker", 0], ["incoming_missile_f_speaker", "Incoming missile", "Female, speaker", 0], ["jump_drive_ready_f_speaker", "Jump drive ready", "Female, speaker", 0], ["oxygen_levels_falling_f_speaker", "Oxygen levels falling", "Female, speaker", 0], ["sector_f_speaker", "Sector", "Female, speaker", 0], ["seven_f_speaker", "Seven", "Female, speaker", 0], ["shields_are_down_f_speaker", "Shields are down", "Female, speaker", 0], ["target_locked_f_speaker", "Target locked", "Female, speaker", 0], ["unable_to_comply_f_speaker", "Unable to comply", "Female, speaker", 0], ["access_denied_m_clean", "Access denied", "Male, clean", 0], ["cargo_secured_m_clean", "Cargo secured", "Male, clean", 0], ["course_plotted_m_clean", "Course plotted", "Male, clean", 0], ["docking_complete_m_clean", "Docking complete", "Male, clean", 0], ["helm_is_ready_m_clean", "Helm is ready", "Male, clean", 0], ["hull_breach_detected_m_clean", "Hull breach detected", "Male, clean", 0], ["incoming_missile_m_clean", "Incoming missile", "Male, clean", 0], ["jump_drive_ready_m_clean", "Jump drive ready", "Male, clean", 0], ["oxygen_levels_falling_m_clean", "Oxygen levels falling", "Male, clean", 0], ["sector_m_clean", "Sector", "Male, clean", 0], ["seven_m_clean", "Seven", "Male, clean", 0], ["shields_are_down_m_clean", "Shields are down", "Male, clean", 0], ["target_locked_m_clean", "Target locked", "Male, clean", 0], ["unable_to_comply_m_clean", "Unable to comply", "Male, clean", 0], ["access_denied_m_speaker", "Access denied", "Male, speaker", 0], ["cargo_secured_m_speaker", "Cargo secured", "Male, speaker", 0], ["course_plotted_m_speaker", "Course plotted", "Male, speaker", 0], ["docking_complete_m_speaker", "Docking complete", "Male, speaker", 0], ["helm_is_ready_m_speaker", "Helm is ready", "Male, speaker", 0], ["hull_breach_detected_m_speaker", "Hull breach detected", "Male, speaker", 0], ["incoming_missile_m_speaker", "Incoming missile", "Male, speaker", 0], ["jump_drive_ready_m_speaker", "Jump drive ready", "Male, speaker", 0], ["oxygen_levels_falling_m_speaker", "Oxygen levels falling", "Male, speaker", 0], ["sector_m_speaker", "Sector", "Male, speaker", 0], ["seven_m_speaker", "Seven", "Male, speaker", 0], ["shields_are_down_m_speaker", "Shields are down", "Male, speaker", 0], ["target_locked_m_speaker", "Target locked", "Male, speaker", 0], ["unable_to_comply_m_speaker", "Unable to comply", "Male, speaker", 0]] },
    { id: 'ui', name: 'UI & Menu SFX', sounds: 216, spec: '216 sounds in 3 styles: Minimal, Sci-Fi Glass, Warm Wood', bundle: 1, live: 1, url: 'https://kelvarion.itch.io/ui-menu-sfx-lite', base: '/assets/sound-previews/ui-menu-sfx/sounds/',
      hub: ["minimal_click_01", "minimal_hover_01", "minimal_confirm_01", "minimal_error_01", "glass_click_01", "glass_cancel_01", "glass_notification_01", "glass_level_up_01", "wood_click_01", "wood_confirm_01", "wood_pickup_01", "wood_level_up_01"], pads: [["glass_cancel_01", "Cancel 01", "Sci-Fi Glass", 0], ["minimal_cancel_01", "Cancel 01", "Minimal", 0], ["wood_cancel_01", "Cancel 01", "Warm Wood", 0], ["glass_click_01", "Click 01", "Sci-Fi Glass", 0], ["glass_click_02", "Click 02", "Sci-Fi Glass", 0], ["minimal_click_01", "Click 01", "Minimal", 0], ["minimal_click_02", "Click 02", "Minimal", 0], ["wood_click_01", "Click 01", "Warm Wood", 0], ["wood_click_02", "Click 02", "Warm Wood", 0], ["glass_confirm_01", "Confirm 01", "Sci-Fi Glass", 0], ["minimal_confirm_01", "Confirm 01", "Minimal", 0], ["wood_confirm_01", "Confirm 01", "Warm Wood", 0], ["glass_error_01", "Error 01", "Sci-Fi Glass", 0], ["minimal_error_01", "Error 01", "Minimal", 0], ["wood_error_01", "Error 01", "Warm Wood", 0], ["glass_hover_01", "Hover 01", "Sci-Fi Glass", 0], ["glass_hover_02", "Hover 02", "Sci-Fi Glass", 0], ["minimal_hover_01", "Hover 01", "Minimal", 0], ["minimal_hover_02", "Hover 02", "Minimal", 0], ["wood_hover_01", "Hover 01", "Warm Wood", 0], ["wood_hover_02", "Hover 02", "Warm Wood", 0], ["glass_level_up_01", "Level Up 01", "Sci-Fi Glass", 0], ["minimal_level_up_01", "Level Up 01", "Minimal", 0], ["wood_level_up_01", "Level Up 01", "Warm Wood", 0], ["glass_notification_01", "Notification 01", "Sci-Fi Glass", 0], ["minimal_notification_01", "Notification 01", "Minimal", 0], ["wood_notification_01", "Notification 01", "Warm Wood", 0], ["glass_pickup_01", "Pickup 01", "Sci-Fi Glass", 0], ["minimal_pickup_01", "Pickup 01", "Minimal", 0], ["wood_pickup_01", "Pickup 01", "Warm Wood", 0]] },
    { id: 'retro', name: 'Retro Game SFX', sounds: 259, spec: '259 sounds: 120 arcade, 80 RPG, 59 jingles', bundle: 1, live: 1, url: 'https://kelvarion.itch.io/retro-arcade-sfx-120-wav-ogg', base: '/assets/sound-previews/retro-arcade-sfx/sounds/',
      hub: ["coin_01", "jump_01", "jump_02", "laser_01", "hit_01", "explosion_01", "explosion_02", "powerup_01", "select_01", "switch_01", "alarm_01", "fall_01"], pads: [["alarm_01", "Alarm 01", "Retro", 0], ["coin_01", "Coin 01", "Retro", 0], ["explosion_01", "Explosion 01", "Retro", 0], ["explosion_02", "Explosion 02", "Retro", 0], ["fall_01", "Fall 01", "Retro", 0], ["hit_01", "Hit 01", "Retro", 0], ["jump_01", "Jump 01", "Retro", 0], ["jump_02", "Jump 02", "Retro", 0], ["laser_01", "Laser 01", "Retro", 0], ["powerup_01", "Powerup 01", "Retro", 0], ["select_01", "Select 01", "Retro", 0], ["switch_01", "Switch 01", "Retro", 0]] }
  ];
  PACKS.splice(0, PACKS.length, ...PACKS.filter(p => p.live));
  const URLS = {
    bundle: 'https://itch.io/s/247290/complete-indie-sfx-bundle-789-game-sounds',
    sampler: 'https://kelvarion.itch.io/free-sfx-sampler-30-game-sounds',
    vault: 'https://itch.io/s/251206/indie-dev-vault-8-rigged-creatures-789-sfx-7-godot-kits'
  };
  const $ = s => root.querySelector(s);
  const elTabs = $('.kwp-tabs'), elTitle = $('.kwp-title'), elSub = $('.kwp-sub'), elGrid = $('.kwp-grid');
  const elStatus = $('.kwp-status'), elChecks = $('.kwp-checks'), elTotals = $('.kwp-totals'), elCtas = $('.kwp-ctas');
  const canvas = $('.kwp-scope'), g = canvas.getContext('2d'), waveData = new Uint8Array(1024);
  const single = root.getAttribute('data-pack') || '';
  let activePack = PACKS.find(p => p.id === single) || PACKS[0];
  let shown = [], selected = new Set([activePack.id]), pitchMode = 'clean', revMode = 'dry', gen = 0;
  const tracked = new Set(), cache = new Map(), activeLoops = new Map(), activeVoices = new Set(), irCache = {};
  let ctx = null, dry = null, send = null, conv = null, comp = null, analyser = null, convOn = 0, raf = 0, quietAt = 0;
  const reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const useOgg = !!(new Audio().canPlayType && new Audio().canPlayType('audio/ogg; codecs="vorbis"'));
  let srcTag = 'site';
  try {
    const q = (new URLSearchParams(location.search).get('utm_source') || '').toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 24);
    if (q) srcTag = q;
  } catch (e) {}
  const utm = (u, camp, c) => u + '?utm_source=' + encodeURIComponent(srcTag) + '&utm_medium=audio_pad&utm_campaign=p1_' + camp + '&utm_content=' + c;
  const ctaLink = (cls, url, camp, c, meta, txt) => '<a class="' + cls + '" target="_blank" rel="noopener" data-track="itch_click" data-track-meta="audio-pad:' + meta + '" href="' + utm(url, camp, c) + '">' + txt + '</a>';

  function drawIdle() {
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.strokeStyle = '#24334D'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(0, canvas.height / 2); g.lineTo(canvas.width, canvas.height / 2); g.stroke();
  }
  function sizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2), r = canvas.getBoundingClientRect();
    canvas.width = Math.max(1, Math.round(r.width * dpr)); canvas.height = Math.max(1, Math.round(r.height * dpr));
    drawIdle();
  }
  function drawWave() {
    if (!analyser) return drawIdle();
    analyser.getByteTimeDomainData(waveData);
    const w = canvas.width, h = canvas.height; let peak = 0;
    for (let i = 0; i < waveData.length; i++) peak = Math.max(peak, Math.abs(waveData[i] - 128) / 128);
    g.clearRect(0, 0, w, h); g.strokeStyle = '#1E2C44'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
    if (reduced) { g.fillStyle = '#5EEAD4'; g.fillRect(0, h * 0.35, Math.max(4, w * Math.min(1, peak * 1.4)), h * 0.3); }
    else {
      g.strokeStyle = '#5EEAD4'; g.lineWidth = 2; g.beginPath();
      for (let i = 0; i < waveData.length; i++) {
        const x = (i / (waveData.length - 1)) * w, y = ((waveData[i] - 128) / 128) * (h * 0.44) + h / 2;
        i ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.stroke();
    }
    if (!activeVoices.size && peak < 0.004) {
      if (!quietAt) quietAt = performance.now();
      if (performance.now() - quietAt > 450) { raf = 0; quietAt = 0; return drawIdle(); }
    } else quietAt = 0;
    raf = requestAnimationFrame(drawWave);
  }
  function makeIR(sec, damp) {
    const sr = ctx.sampleRate, len = Math.floor(sr * sec), buf = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const out = buf.getChannelData(ch); let lp = 0;
      for (let i = 0; i < len; i++) { lp += damp * ((Math.random() * 2 - 1) - lp); out[i] = lp * Math.pow(1 - i / len, 2.4); }
    }
    return buf;
  }
  function applyReverb() {
    if (!ctx) return;
    if (revMode === 'dry') { dry.gain.value = 1; send.gain.value = 0; return; }
    if (!irCache[revMode]) irCache[revMode] = revMode === 'room' ? makeIR(0.55, 0.35) : makeIR(1.6, 0.22);
    conv.buffer = irCache[revMode];
    if (!convOn) { send.connect(conv); conv.connect(comp); convOn = 1; }
    dry.gain.value = revMode === 'room' ? 0.88 : 0.80;
    send.gain.value = revMode === 'room' ? 0.28 : 0.42;
  }
  function ensureAudio() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC(); dry = ctx.createGain(); send = ctx.createGain(); conv = ctx.createConvolver();
      comp = ctx.createDynamicsCompressor(); comp.threshold.value = -6; comp.knee.value = 12; comp.ratio.value = 8; comp.attack.value = 0.003; comp.release.value = 0.15;
      analyser = ctx.createAnalyser(); analyser.fftSize = 1024;
      dry.connect(comp); comp.connect(analyser); analyser.connect(ctx.destination); applyReverb();
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  }
  function loadBuffer(pack, stem) {
    const key = pack.id + ':' + stem;
    if (cache.has(key)) return Promise.resolve(cache.get(key));
    const dec = u => fetch(u).then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(ab => ctx.decodeAudioData(ab));
    return dec(pack.base + stem + (useOgg ? '.ogg' : '.mp3'))
      .catch(() => useOgg ? dec(pack.base + stem + '.mp3') : Promise.reject())
      .then(buf => { if (cache.size >= 20) cache.delete(cache.keys().next().value); cache.set(key, buf); return buf; });
  }
  function stopVoice(v) {
    try {
      const t = ctx.currentTime;
      v.gain.gain.cancelScheduledValues(t); v.gain.gain.setValueAtTime(v.gain.gain.value, t);
      v.gain.gain.linearRampToValueAtTime(0.0001, t + 0.025); v.src.stop(t + 0.03);
    } catch (e) {}
    activeVoices.delete(v);
    if (v.btn) { v.btn.classList.remove('is-playing'); v.btn.setAttribute('aria-pressed', 'false'); }
  }
  function stopAll() {
    gen++; Array.from(activeVoices).forEach(stopVoice); activeLoops.clear();
    elStatus.textContent = 'Stopped. Select any pad to audition.';
  }
  function triggerPad(btn, pack, pad) {
    if (btn.classList.contains('is-loading')) return;
    ensureAudio();
    const [stem, label, , loopFlag] = pad, isLoop = !!loopFlag, lkey = pack.id + ':' + stem, myGen = gen;
    if (isLoop && activeLoops.has(lkey)) { stopVoice(activeLoops.get(lkey)); activeLoops.delete(lkey); elStatus.textContent = 'Stopped loop: ' + label; return; }
    if (isLoop && /_mix$/.test(stem)) { activeLoops.forEach(stopVoice); activeLoops.clear(); }
    if (!tracked.has(pack.id)) { tracked.add(pack.id); if (window.kwTrack) window.kwTrack('dev_sfx_demo_click', pack.id); }
    btn.classList.add('is-loading');
    loadBuffer(pack, stem).then(buf => {
      btn.classList.remove('is-loading');
      if (myGen !== gen) return;
      const src = ctx.createBufferSource(), vg = ctx.createGain();
      const rate = pitchMode === 'rand' ? +(0.9 + Math.random() * 0.2).toFixed(2) : (pitchMode === 'deep' ? 0.85 : 1);
      src.buffer = buf; src.loop = isLoop; src.playbackRate.value = rate;
      src.connect(vg); vg.connect(dry); vg.connect(send);
      const voice = { src, gain: vg, btn };
      activeVoices.add(voice); if (isLoop) activeLoops.set(lkey, voice);
      btn.classList.add('is-playing'); btn.setAttribute('aria-pressed', 'true');
      src.onended = () => {
        activeVoices.delete(voice); if (activeLoops.get(lkey) === voice) activeLoops.delete(lkey);
        if (!isLoop) { btn.classList.remove('is-playing'); btn.setAttribute('aria-pressed', 'false'); }
      };
      src.start(0);
      elStatus.textContent = 'Playing: ' + label + ' (' + rate.toFixed(2) + 'x, ' + revMode + (isLoop ? ', loop' : '') + ')';
      if (!raf) raf = requestAnimationFrame(drawWave);
    }).catch(() => { btn.classList.remove('is-loading'); elStatus.textContent = 'Could not load preview clip: ' + label; });
  }
  function renderDeck() {
    elTitle.textContent = activePack.name; elSub.textContent = activePack.spec; elTabs.hidden = !!single;
    elTabs.innerHTML = PACKS.map(p => '<button type="button" role="tab" data-tab="' + p.id + '" aria-selected="' + (p.id === activePack.id) + '">' + p.name + '</button>').join('');
    shown = single || !activePack.hub ? activePack.pads : activePack.hub.map(s => activePack.pads.find(p => p[0] === s));
    elGrid.innerHTML = shown.map((pad, i) => '<button type="button" class="kwp-pad" data-idx="' + i + '" aria-pressed="false">' +
      (i < 9 ? '<kbd class="kwp-key" aria-hidden="true">' + (i + 1) + '</kbd>' : '') +
      '<span class="kwp-pad-n">' + pad[1] + '</span><span class="kwp-pad-t">' + pad[2] + (pad[3] ? '<span class="kwp-loop">LOOP</span>' : '') + '</span></button>').join('');
  }
  function renderCalc() {
    elChecks.innerHTML = PACKS.map(p => '<label class="kwp-chk"><input type="checkbox" data-pick="' + p.id + '"' + (selected.has(p.id) ? ' checked' : '') + '><span><strong>' + p.name + (p.bundle ? '<span class="kwp-badge">In 789 Bundle</span>' : '') + '</strong><span>' + p.sounds + ' sounds (' + (p.sounds * 2) + ' WAV+OGG)</span></span></label>').join('');
    const picked = PACKS.filter(p => selected.has(p.id)), core = picked.filter(p => p.bundle), extra = picked.filter(p => !p.bundle);
    if (!picked.length) {
      elTotals.innerHTML = '<strong>0 packs selected.</strong> Start with 30 free commercial game sounds (WAV + OGG).';
      elCtas.innerHTML = ctaLink('kwp-cta', URLS.sampler, 'free_sampler', 'calc_empty', 'free-sampler', 'Get 30 Free SFX on itch.io');
      return;
    }
    const ctas = [], packCta = (p, cls, c, prefix) => p.live ? ctaLink(cls, p.url, p.id, c, p.id, prefix + p.name + ' on itch.io') : '<span class="' + cls + '">' + p.name + ': live at itch.io launch</span>';
    if (core.length >= 2) {
      const total = 789 + extra.reduce((s, p) => s + p.sounds, 0);
      elTotals.innerHTML = '<strong>' + total.toLocaleString() + ' total sounds</strong> (' + (total * 2).toLocaleString() + ' WAV + OGG files). Bundle match: all 3 core SFX libraries (789 sounds) ship together in the Complete Indie SFX Bundle.';
      ctas.push(ctaLink('kwp-cta', URLS.bundle, 'sfx_bundle_789', 'calc_primary', 'bundle-789', 'Complete Indie SFX Bundle (789 sounds) on itch.io'));
      extra.forEach(p => ctas.push(packCta(p, 'kwp-cta ghost', 'calc_addon', '+ ')));
    } else {
      const total = picked.reduce((s, p) => s + p.sounds, 0);
      elTotals.innerHTML = '<strong>' + total.toLocaleString() + ' sounds selected</strong> (' + (total * 2).toLocaleString() + ' WAV + OGG files). Free samplers and current prices are live on itch.io.';
      picked.forEach((p, i) => ctas.push(packCta(p, i ? 'kwp-cta ghost' : 'kwp-cta', 'calc_single', 'Get ')));
      if (core.length === 1) ctas.push(ctaLink('kwp-cta ghost', URLS.bundle, 'sfx_bundle_789', 'calc_upsell', 'bundle-789-upsell', 'Or get all 789 SFX in 1 Bundle'));
    }
    if (selected.has('voice') && core.length >= 1) ctas.push(ctaLink('kwp-cta ghost', URLS.vault, 'vault_251206', 'calc_vault', 'vault-251206', 'Need Creatures + Godot kits too? See Indie Dev Vault'));
    elCtas.innerHTML = ctas.join('');
  }
  root.addEventListener('click', ev => {
    const t = ev.target.closest('button'); if (!t) return;
    if (t.matches('[data-tab]')) { stopAll(); activePack = PACKS.find(p => p.id === t.getAttribute('data-tab')); return renderDeck(); }
    if (t.matches('.kwp-stop')) return stopAll();
    if (t.matches('[data-pitch]')) { pitchMode = t.getAttribute('data-pitch'); root.querySelectorAll('[data-pitch]').forEach(b => b.setAttribute('aria-pressed', String(b === t))); return; }
    if (t.matches('[data-rev]')) { revMode = t.getAttribute('data-rev'); root.querySelectorAll('[data-rev]').forEach(b => b.setAttribute('aria-pressed', String(b === t))); return applyReverb(); }
    if (t.matches('.kwp-pad')) return triggerPad(t, activePack, shown[Number(t.getAttribute('data-idx'))]);
    if (t.matches('[data-preset="bundle"]')) { selected = new Set(['scifi', 'ui', 'retro']); return renderCalc(); }
    if (t.matches('[data-preset="clear"]')) { selected.clear(); return renderCalc(); }
  });
  elChecks.addEventListener('change', ev => {
    const id = ev.target.getAttribute('data-pick'); if (!id) return;
    ev.target.checked ? selected.add(id) : selected.delete(id); renderCalc();
  });
  document.addEventListener('keydown', ev => {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const el = document.activeElement, tag = el && el.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (el && el.isContentEditable)) return;
    if (ev.key === 'Escape' || ev.key === '0') return stopAll();
    if (/^[1-9]$/.test(ev.key)) { const i = Number(ev.key) - 1, b = elGrid.querySelector('[data-idx="' + i + '"]'); if (b && shown[i]) triggerPad(b, activePack, shown[i]); }
  });
  renderDeck(); renderCalc(); sizeCanvas();
  window.addEventListener('resize', sizeCanvas);
})();
