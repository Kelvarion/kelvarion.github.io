// Graphics suite (ruling 474, 1.0.9): which device this is, what each quality preset turns on, the player's own switches,
// and the one post pass (bloom, colorblind colours). Everything but makePost is plain logic, tested in Node.
(function (root) {
'use strict';

// bloom: half-size glow of the brightest lights. decals: blast scorch marks kept. husks: wrecks left smouldering.
// envRefl: sky reflections on metal, glass and crystal (false, 'light' or true). inking: the outline round buildings and units.
const PRESETS = {
  low: { name: 'Battery Saver', dpr: 0.85, dprMob: 0.80, msaa: false, shadowMap: 0, shadowMs: 0, unitShadows: false, bloom: false, decals: 0, husks: 0,
    vfxLights: 0, todLights: 0, windClouds: false, envRefl: false, inking: 'off', vfxScale: 0.25, discFill: 0, fpsCap: 30 },
  medium: { name: 'Medium', dpr: 1.5, dprMob: 1.35, msaa: true, shadowMap: 1024, shadowMs: 33, unitShadows: false, bloom: false, decals: 16, husks: 6,
    vfxLights: 1, todLights: 1, windClouds: true, envRefl: 'light', inking: 'normal', vfxScale: 0.6, discFill: 0.15, fpsCap: 0 },
  high: { name: 'High', dpr: 2.0, dprMob: 1.65, msaa: true, shadowMap: 2048, shadowMs: 0, unitShadows: true, bloom: true, decals: 32, husks: 10,
    vfxLights: 3, todLights: 2, windClouds: true, envRefl: true, inking: 'normal', vfxScale: 1.0, discFill: 0.2, fpsCap: 0 },
  ultra: { name: 'Ultra', dpr: 2.0, dprMob: 1.85, msaa: true, shadowMap: 2048, shadowMs: 0, unitShadows: true, bloom: true, decals: 48, husks: 16,
    vfxLights: 3, todLights: 2, windClouds: true, envRefl: true, inking: 'normal', vfxScale: 1.25, discFill: 0.2, fpsCap: 0 },
};
const ORDER = ['low', 'medium', 'high', 'ultra'];
// 1.0.13: an Android phone that Auto puts on Medium (most 4 and 6 GB phones) runs it lean: no edge smoothing, one device
// pixel, the soft blobs under things in place of the shadow map, and 30 fps while nothing moves. Picking a preset by hand
// takes that preset as it is.
const LITE = { msaa: false, dpr: 1, dprMob: 1, shadowMap: 0, shadowMs: 0, unitShadows: false };
function preset(tier, lite) { const p = PRESETS[tier] || PRESETS.high; return lite && tier === 'medium' ? Object.assign({}, p, LITE) : p; }
const FPS_CHOICES = ['auto', '30', '60', 'max'];
const INK = { off: [0, 1], normal: [1, 1], strong: [1.75, 1.7] };   // [how dark, how wide]

// ---- which device this is --------------------------------------------------------------------------------------------
function cleanGpuName(raw) {
  let s = String(raw || '').trim();
  if (!s) return '';
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(s)) return 'Software renderer';
  const m = /^ANGLE \((.*)\)$/.exec(s);
  if (m) { const parts = m[1].split(', '); s = parts.length > 1 ? parts[1] : parts[0]; }
  s = s.replace(/^ANGLE Metal Renderer:\s*/i, '').replace(/\((?:TM|R)\)/gi, '').replace(/\s*\(0x[0-9a-f]+\)/gi, '')
    .replace(/\s+(Direct3D|D3D|OpenGL|vs_\d|ps_\d).*$/i, '').replace(/^NVIDIA\s+(?=GeForce|Quadro|RTX|GTX)/i, '')
    .replace(/^(Qualcomm|ARM)\s+/i, '').replace(/\s+/g, ' ').trim();
  return s.slice(0, 40);
}
// The tier a graphics chip's name says, or null when the name says nothing. desktop: it is a PC or Mac part.
function classifyGpu(raw) {
  const r = String(raw || '').toLowerCase().replace(/\((tm|r)\)/g, '');
  const is = (tier, desktop) => ({ tier, desktop: !!desktop });
  let m;
  if (!r) return null;
  if (/swiftshader|llvmpipe|softpipe|software|basic render/.test(r)) return is('low', false);
  if ((m = /adreno[^0-9]*(\d{3})/.exec(r))) { const n = +m[1]; return is(n >= 730 ? 'high' : n >= 620 ? 'medium' : 'low'); }
  if (/immortalis/.test(r)) return is('high');
  if ((m = /mali[- ]?([gt])(\d{2,3})/.exec(r))) {
    const n = +m[2];
    if (m[1] === 't' || [31, 51, 52, 57].includes(n)) return is('low');
    if ([715, 720, 725, 925].includes(n)) return is('high');
    if ([68, 76, 77, 78, 610, 615, 710].includes(n)) return is('medium');
    return null;
  }
  if (/mali/.test(r)) return null;
  if ((m = /xclipse[^0-9]*(\d{3})/.exec(r))) return is(+m[1] >= 920 ? 'high' : 'medium');
  if (/powervr|rogue/.test(r)) return is('low');
  if (/rtx\s*(a\d{4}|[2-9]0\d\d)/.test(r) || /gtx\s*16\d\d/.test(r) || /\brx\s*[6-9]\d{3}/.test(r)) return is('ultra', true);
  if (/apple m\d+\s*(pro|max|ultra)/.test(r)) return is('ultra', true);
  if (/apple m\d/.test(r)) return is('high', true);
  if (/gtx\s*(10|9)\d\d|iris|\barc\b/.test(r)) return is('high', true);
  if (/(uhd|hd) graphics/.test(r) || /vega\s*[36]\b/.test(r)) return is('medium', true);
  if (/geforce|quadro|radeon|nvidia/.test(r)) return is('high', true);
  const a = /\ba(1[0-9])\b.*gpu|apple a(1[0-9])/.exec(r);
  if (a) return is(+(a[1] || a[2]) >= 16 ? 'high' : 'medium');
  return null;
}
// gl: a WebGL context (may be null). env: { mobile, memory, cores, dpr }; anything left out is read from the browser.
function detectHardwareProfile(gl, env) {
  const e = env || {}, nav = typeof navigator !== 'undefined' ? navigator : {};
  let raw = '', maxTex = 0;
  if (gl) {
    try { const x = gl.getExtension('WEBGL_debug_renderer_info'); raw = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || ''); } catch (_) { raw = ''; }
    try { maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 0; } catch (_) { maxTex = 0; }
  }
  const memory = 'memory' in e ? e.memory : nav.deviceMemory, cores = 'cores' in e ? e.cores : nav.hardwareConcurrency;
  const dpr = 'dpr' in e ? e.dpr : (typeof devicePixelRatio !== 'undefined' ? devicePixelRatio : 1);
  let mobile = !!e.mobile;
  const c = classifyGpu(raw);
  if (c && c.desktop) mobile = false;   // a PC part in a narrow window is still a PC
  let tier = c ? c.tier : mobile ? 'medium' : 'high', why = c ? 'graphics chip' : 'unknown chip';
  if (mobile) {
    if (!c && cores > 0 && memory > 0 && !(memory >= 4 && cores >= 6)) { tier = 'low'; why = 'small device'; }
    if ((memory > 0 && memory <= 3) || (cores > 0 && cores <= 4)) { tier = 'low'; why = 'little memory or few cores'; }
    if (tier === 'high' && memory > 0 && memory < 6) { tier = 'medium'; why = 'memory'; }
  }
  if (maxTex > 0 && maxTex < 4096) { tier = 'low'; why = 'small textures only'; }
  const android = 'android' in e ? !!e.android : /android/i.test(nav.userAgent || '');
  return { tier, lite: mobile && android && tier === 'medium', gpu: cleanGpuName(raw), raw, memory: memory > 0 ? memory : 0, cores: cores > 0 ? cores : 0, maxTex, mobile, dpr: dpr || 1, why };
}

