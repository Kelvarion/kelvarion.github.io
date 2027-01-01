// Signal and Static: the building pictures in memory (1.1, Pillar 5). Two things:
//   1. Where the graphics chip reads ASTC or ETC2 and the build carries assets/tex_*.bin (window.SNS_KTX: the Android app),
//      the pictures are unpacked beside the page (texworker.js) into blocks the chip samples as they are: one byte a pixel
//      (ASTC) or half a byte (ETC2) in place of four. Anything that goes wrong on the way leaves the WebP pictures in place.
//   2. Every building picture, of either kind, is let go on the page's side once the chip has it: it was a second copy of
//      the same pixels in the same memory. When the graphics context is lost the pictures are made again from the files.
(function (root) {
'use strict';
const FILE = { hq: 'assets/tex_hq.bin', rest: 'assets/tex_rest.bin' };
const WAIT = 20000;   // a worker that has not answered by then never will: the WebP pictures are used
let mode = null, why = 'off', worker = null, nextId = 0, idleT = 0;
const asked = new Map(), first = {}, held = new Map(), stats = { packed: 0, released: 0, restored: 0, waitMs: 0, failed: '' };   // waitMs: the slowest answer of the worker

// 'astc' | 'etc2' | null, from what the chip says it reads
function init(renderer) {
  mode = null; why = 'off';
  if (root.SNS_KTX && root.Worker && renderer && renderer.capabilities.isWebGL2) {
    const E = renderer.extensions;
    mode = E.has('WEBGL_compressed_texture_astc') ? 'astc' : E.has('WEBGL_compressed_texture_etc') ? 'etc2' : null;
    why = mode || 'this graphics chip reads neither ASTC nor ETC2';
  }
  const c = renderer && renderer.domElement;
  if (c) { c.addEventListener('webglcontextlost', lost); }
  return mode;
}

function fail(err) {
  stats.failed = String(err && err.message || err).slice(0, 200);
  console.warn('texkit: WebP pictures instead (' + stats.failed + ')');
  mode = null; why = 'failed';
  if (worker) { worker.terminate(); worker = null; }
  for (const a of asked.values()) { clearTimeout(a.to); a.done(null); }
  asked.clear();
}
// one job for the worker; it is let go a few seconds after the last answer, and its working memory with it. how: the
// kind of blocks; a picture being read again keeps the kind it had, whatever went wrong with another file since
function ask(file, models, maxSide, how) {
  how = how || mode;
  return new Promise(done => {
    if (!how) { done(null); return; }
    clearTimeout(idleT);
    try {
      if (!worker) {
        worker = new Worker('texworker.js?v=1');
        worker.onerror = e => fail(e.message || 'the worker did not start');
        worker.onmessage = e => {
          const d = e.data, a = asked.get(d.id);
          if (!a) return;
          if (d.error) { fail(d.error); return; }
          asked.delete(d.id); clearTimeout(a.to); stats.waitMs = Math.max(stats.waitMs, Math.round(performance.now() - a.t));
          for (const name in d.models) for (const i in d.models[name]) d.models[name][i].from.how = a.how;
          a.done(d.models);
          if (!asked.size) idleT = setTimeout(() => { if (worker && !asked.size) { worker.terminate(); worker = null; } }, 4000);
        };
      }
      const id = ++nextId;
      asked.set(id, { done, how, t: performance.now(), to: setTimeout(() => fail('no answer from the worker'), WAIT) });
      worker.postMessage({ id, url: new URL(file, document.baseURI).href, base: new URL('vendor/basis/', document.baseURI).href, models, mode: how, maxSide: maxSide || 0 });
    } catch (e) { fail(e); done(null); }
  });
}

// The packed pictures of one model, by picture number, or null: then the WebP ones are used. Each file is asked for once
// and holds several models, so what one call does not take waits for the next.
function model(name, maxSide) {
  if (!mode) return Promise.resolve(null);
  const part = name === 'hq' ? 'hq' : 'rest';
  if (!first[part]) first[part] = ask(FILE[part], null, maxSide);
  return first[part].then(all => {
    const got = all && all[name];
    if (got) delete all[name];
    return got || null;
  });
}

// a glTF sampler's words in three.js's
const FILTER = { 9728: 'NearestFilter', 9729: 'LinearFilter', 9984: 'NearestMipmapNearestFilter', 9985: 'LinearMipmapNearestFilter', 9986: 'NearestMipmapLinearFilter', 9987: 'LinearMipmapLinearFilter' };
const WRAP = { 33071: 'ClampToEdgeWrapping', 33648: 'MirroredRepeatWrapping', 10497: 'RepeatWrapping' };
const format = how => (how === 'astc' ? THREE.RGBA_ASTC_4x4_Format : THREE.RGB_ETC2_Format);
function texture(data, sampler) {
  const s = sampler || {}, t = new THREE.CompressedTexture(data.mips, data.mips[0].width, data.mips[0].height, format(data.from.how));
  t.magFilter = THREE[FILTER[s.magFilter]] || THREE.LinearFilter;
  t.minFilter = THREE[FILTER[s.minFilter]] || THREE.LinearMipmapLinearFilter;
  t.wrapS = THREE[WRAP[s.wrapS]] || THREE.RepeatWrapping;
  t.wrapT = THREE[WRAP[s.wrapT]] || THREE.RepeatWrapping;
  t.flipY = false;
  t.userData.packed = data.from;   // { model, image, how }: where to get it again
  t.needsUpdate = true;
  stats.packed++;
  return t;
}
// GLTFLoader's picture step, answered from the packed pictures; a picture that is not among them is read as always
function plugin(got) {
  return parser => ({
    name: 'SNS_packed_pictures',
    loadTexture(i) {
      const def = parser.json.textures[i], data = got[def.source];
      return data ? Promise.resolve(texture(data, (parser.json.samplers || [])[def.sampler])) : null;
    },
  });
}

// ---- the page's own copy ------------------------------------------------------------------------------------------------
// tex: a building picture that is never edited again. refill: puts its pixels back (a promise), for a lost context.
function keep(tex, refill) {
  if (!tex || held.has(tex)) return;
  const e = { tex, refill, gone: false };
  held.set(tex, e);
  arm(e);
}
function arm(e) { e.tex.onUpdate = () => { e.tex.onUpdate = null; release(e); }; }   // three.js calls this right after the upload
function release(e) {
  const t = e.tex;
  // two textures on one picture (none today) would share the pixels: then they stay
  for (const o of held.keys()) if (o !== t && o.source === t.source) return;
  if (t.isCompressedTexture) {
    t.mipmaps = t.mipmaps.map(m => ({ width: m.width, height: m.height, data: null }));
  } else {
    const img = t.source.data;
    if (!img || !(img.width > 4)) return;
    t.source.data = { width: img.width, height: img.height };
    if (img.close) img.close(); else if (img.getContext) { img.width = 0; img.height = 0; }
  }
  e.gone = true; stats.released++;
}
// The chip forgets everything with its context, and three.js would upload from pixels that are no longer here. A plain
// grey stands in until the file has been read again (a fraction of a second).
function lost() {
  for (const e of held.values()) {
    if (!e.gone) continue;
    const t = e.tex;
    t.onUpdate = null;
    t.dispose();
    if (t.isCompressedTexture) {
      t.mipmaps = [{ width: 4, height: 4, data: t.userData.packed.how === 'astc' ? new Uint8Array([0xFC, 0xFD, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0, 0x80, 0, 0x80, 0, 0x80, 0xFF, 0xFF]) : new Uint8Array([0x80, 0x80, 0x80, 0x02, 0, 0, 0, 0]) }];
      t.image = { width: 4, height: 4 };
    } else {
      t.source.data = new ImageData(new Uint8ClampedArray(64).fill(128), 4, 4);
    }
    e.gone = false;
    t.needsUpdate = true;
    e.refill(t).then(() => {
      t.dispose();   // the stand-in's picture on the chip has another size
      t.needsUpdate = true;
      arm(e);
      stats.restored++;
    }, err => console.warn('texkit: a picture did not come back', err && err.message || err));
  }
}
// the packed picture of one texture, read again (a lost context)
let again = null;
function refillPacked(maxSide) {
  return tex => {
    const from = tex.userData.packed;
    if (!again) {   // everything asked for in this turn goes in one job per file
      again = { want: {}, job: null };
      again.job = Promise.resolve().then(() => {
        const w = again.want; again = null;
        return Promise.all(Object.keys(w).map(part => ask(FILE[part], w[part], maxSide, from.how))).then(r => Object.assign({}, ...r));
      });
    }
    const part = from.model === 'hq' ? 'hq' : 'rest';
    ((again.want[part] = again.want[part] || {})[from.model] = again.want[part][from.model] || []).push(from.image);
    return again.job.then(all => {
      const d = all && all[from.model] && all[from.model][from.image];
      if (!d) throw new Error('not in the file: ' + from.model + ' ' + from.image);
      tex.mipmaps = d.mips;
      tex.image = { width: d.mips[0].width, height: d.mips[0].height };
    });
  };
}

root.SNSTexKit = { init, model, plugin, keep, refillPacked, get mode() { return mode; }, state: () => Object.assign({ mode, why }, stats) };
})(typeof self !== 'undefined' ? self : this);
