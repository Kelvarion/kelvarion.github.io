// Mochi viewer. The recolour follows region_recolor.gdshader from the pack: the mask picks a region,
// the painted brightness divided by that region's mean keeps the shading under the new colour.
(function () {
  'use strict';
  // [key in the Godot script, label, mean linear brightness of the paint in that region]
  var REGIONS = [
    ['body', 'Body', 0.6589], ['belly', 'Belly and muzzle', 0.7091], ['accent', 'Accents (the bow)', 0.2573],
    ['eye', 'Eyes', 0.0819], ['mouth', 'Nose and mouth', 0.6216]
  ];
  var SWATCHES = [['8a5a3c', 'brown'], ['3c3a52', 'slate'], ['4f7fd0', 'blue'], ['5fb87a', 'green'], ['f0a3c0', 'pink'], ['f2c14e', 'gold'], ['d9473f', 'red']];
  var COATS = [
    ['As painted', {}],
    ['Cocoa', { body: '8a5a3c', belly: 'f2e3d3', accent: 'd9473f' }],
    ['Midnight', { body: '4a4766', belly: 'c5c2da', accent: 'f2b134', eye: '2f7fbf' }],
    ['Mint', { body: 'a8e0c4', belly: 'eefaf3', accent: 'e86a9a' }],
    ['Berry', { body: 'f0a3c0', belly: 'ffe4ee', accent: '7a3fb0' }],
    ['Gold', { body: 'f2c14e', belly: 'ffe7a8', accent: '8c2f2f' }]
  ];
  var HEX = /^[0-9a-f]{6}$/;
  var coat = {};
  var seen = {};
  function $(id) { return document.getElementById(id); }
  function track(what) { if (!seen[what] && window.kwTrack) { seen[what] = 1; window.kwTrack('creature_preview', what); } }

  // A shared link carries the coat after the #, for example #body=8a5a3c&accent=d9473f
  function readHash() {
    var out = {};
    location.hash.slice(1).split('&').forEach(function (pair) {
      var kv = pair.split('=');
      if (REGIONS.some(function (r) { return r[0] === kv[0]; }) && HEX.test(kv[1] || '')) out[kv[0]] = kv[1];
    });
    return out;
  }
  function hashFor() { return REGIONS.filter(function (r) { return coat[r[0]]; }).map(function (r) { return r[0] + '=' + coat[r[0]]; }).join('&'); }

  var tints = null; // THREE.Vector4 per region once the model is up
  function paintModel() {
    if (!tints) return;
    REGIONS.forEach(function (r, i) {
      var hex = coat[r[0]];
      if (!hex) { tints[i].set(1, 1, 1, 0); return; }
      var c = new THREE.Color('#' + hex).convertSRGBToLinear();
      tints[i].set(c.r, c.g, c.b, 1);
    });
  }

  function codeText() {
    var picked = REGIONS.filter(function (r) { return coat[r[0]]; });
    if (!picked.length) return '# Pick a colour above and the line appears here.';
    return 'RegionRecolor.apply($mochi, preload("res://region_masks/mochi_regions.png"),\n\t{' +
      picked.map(function (r) { return '"' + r[0] + '": Color("' + coat[r[0]] + '")'; }).join(', ') + '})';
  }

  function sync() {
    paintModel();
    REGIONS.forEach(function (r) {
      var box = $('sw-' + r[0]);
      box.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', String((coat[r[0]] || '') === b.dataset.hex)); });
      box.querySelector('input').value = '#' + (coat[r[0]] || '808080');
    });
    var key = JSON.stringify(REGIONS.map(function (r) { return coat[r[0]] || ''; }));
    $('coats').querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.key === key)); });
    $('code').textContent = codeText();
    $('shared').textContent = '';
    $('copied').textContent = '';
    var h = hashFor();
    history.replaceState(null, '', h ? '#' + h : location.pathname + location.search);
  }

  function buildControls() {
    COATS.forEach(function (c) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = c[0];
      b.dataset.key = JSON.stringify(REGIONS.map(function (r) { return c[1][r[0]] || ''; }));
      b.addEventListener('click', function () { coat = Object.assign({}, c[1]); sync(); sound('vfx_recolor_pop'); track('recolour'); });
      $('coats').appendChild(b);
    });
    REGIONS.forEach(function (r) {
      var wrap = document.createElement('div');
      wrap.className = 'region';
      var name = document.createElement('p');
      name.textContent = r[1];
      var row = document.createElement('div');
      row.className = 'sw';
      row.id = 'sw-' + r[0];
      row.setAttribute('role', 'group');
      row.setAttribute('aria-label', r[1] + ' colour');
      function swatch(hex, label) {
        var b = document.createElement('button');
        b.type = 'button';
        b.dataset.hex = hex;
        if (hex) { b.style.background = '#' + hex; b.setAttribute('aria-label', label); b.title = label; }
        else { b.className = 'painted'; b.textContent = 'Painted'; }
        b.addEventListener('click', function () { if (hex) coat[r[0]] = hex; else delete coat[r[0]]; sync(); sound('vfx_recolor_pop'); track('recolour'); });
        row.appendChild(b);
      }
      swatch('', '');
      SWATCHES.forEach(function (s) { swatch(s[0], s[1]); });
      var own = document.createElement('input');
      own.type = 'color';
      own.setAttribute('aria-label', r[1] + ': your own colour');
      own.title = 'Your own colour';
      own.addEventListener('input', function () { coat[r[0]] = own.value.slice(1).toLowerCase(); sync(); track('recolour'); });
        own.addEventListener('change', function () { sound('vfx_recolor_pop'); });
      row.appendChild(own);
      wrap.appendChild(name);
      wrap.appendChild(row);
      $('regions').appendChild(wrap);
    });
  }

  function copy(text, said) {
    function no() { said.textContent = 'Could not copy. Select the text and copy it by hand.'; }
    if (!navigator.clipboard) return no();
    navigator.clipboard.writeText(text).then(function () { said.textContent = 'Copied.'; }, no);
  }

  // Sound is off on every visit. No sound file is fetched and no audio starts before the visitor presses the button.
  var CUES = ['mochi_attack', 'mochi_hit', 'mochi_death', 'mochi_happy', 'vfx_recolor_pop'];
  var audio = null, buffers = {}, playing = [], soundOn = false;
  function quiet() { playing.forEach(function (p) { try { p.stop(); } catch (e) {} }); playing = []; }
  function sound(name) {
    if (!soundOn || !audio || !buffers[name]) return;
    var p = audio.createBufferSource();
    p.buffer = buffers[name];
    p.connect(audio.destination);
    p.onended = function () { playing = playing.filter(function (x) { return x !== p; }); };
    playing.push(p);
    p.start();
  }
  function loadSounds() {
    var ogg = new Audio().canPlayType('audio/ogg; codecs="vorbis"');
    CUES.forEach(function (name) {
      fetch('sound/' + name + (ogg ? '.ogg' : '.mp3')).then(function (r) {
        if (!r.ok) throw new Error(r.status);
        return r.arrayBuffer();
      }).then(function (b) {
        audio.decodeAudioData(b, function (d) { buffers[name] = d; }, function () {});
      }).catch(function () {});
    });
  }
  $('sound').addEventListener('click', function () {
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) { this.textContent = 'No sound here'; this.disabled = true; return; }
    soundOn = !soundOn;
    if (soundOn && !audio) { audio = new Ctx(); loadSounds(); }
    if (soundOn) { audio.resume(); track('sound_on'); } else { quiet(); audio.suspend(); }
    this.setAttribute('aria-pressed', String(soundOn));
    this.textContent = soundOn ? 'Sound: on' : 'Sound: off';
  });

  buildControls();
  coat = readHash();
  sync();
  window.addEventListener('hashchange', function () { coat = readHash(); sync(); });
  $('copy').addEventListener('click', function () { copy(codeText(), $('copied')); track('copy_code'); });
  $('share').addEventListener('click', function () { copy(location.href, $('shared')); track('share'); });

  // 3D view
  var status = $('status');
  var canvas = $('view');
  var stage = $('stage');
  var renderer;
  function underHeader() {
    var nav = document.querySelector('.nav');
    if (nav) stage.closest('.cv').style.setProperty('--navh', nav.offsetHeight + 'px');
  }
  underHeader();
  window.addEventListener('resize', underHeader);
  function fail() {
    status.textContent = 'This browser cannot show the 3D view. The download and the pictures below still work.';
  }
  if (!window.THREE || !THREE.GLTFLoader) return fail();
  try {
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
  } catch (e) {
    return fail();
  }
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

  var scene = new THREE.Scene();
  var camera = new THREE.PerspectiveCamera(28, 1, 0.01, 100);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8c958c, 0.72));
  var key = new THREE.DirectionalLight(0xfff2e2, 0.72);
  key.position.set(2, 4, 3);
  scene.add(key);
  var rim = new THREE.DirectionalLight(0xdfe8ff, 0.3);
  rim.position.set(-3, 2, -3);
  scene.add(rim);

  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var yaw = 0.35, pitch = 0.16, zoom = 1, touched = !!reduced;
  var centre = new THREE.Vector3(), radius = 1;
  var mixer = null, actions = {}, current = null, clock = new THREE.Clock(), onScreen = true, spin = 0;

  // The ears swing far out in the combat clips and the body falls to its side, so the view steps back and follows.
  var wide = 1, pan = 0, look = new THREE.Vector3();
  function follow(dt) {
    var down = current && current === actions.death;
    var fight = down || (current && (current === actions.attack || current === actions.hit));
    var k = 1 - Math.exp(-dt * (fight ? 9 : 3));
    wide += ((fight ? 1.3 : 1) - wide) * k;
    pan += ((down && current.time > 0.7 ? 1 : 0) - pan) * k;
    look.set(centre.x - radius * 0.3 * pan, centre.y - radius * 0.12 * pan, centre.z);
  }
  function place() {
    // Distance that keeps a sphere of this radius inside the narrower side of the view.
    var half = THREE.MathUtils.degToRad(camera.fov / 2);
    if (camera.aspect < 1) half = Math.atan(Math.tan(half) * camera.aspect);
    var d = radius / Math.sin(half) / zoom * wide;
    var a = yaw + (touched ? 0 : Math.sin(spin * 0.45) * 0.45);
    camera.position.set(
      look.x + d * Math.cos(pitch) * Math.sin(a),
      look.y + d * Math.sin(pitch),
      look.z + d * Math.cos(pitch) * Math.cos(a));
    camera.lookAt(look);
  }
  function resize() {
    var w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  if (window.ResizeObserver) new ResizeObserver(resize).observe(stage);
  else window.addEventListener('resize', resize);
  resize();
  if (window.IntersectionObserver) new IntersectionObserver(function (e) { onScreen = e[0].isIntersecting; }).observe(stage);

  // attack and hit play once and end where idle begins. death plays once and stays down until the next press.
  // The attack sound has its blow 0.10 s in and the strike lands on frame 14 of 30 a second, so it starts at 0.367 s.
  var ONCE = { attack: 1, hit: 1, death: 1 };
  var CUE_AT = { attack: 0.367, hit: 0, death: 0, happy: 0 };
  var cue = null;
  function play(name, quietly) {
    var next = actions[name];
    if (!next || (next === current && !ONCE[name])) return;
    Object.keys(actions).forEach(function (k) { if (actions[k] !== current && actions[k] !== next) actions[k].stop(); });
    next.reset().play();
    if (current && current !== next) current.crossFadeTo(next, ONCE[name] || quietly ? 0.1 : 0.25, false);
    current = next;
    cue = !quietly && name in CUE_AT ? { name: 'mochi_' + name, action: next, at: CUE_AT[name] } : null;
    document.querySelectorAll('[data-anim]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.anim === name)); });
  }
  function cues() {
    if (!cue || cue.action.time < cue.at) return;
    if (cue.action === current) sound(cue.name);
    cue = null;
  }
  document.querySelectorAll('[data-anim]').forEach(function (b) {
    b.addEventListener('click', function () { play(b.dataset.anim); track('anim'); if (ONCE[b.dataset.anim]) track('combat'); });
  });
  document.querySelectorAll('[data-turn]').forEach(function (b) {
    b.addEventListener('click', function () { touched = true; yaw += 0.55 * Number(b.dataset.turn); track('turn'); });
  });
  function zoomBy(f) { zoom = Math.min(2.4, Math.max(0.7, zoom * f)); }
  document.querySelectorAll('[data-zoom]').forEach(function (b) {
    b.addEventListener('click', function () { zoomBy(Number(b.dataset.zoom) > 0 ? 1.18 : 1 / 1.18); });
  });

  // Drag to turn, two fingers to zoom. A vertical swipe still scrolls the page (touch-action: pan-y).
  var points = new Map(), pinch = 0;
  function spread() {
    var p = Array.from(points.values());
    return Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
  }
  canvas.addEventListener('pointerdown', function (e) {
    canvas.setPointerCapture(e.pointerId);
    points.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (points.size === 2) pinch = spread();
    touched = true;
    track('turn');
  });
  canvas.addEventListener('pointermove', function (e) {
    var was = points.get(e.pointerId);
    if (!was) return;
    var dx = e.clientX - was.x, dy = e.clientY - was.y;
    points.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (points.size === 2) {
      var now = spread();
      if (pinch) zoomBy(now / pinch);
      pinch = now;
      return;
    }
    yaw -= dx * 0.011;
    pitch = Math.min(0.85, Math.max(-0.1, pitch + dy * 0.006));
  });
  ['pointerup', 'pointercancel'].forEach(function (n) {
    canvas.addEventListener(n, function (e) { points.delete(e.pointerId); pinch = 0; });
  });

  function shadow(y, size) {
    var c = document.createElement('canvas');
    c.width = c.height = 128;
    var g = c.getContext('2d');
    var fill = g.createRadialGradient(64, 64, 8, 64, 64, 64);
    fill.addColorStop(0, 'rgba(20,40,30,0.42)');
    fill.addColorStop(1, 'rgba(20,40,30,0)');
    g.fillStyle = fill;
    g.fillRect(0, 0, 128, 128);
    var m = new THREE.Mesh(new THREE.PlaneGeometry(size, size),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.y = y + 0.002;
    return m;
  }

  var mask = new THREE.TextureLoader().load('mochi_regions.png');
  mask.flipY = false;
  mask.magFilter = mask.minFilter = THREE.NearestFilter;
  mask.generateMipmaps = false;

  new THREE.GLTFLoader().load('mochi.glb?v=2.1', function (gltf) {
    var model = gltf.scene;
    var vectors = REGIONS.map(function () { return new THREE.Vector4(1, 1, 1, 0); });
    model.traverse(function (o) {
      if (!o.isMesh) return;
      o.frustumCulled = false; // a skinned mesh moves outside its rest box
      o.material.onBeforeCompile = function (shader) {
        shader.uniforms.kvMask = { value: mask };
        shader.uniforms.kvTint = { value: vectors };
        shader.uniforms.kvLevel = { value: REGIONS.map(function (r) { return r[2]; }) };
        shader.fragmentShader = 'uniform sampler2D kvMask;\nuniform vec4 kvTint[5];\nuniform float kvLevel[5];\n' +
          shader.fragmentShader.replace('#include <map_fragment>', [
            '#include <map_fragment>',
            '{',
            '  vec3 m = step(vec3(0.5), texture2D(kvMask, vUv).rgb);',
            '  vec4 tint = kvTint[0]; float level = kvLevel[0];',
            '  if (m.r > 0.5 && m.g > 0.5) { tint = kvTint[3]; level = kvLevel[3]; }',
            '  else if (m.r > 0.5 && m.b > 0.5) { tint = kvTint[4]; level = kvLevel[4]; }',
            '  else if (m.g > 0.5) { tint = kvTint[1]; level = kvLevel[1]; }',
            '  else if (m.b > 0.5) { tint = kvTint[2]; level = kvLevel[2]; }',
            '  float light = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)) / max(level, 0.01);',
            '  diffuseColor.rgb = mix(diffuseColor.rgb, clamp(tint.rgb * light, 0.0, 1.0), tint.a);',
            '}'
          ].join('\n'));
      };
    });
    scene.add(model);
    var box = new THREE.Box3().setFromObject(model);
    var size = box.getSize(new THREE.Vector3());
    box.getCenter(centre);
    radius = Math.max(size.x, size.y, size.z) * 0.81;
    centre.y += size.y * 0.16; // room for the hop of the happy loop
    scene.add(shadow(box.min.y, Math.max(size.x, size.z) * 1.5));
    mixer = new THREE.AnimationMixer(model);
    gltf.animations.forEach(function (clip) {
      var act = actions[clip.name] = mixer.clipAction(clip);
      if (ONCE[clip.name]) { act.setLoop(THREE.LoopOnce, 1); act.clampWhenFinished = true; }
    });
    mixer.addEventListener('finished', function (e) {
      if (e.action === current && current !== actions.death) play('idle', true);
    });
    tints = vectors;
    paintModel();
    play('idle');
    status.textContent = '';
    stage.setAttribute('data-ready', '1');
  }, function (e) {
    if (e.lengthComputable && e.total) status.textContent = 'Loading Mochi: ' + Math.min(100, Math.round(e.loaded / e.total * 100)) + '%';
  }, function () {
    status.textContent = 'Mochi did not load. Reload the page to try again.';
  });

  renderer.setAnimationLoop(function () {
    var dt = Math.min(clock.getDelta(), 0.1);
    if (!onScreen) return;
    spin += dt;
    if (mixer) { mixer.update(dt); cues(); }
    follow(dt);
    place();
    renderer.render(scene, camera);
  });
})();
