// Signal and Static: the base models, unpacked (24 Dec 2026, night-start).
// tools/pack_base_models.py writes assets/base_hq.js and assets/base_rest.js from blender/out_tex: pictures as WebP, points as
// small whole numbers. This turns a packed model back into an ordinary .glb in memory, with the same kind of float points as
// before, so GLTFLoader and everything that reads or bends a model later see no difference.
//   SNS_PACK[name] = { j: the glTF description, a: [[accessor, kind, count, low[], high[]], ...], g: points (base64), i: pictures (base64) }
//   kind: 0 place, 1 direction, 2 picture place, 3 triangles. A stream holds first all low bytes, then all high bytes, of the
//   step from one point to the next (zigzag); triangles are counted back from the highest point met so far.
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make(); else root.SNSModelPack = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  function bytes(b64) {
    var s = atob(b64), n = s.length, u = new Uint8Array(n);
    for (var i = 0; i < n; i++) u[i] = s.charCodeAt(i);
    return u;
  }
  var PARTS = [3, 3, 2, 1], TYPE = ['VEC3', 'VEC3', 'VEC2', 'SCALAR'];
  function toGlb(pack) {
    var raw = bytes(pack.g), at = 0, j = JSON.parse(JSON.stringify(pack.j)), views = [], parts = [], size = 0;
    function add(u, target) {
      var v = { buffer: 0, byteOffset: size, byteLength: u.byteLength };
      if (target) v.target = target;
      views.push(v); parts.push([size, u]); size += (u.byteLength + 3) & ~3;
      return views.length - 1;
    }
    function stream(n) {   // n small whole numbers, still zigzag
      var o = new Uint16Array(n);
      for (var i = 0; i < n; i++) o[i] = raw[at + i] | raw[at + n + i] << 8;
      at += 2 * n;
      return o;
    }
    pack.a.forEach(function (d) {
      var ai = d[0], kind = d[1], n = d[2], A = j.accessors[ai], c, i, k, q, z, out;
      A.count = n; A.type = TYPE[kind];
      if (kind === 3) {
        z = stream(n); out = new Uint16Array(n);
        for (i = 0, k = 0; i < n; i++) { out[i] = k - z[i]; if (!z[i]) k++; }
        A.componentType = 5123; A.bufferView = add(new Uint8Array(out.buffer), 34963);
        return;
      }
      var w = PARTS[kind]; out = new Float32Array(n * w);
      for (c = 0; c < w; c++) {
        var lo = kind === 1 ? 0 : d[3][c], step = kind === 1 ? 1 / 511 : (d[4][c] - lo) / 65535;
        for (i = 0, q = 0, z = stream(n); i < n; i++) {
          q += (z[i] >> 1) ^ -(z[i] & 1);
          if (kind !== 1) q &= 65535;
          out[i * w + c] = lo + q * step;
        }
      }
      if (kind === 1) for (i = 0; i < out.length; i += 3) {
        var l = Math.sqrt(out[i] * out[i] + out[i + 1] * out[i + 1] + out[i + 2] * out[i + 2]) || 1;
        out[i] /= l; out[i + 1] /= l; out[i + 2] /= l;
      }
      A.componentType = 5126; A.bufferView = add(new Uint8Array(out.buffer), 34962);
    });
    (pack.i || []).forEach(function (b64, i) { j.images[i].bufferView = add(bytes(b64)); });
    j.bufferViews = views; j.buffers = [{ byteLength: size }];
    var text = new TextEncoder().encode(JSON.stringify(j)), tl = (text.length + 3) & ~3, all = new Uint8Array(28 + tl + size), dv = new DataView(all.buffer);
    dv.setUint32(0, 0x46546C67, true); dv.setUint32(4, 2, true); dv.setUint32(8, all.length, true);
    dv.setUint32(12, tl, true); dv.setUint32(16, 0x4E4F534A, true); all.fill(32, 20, 20 + tl); all.set(text, 20);
    dv.setUint32(20 + tl, size, true); dv.setUint32(24 + tl, 0x004E4942, true);
    parts.forEach(function (p) { all.set(p[1], 28 + tl + p[0]); });
    return all.buffer;
  }
  return { toGlb: toGlb };
});
