(function () {
'use strict';
var K = window.KWRLS, $ = function (i) { return document.getElementById(i); }, box = $('src'), out = null, timer, before = null;
var T = 'create table public.notes (\n  id uuid primary key default gen_random_uuid(),\n  user_id uuid references auth.users (id),\n  body text\n);\n\nalter table public.notes enable row level security;\n';
var EX = {
  insert: T + '\ncreate policy "Users read their own notes"\non public.notes for select\nto authenticated\nusing ( auth.uid() = user_id );\n\n-- new row violates row-level security policy for table "notes"',
  zero: T,
  leak: T.replace(/notes/g, 'invoices').replace('body text', 'amount numeric') + '\ncreate policy "Enable all access"\non public.invoices\nfor all\nusing ( true )\nwith check ( true );'
};
var esc = K.esc, WHO = ['The row’s owner', 'Another signed-in user', 'Signed-out visitor'], DO = [['select', 'Read'], ['insert', 'Add'], ['update', 'Change'], ['delete', 'Delete']];
function pick(name) { Array.prototype.forEach.call(document.querySelectorAll('.ex button'), function (b) { b.setAttribute('aria-pressed', String(b.dataset.ex === name)); }); }
function paint(sql) { return esc(sql).replace(/^(--.*)$/gm, '<span class="c">$1</span>').replace(/\b(create policy|drop policy if exists|alter table|alter column|add column|enable row level security|set default|to authenticated|with check|using|for (?:select|insert|update|delete)|grant)\b/g, '<span class="k">$1</span>'); }
function cell(cmd, i, v) {
  if (v === '?') return '<td class="q"><b>Depends</b>on your own rule</td>';
  if (v === 1) return i === 0 ? '<td class="y"><b>Yes</b></td>' : '<td class="' + (cmd === 'select' ? 'q' : 'n') + '"><b>Yes</b>' + (cmd === 'insert' ? 'in any name' : 'every row') + '</td>';
  var why = cmd === 'insert' ? (i === 2 ? '401 error' : '403 error') : cmd === 'select' ? 'sees nothing' : 'nothing changes';
  return '<td class="' + (i === 0 ? (cmd === 'insert' || cmd === 'select' ? 'n' : 'q') : 'y') + '"><b>No</b>' + why + '</td>';
}
function table(t) {
  if (!t.access) return '';
  return '<table class="who"><caption class="sr">Who can do what in ' + esc(t.name) + '</caption><thead><tr><th scope="col">' + esc(t.name.replace(/^public\./, '')) + '</th>' + WHO.map(function (w) { return '<th scope="col">' + w + '</th>'; }).join('') + '</tr></thead><tbody>' + DO.map(function (d) { return '<tr><th scope="row">' + d[1] + '</th>' + t.access[d[0]].map(function (v, i) { return cell(d[0], i, v); }).join('') + '</tr>'; }).join('') + '</tbody></table>';
}
function draw() {
  var t = box.value; out = K.analyse(t);
  var none = !out.kind;
  $('idle').hidden = !none; $('live').hidden = none; $('results').hidden = none; $('nope').hidden = !(none && t.trim().length > 3);
  $('undo').hidden = before === null;
  if (none) { $('read').className = 'read'; return; }
  var n = out.bad, w = out.warn, hand = out.byHand, open = out.open, v;
  $('n1').textContent = n || w || open; $('l1').textContent = !n && !w && open ? (open === 1 ? 'open answer in the table' : 'open answers in the table') : n ? (n === 1 ? 'issue found' : 'issues found') : w ? (w === 1 ? 'thing to look at' : 'things to look at') : 'issues found';
  if (out.checkFirst) v = 'Check row-level security first. If it is off, this grant opens every row to every signed-in user.';
  else if (n && out.patch && !hand) v = 'Patch ready. Copy the SQL below and run it in the Supabase SQL editor.';
  else if (n && out.patch) v = 'Patch ready for a part of it. ' + (hand === 1 ? 'One issue needs' : hand + ' issues need') + ' a change by hand.';
  else if (n) v = 'No ready patch for this one. The reason is explained below.';
  else if (w) v = out.kind === 'code' ? 'Your code alone does not show the policies. Compare them with the SQL below.' : 'Nothing is broken. Read the note' + (w === 1 ? '' : 's') + ' below before you go live.';
  else if (out.error) v = 'The SQL here does not explain the error that you pasted. ' + (out.error === 'recursion' ? 'Look at the policies of the tables that these policies ask.' : out.error === 'type' ? 'Look for a column that is compared with the user ID and is not a uuid.' : out.error === 'grant' ? 'The grant is in it. Check that it ran in this project, and that the request came from a signed-in user.' : out.error === 'using' ? 'The row exists already, and it may belong to another user.' : 'Look at the request: a missing session, or another user’s ID in the row, gives the same error.');
  else if (before !== null) v = 'Fixed. Owners reach their own rows, and nobody else does.';
  else v = 'We found no fault in this SQL. If it still fails, look at the request: a missing session gives the same error.';
  if (!n && !w && !out.error && before !== null && out.tables.some(function (x) { return x.access && (x.access.insert[1] !== 0 || x.access.select[1] !== 0); })) v = 'Fixed. No fault is left in this SQL.';
  /* No all-clear while the table has an open answer. */
  if (!n && open) v = 'Read the table: one or more cells depend on who is asking.' + (w ? ' Read the note' + (w === 1 ? '' : 's') + ' below too.' : '') + (out.error ? ' ' + v : '');
  $('read').className = 'read ' + (n ? 'is-bad' : w || open || out.error ? 'is-warn' : 'is-ok'); $('verdict').textContent = v; $('copy').hidden = !out.patch;
  $('brief').innerHTML = out.issues.slice(0, 5).map(function (i) { return '<li>' + i.title + '</li>'; }).join('');
  $('jump').hidden = !!out.patch;
  var tabs = out.tables.map(table).join(''); $('who-sec').hidden = !tabs; $('who').innerHTML = tabs;
  $('find-sec').hidden = !out.issues.length;
  $('find').innerHTML = out.issues.map(function (i) { return '<li><span class="t ' + (i.level === 'bad' ? '' : 'warn') + '">' + (i.level === 'bad' ? 'Fix' : 'Check') + '</span><div><h3>' + i.title + '</h3><p>' + i.why + (i.table && out.tables.length > 1 ? ' <span class="note">(' + esc(i.table) + ')</span>' : '') + '</p></div></li>'; }).join('');
  $('patch-sec').hidden = !out.patch; $('patch').innerHTML = paint(out.patch); $('apply').hidden = !out.tables.some(function (x) { return x.access; });
  var notes = out.assumed.concat(out.notes); $('notes').hidden = !notes.length; $('notes').innerHTML = notes.map(function (x) { return '<li>' + x + '</li>'; }).join('');
}
function toRead() { $('read').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth', block: 'center' }); }
function copy(btn, text) {
  var old = btn.dataset.label || (btn.dataset.label = btn.textContent);
  function ok(t) { btn.textContent = t; btn.classList.add('done'); $('say').textContent = t; clearTimeout(btn._t); btn._t = setTimeout(function () { btn.textContent = old; btn.classList.remove('done'); }, 2200); }
  function manual() { var a = document.createElement('textarea'); a.value = text; a.setAttribute('readonly', ''); a.style.cssText = 'position:fixed;left:-9999px'; document.body.appendChild(a); a.select(); var y = false; try { y = document.execCommand('copy'); } catch (e) {} a.remove(); ok(y ? 'Copied' : 'Your browser blocked the copy'); }
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { ok('Copied'); }, manual); else manual();
}
document.addEventListener('click', function (e) {
  var b = e.target.closest && e.target.closest('button'); if (!b) return;
  if (b.dataset.ex) { before = null; pick(b.dataset.ex); box.value = EX[b.dataset.ex]; draw(); if (matchMedia('(max-width:860px)').matches) toRead(); }
  else if (b.dataset.copy) copy(b, out.patch);
  else if (b.id === 'apply') { before = box.value; box.value = box.value.replace(/^(?!\s*(?:create|alter|drop|grant|using|with)\b).*(?:violates row-level security|permission denied for (?:table|relation|view)|infinite recursion detected in policy).*$/gim, '').replace(/\s+$/, '') + '\n\n-- the patch\n' + out.patch + '\n'; draw(); toRead(); }
  else if (b.id === 'undo') { box.value = before; before = null; draw(); }
  else if (b.id === 'clear') { before = null; pick(''); box.value = ''; draw(); box.focus(); }
});
box.addEventListener('input', function () { before = null; pick(''); clearTimeout(timer); timer = setTimeout(draw, 200); });
draw();
})();