// ---- the player's switches -------------------------------------------------------------------------------------------
const ADV = { bloom: ['off', 'on'], shadows: ['off', 'medium', 'high'], scorch: ['off', 'reduced', 'full'], refl: ['off', 'on'], wind: ['off', 'on'], res: ['auto', '75', '90', '100'] };
// what a preset itself does, said in a switch's words
function presetValue(tier, key, lite) {
  const p = preset(tier, lite);
  if (key === 'bloom') return p.bloom ? 'on' : 'off';
  if (key === 'shadows') return !p.shadowMap ? 'off' : p.shadowMs ? 'medium' : 'high';
  if (key === 'scorch') return !p.decals ? 'off' : p.decals < 32 ? 'reduced' : 'full';
  if (key === 'refl') return p.envRefl ? 'on' : 'off';
  if (key === 'wind') return p.windClouds ? 'on' : 'off';
  return 'auto';
}
function readPrefs(text) {
  let o = null; try { o = JSON.parse(text); } catch (_) { o = null; }
  const out = { adv: {}, fps: 'auto', cb: false, ink: '' };
  if (!o || typeof o !== 'object') return out;
  if (o.adv && typeof o.adv === 'object') for (const k in ADV) if (ADV[k].includes(o.adv[k]) && o.adv[k] !== 'auto') out.adv[k] = o.adv[k];
  if (FPS_CHOICES.includes(o.fps)) out.fps = o.fps;
  out.cb = o.cb === true;
  if (INK[o.ink]) out.ink = o.ink;
  return out;
}
// a switch set back to what the preset does anyway is no override, so "Custom" goes away again
function setAdv(prefs, tier, key, value, lite) {
  if (!ADV[key] || !ADV[key].includes(value)) return prefs;
  const adv = Object.assign({}, prefs.adv);
  if (value === presetValue(tier, key, lite)) delete adv[key]; else adv[key] = value;
  return Object.assign({}, prefs, { adv });
}
const isCustom = prefs => Object.keys(prefs.adv || {}).length > 0;
// preset plus switches: what the renderer reads
function effective(tier, prefs, lite) {
  const q = Object.assign({}, preset(tier, lite)), adv = (prefs && prefs.adv) || {};
  if (adv.bloom) q.bloom = adv.bloom === 'on';
  if (adv.shadows === 'off') Object.assign(q, { shadowMap: 0, shadowMs: 0, unitShadows: false });
  else if (adv.shadows === 'medium') Object.assign(q, { shadowMap: 1024, shadowMs: 33, unitShadows: false });
  else if (adv.shadows === 'high') Object.assign(q, { shadowMap: 2048, shadowMs: 0, unitShadows: true });
  if (adv.scorch === 'off') Object.assign(q, { decals: 0, husks: 0, vfxLights: 0 });
  else if (adv.scorch === 'reduced') Object.assign(q, { decals: 16, husks: 6, vfxLights: 1 });
  else if (adv.scorch === 'full') Object.assign(q, { decals: 48, husks: 16, vfxLights: 3 });
  if (adv.refl) q.envRefl = adv.refl === 'on';
  if (adv.wind) q.windClouds = adv.wind === 'on';
  q.inking = (prefs && prefs.ink) || q.inking;
  q.res = adv.res ? +adv.res / 100 : 0;
  return q;
}
// the frame cap: 0 is none. phoneHalf: a 120 Hz phone on Auto draws an even 60
function fpsCap(prefs, o) {
  if (prefs.fps === '30') return 30;
  if (prefs.fps === '60') return 60;
  if (prefs.fps === 'max') return 0;
  if (o.lowBattery || o.idle) return 30;
  if (PRESETS[o.tier] && PRESETS[o.tier].fpsCap) return PRESETS[o.tier].fpsCap;
  return o.phoneHalf || 0;
}
// Auto's next step when frames run late: the glow goes first, then render resolution, then the preset. No reload.
function nextStepDown(o) {
  if (o.bloom) return 'bloom';
  if (!o.fixedRes && o.step < o.steps - 1) return 'res';
  return ORDER.indexOf(o.tier) > 0 ? 'tier' : 'rate';
}

