(function () {
'use strict';
var K = window.KWPlay, $ = function (i) { return document.getElementById(i); }, box = $('src'), out = null, done = {}, timer, NOPE = $('nope').textContent;
var EX = {
  expo: '{\n  "name": "my-expo-app",\n  "version": "1.2.0",\n  "dependencies": {\n    "expo": "~54.0.0",\n    "react": "19.1.0",\n    "react-native": "0.81.4",\n    "expo-router": "~6.0.0",\n    "react-native-google-mobile-ads": "^15.8.0",\n    "@sentry/react-native": "~7.2.0"\n  }\n}',
  flutter: 'name: my_flutter_app\nversion: 2.0.1+14\n\nenvironment:\n  sdk: ^3.5.0\n\ndependencies:\n  flutter:\n    sdk: flutter\n  firebase_core: ^3.6.0\n  firebase_analytics: ^11.3.3\n  firebase_crashlytics: ^4.1.3\n  firebase_messaging: ^15.1.3\n  purchases_flutter: ^8.2.2\n\ndev_dependencies:\n  flutter_lints: ^5.0.0',
  offline: '<manifest xmlns:android="http://schemas.android.com/apk/res/android"\n    package="com.example.notes">\n\n  <uses-permission android:name="android.permission.VIBRATE" />\n\n  <application android:label="Offline Notes">\n    <activity android:name=".MainActivity" android:exported="true" />\n  </application>\n</manifest>\n\ndependencies {\n  implementation("androidx.room:room-runtime:2.6.1")\n  implementation("androidx.compose.material3:material3:1.3.0")\n}'
};
function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
function pick(name) { Array.prototype.forEach.call(document.querySelectorAll('.ex button'), function (b) { b.setAttribute('aria-pressed', String(b.dataset.ex === name)); }); }
function status() {
  var n = out.rows.length, d = out.rows.filter(function (r) { return done[r.id]; }).length, left = n - d, cls = 'read ', v;
  $('n1').textContent = out.sdks.length; $('n2').textContent = left;
  $('l1').textContent = out.sdks.length === 1 ? 'SDK flagged' : 'SDKs flagged';
  $('l2').textContent = d ? 'of ' + n + ' rows still to check' : n === 1 ? 'Data Safety row to check' : 'Data Safety rows to check';
  // No state of this box is a pass: the tool reads a paste, not an app
  document.querySelector('#live .nums').hidden = !n && !out.sdks.length;
  if (!n) { cls += 'is-warn'; v = 'Nothing found among the things this tool knows' + (out.sdks.length || out.perms.length ? ' that calls for a row. ' : ', so it shows no row. ') + 'It knows ' + K.knows.sdks + ' SDKs and ' + K.knows.perms + ' permissions, and it does not look at anything else in the file. You still have to send in the form, and you still need a privacy policy.'; }
  else if (!left) { cls += 'is-warn'; v = 'You ticked all ' + n + ' rows that this tool found. That does not say that your form is complete: see what is not checked below. Make the privacy policy say the same as the form.'; }
  else { cls += d ? 'is-warn' : 'is-bad'; v = d ? d + ' of ' + n + ' done. Go on with ' + out.rows.filter(function (r) { return !done[r.id]; })[0].name + '.' : 'Read each row and decide if it is true for your app. One that is true and missing in your form is a reason for a rejection.'; }
  $('read').className = cls; $('verdict').textContent = v;
  $('brief').innerHTML = out.rows.map(function (r) { return '<li>' + (done[r.id] ? 'ticked: ' : '') + esc(r.name) + '</li>'; }).join('');
}
function draw() {
  var t = box.value; out = K.scan(t);
  $('idle').hidden = !out.empty; $('live').hidden = $('copy-top').hidden = out.empty; $('results').hidden = out.empty;
  $('nope').hidden = !(out.empty && t.trim().length > 3); $('nope').textContent = out.broken || NOPE;
  if (out.empty) { $('read').className = 'read'; return; }
  $('from').textContent = 'Read as: ' + out.kinds.join(' and ');
  $('blindlist').innerHTML = K.notChecked(out).map(function (x) { return '<li>' + x + '</li>'; }).join('');
  var rows = out.rows;
  $('rows-sec').hidden = !rows.length;
  $('rows').innerHTML = rows.map(function (r) { return '<li><label><input type="checkbox" data-row="' + r.id + '"' + (done[r.id] ? ' checked' : '') + '><span><span class="g">' + esc(r.group) + '</span><strong>' + esc(r.name) + '</strong>' + (r.shared ? '<span class="tg sh">Collected and shared</span>' : '') + (r.sure ? '' : '<span class="tg">Depends on your use</span>') + '</span><span class="w">' + r.why.map(function (w) { return '<span><b>' + esc(w.by) + ':</b> ' + esc(w.what) + '</span>'; }).join('') + '</span></label></li>'; }).join('');
  var cards = out.sdks.map(function (s) { var d = s.def; return '<div><h3>' + esc(d.name) + '</h3><p class="f">' + s.hits.slice(0, 3).map(esc).join(', ') + '</p>' + (d.brings ? '<p>Brings along ' + esc(d.brings) + '.</p>' : '') + (d.shared ? '<p>' + esc(d.shared) + '</p>' : '') + (d.own ? '<p>' + esc(d.own) + '</p>' : '') + (d.also ? '<p>' + esc(d.also) + '</p>' : '') + '<p><b>In your privacy policy:</b> ' + esc(d.policy) + '</p><p><a href="' + d.src + '" target="_blank" rel="noopener">' + (d.own ? 'Google’s rules for the form' : d.srcNote ? 'What it sends, in ' + esc(d.srcNote) : 'What its maker says') + '</a></p></div>'; });
  cards = cards.concat(out.perms.map(function (p) { return '<div><h3>' + esc(p.name.replace(/^.*\./, '')) + '</h3><p class="f">Permission, ' + esc(p.from) + '</p>' + (p.types.length ? '<p><b>Possible rows:</b> ' + p.types.map(esc).join(', ') + '.</p>' : '') + '<p>' + esc(p.text) + '</p>' + (p.fix ? '<pre><code>' + esc(p.fix) + '</code></pre><p>These lines take it out. In Expo: <code>"blockedPermissions"</code> in <code>app.json</code>.</p>' : '') + '</div>'; }));
  $('trig-sec').hidden = !cards.length; $('trig').innerHTML = cards.join('');
  $('decl').innerHTML = K.declarations(out).map(function (d) { return '<li>' + d + '</li>'; }).join('');
  var w = out.warnings.slice();
  if (out.other.length) w.push('Not on our list, so we say nothing about ' + (out.other.length === 1 ? 'it' : 'them') + ': ' + out.other.slice(0, 40).map(function (n) { return '<code>' + esc(n) + '</code>'; }).join(', ') + (out.other.length > 40 ? ' and ' + (out.other.length - 40) + ' more' : '') + '. Look ' + (out.other.length === 1 ? 'it' : 'them') + ' up in the <a href="https://play.google.com/sdks" target="_blank" rel="noopener">Google Play SDK Index</a>.');
  if (out.otherPerms.length) w.push('<strong>Not checked by this tool:</strong> ' + out.otherPerms.map(function (n) { return '<code>' + esc(n) + '</code>'; }).join(', ') + '. Look ' + (out.otherPerms.length === 1 ? 'it' : 'them') + ' up in <a href="https://support.google.com/googleplay/android-developer/answer/9888170" target="_blank" rel="noopener">Google’s permissions policy</a>.');
  $('warn').hidden = !w.length; $('warn').innerHTML = w.map(function (x) { return '<li>' + x + '</li>'; }).join('');
  status();
}
function show(text) { box.value = text; done = {}; draw(); if (window.matchMedia('(max-width:860px)').matches) $('read').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth', block: 'start' }); }
function copy(btn, text) {
  var old = btn.dataset.label || (btn.dataset.label = btn.textContent);
  function ok(t) { btn.textContent = t; btn.classList.add('done'); $('say').textContent = t; clearTimeout(btn._t); btn._t = setTimeout(function () { btn.textContent = old; btn.classList.remove('done'); }, 2200); }
  function manual() { var a = document.createElement('textarea'); a.value = text; a.setAttribute('readonly', ''); a.style.cssText = 'position:fixed;left:-9999px'; document.body.appendChild(a); a.select(); var y = false; try { y = document.execCommand('copy'); } catch (e) {} a.remove(); ok(y ? 'Copied' : 'Your browser blocked the copy'); }
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { ok('Copied'); }, manual); else manual();
}
document.addEventListener('click', function (e) {
  var b = e.target.closest && e.target.closest('button'); if (!b) return;
  if (b.dataset.ex) { pick(b.dataset.ex); show(EX[b.dataset.ex]); }
  else if (b.id === 'copy' || b.id === 'copy-top') copy(b, K.markdown(out, done));
  else if (b.id === 'clear') { pick(''); box.value = ''; done = {}; draw(); box.focus(); }
});
$('rows').addEventListener('change', function (e) { var r = e.target.dataset.row; if (!r) return; done[r] = e.target.checked; status(); });
$('knowslist').textContent = 'SDKs: ' + K.knows.sdkNames.join(', ') + '. Permissions: ' + K.knows.permNames.join(', ') + '.';
box.addEventListener('input', function () { pick(''); clearTimeout(timer); timer = setTimeout(function () { done = {}; draw(); }, 200); });
draw();
})();