// ---- colorblind colours ----------------------------------------------------------------------------------------------
// STATIC's reds and maroons become orange and gold; your side is already cyan. The same rule as the post pass.
function cbHex(hex) {
  const r = (hex >> 16) & 255, g = (hex >> 8) & 255, b = hex & 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  if (mx !== r || mx - mn < mx * 0.3 || mx < 40) return hex;
  const hue = (g - b) / (mx - mn);   // 0 red, towards 1 yellow, towards -1 magenta
  if (hue > 0.3 || hue < -0.75) return hex;
  const v = Math.min(255, Math.round(mx * 1.12 + 18));
  return (v << 16) | (Math.round(v * 0.62) << 8) | Math.round(mn * 0.35);
}

// the same for the page: every red written in a style sheet, changed and put back
function cbCss(v) {
  return String(v).replace(/#([0-9a-f]{6})\b/gi, (m, h) => { const n = parseInt(h, 16), k = cbHex(n); return k === n ? m : '#' + k.toString(16).padStart(6, '0'); })
    .replace(/(rgba?\(\s*)(\d+)(\s*,\s*)(\d+)(\s*,\s*)(\d+)/g, (m, open, r, c1, gg, c2, b) => { const n = (+r << 16) | (+gg << 8) | +b, k = cbHex(n); return k === n ? m : open + (k >> 16) + c1 + ((k >> 8) & 255) + c2 + (k & 255); });
}
let cbSaved = null;
function cbSheets(doc, on) {
  if (cbSaved) { for (const [st, p, v, pr] of cbSaved) st.setProperty(p, v, pr); cbSaved = null; }
  if (!on || !doc) return 0;
  cbSaved = [];
  const walk = rules => {
    for (let i = 0; rules && i < rules.length; i++) {
      const rule = rules[i], st = rule.style;
      if (st) for (const p of Array.from(st)) { const v = st.getPropertyValue(p), nv = cbCss(v); if (nv !== v) { const pr = st.getPropertyPriority(p); cbSaved.push([st, p, v, pr]); st.setProperty(p, nv, pr); } }
      if (rule.cssRules) walk(rule.cssRules);
    }
  };
  for (const sheet of Array.from(doc.styleSheets)) { try { walk(sheet.cssRules); } catch (_) { /* a sheet from elsewhere */ } }
  return cbSaved.length;
}

// ---- the post pass ---------------------------------------------------------------------------------------------------
// The finished picture is copied off the canvas, so no scene material changes and nothing recompiles during play.
function makePost(THREE, renderer) {
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), scene = new THREE.Scene();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; scene.add(quad);
  const vs = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';
  const mk = (fs, uniforms, extra) => new THREE.ShaderMaterial(Object.assign({ vertexShader: vs, fragmentShader: 'varying vec2 vUv; uniform sampler2D tex;\n' + fs,
    uniforms: Object.assign({ tex: { value: null } }, uniforms), depthTest: false, depthWrite: false, toneMapped: false }, extra || {}));
  // the brightest parts only; strongly coloured lights count in full, near-white (snow, pale walls) much less
  const bright = mk(`void main(){ vec3 c = texture2D( tex, vUv ).rgb; float mx = max( c.r, max( c.g, c.b ) ), mn = min( c.r, min( c.g, c.b ) );
    float sat = ( mx - mn ) / max( mx, 1e-3 ); gl_FragColor = vec4( c * smoothstep( 0.85, 1.0, mx ) * mix( 0.12, 1.0, smoothstep( 0.15, 0.6, sat ) ), 1.0 ); }`, {});
  const blur = mk(`uniform vec2 dir; void main(){ vec3 c = texture2D( tex, vUv ).rgb * 0.2270;
    c += ( texture2D( tex, vUv + dir * 1.3846 ).rgb + texture2D( tex, vUv - dir * 1.3846 ).rgb ) * 0.3162;
    c += ( texture2D( tex, vUv + dir * 3.2308 ).rgb + texture2D( tex, vUv - dir * 3.2308 ).rgb ) * 0.0703; gl_FragColor = vec4( c, 1.0 ); }`, { dir: { value: new THREE.Vector2() } });
  const add = mk('uniform float k; void main(){ gl_FragColor = vec4( texture2D( tex, vUv ).rgb * k, 1.0 ); }', { k: { value: 0.8 } }, { blending: THREE.AdditiveBlending, transparent: true });
  const remap = mk(`void main(){ vec3 c = texture2D( tex, vUv ).rgb; float mx = max( c.r, max( c.g, c.b ) ), mn = min( c.r, min( c.g, c.b ) ), d = mx - mn;
    if ( mx == c.r && d > mx * 0.45 && mx > 0.2 ) { float h = ( c.g - c.b ) / d;
      float k = smoothstep( 0.36, 0.22, h ) * smoothstep( -0.85, -0.65, h ) * smoothstep( 0.45, 0.62, d / mx );
      float v = min( 1.0, mx * 1.12 + 0.07 ); c = mix( c, vec3( v, v * 0.62, mn * 0.35 ), k ); }
    gl_FragColor = vec4( c, 1.0 ); }`, {});
  const size = new THREE.Vector2(), origin = new THREE.Vector2();
  let frame = null, a = null, b = null, w = 0, h = 0;
  const fit = () => {
    renderer.getDrawingBufferSize(size);
    if (size.x === w && size.y === h) return;
    w = size.x; h = size.y; dispose();
    frame = new THREE.FramebufferTexture(w, h, THREE.RGBAFormat); frame.minFilter = frame.magFilter = THREE.LinearFilter;
    const half = () => new THREE.WebGLRenderTarget(Math.max(1, w >> 1), Math.max(1, h >> 1), { depthBuffer: false, stencilBuffer: false });
    a = half(); b = half();
  };
  function dispose() { if (frame) frame.dispose(); if (a) a.dispose(); if (b) b.dispose(); frame = a = b = null; }
  const pass = (mat, src, target) => { quad.material = mat; mat.uniforms.tex.value = src; renderer.setRenderTarget(target); renderer.render(scene, cam); };
  return {
    render(o) {
      if (!o.bloom && !o.cb) return;
      fit();
      const auto = renderer.autoClear, count = renderer.info.autoReset, prev = renderer.getRenderTarget();
      renderer.autoClear = false; renderer.info.autoReset = false;
      renderer.copyFramebufferToTexture(origin, frame);
      if (o.cb) { pass(remap, frame, null); if (o.bloom) renderer.copyFramebufferToTexture(origin, frame); }
      if (o.bloom) {
        pass(bright, frame, a);
        for (const s of [1, 2]) {
          blur.uniforms.dir.value.set(s / a.width, 0); pass(blur, a.texture, b);
          blur.uniforms.dir.value.set(0, s / a.height); pass(blur, b.texture, a);
        }
        pass(add, a.texture, null);
      }
      renderer.setRenderTarget(prev); renderer.autoClear = auto; renderer.info.autoReset = count;
    },
    bytes() { return w * h * 4 + (a ? a.width * a.height * 4 * 2 : 0); },
    dispose() { dispose(); w = h = 0; },
  };
}

const api = { PRESETS, ORDER, FPS_CHOICES, INK, ADV, cleanGpuName, classifyGpu, detectHardwareProfile, presetValue, readPrefs, setAdv, isCustom, effective, fpsCap, nextStepDown, cbHex, cbCss, cbSheets, makePost };
root.SNSGfx = api;
if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
