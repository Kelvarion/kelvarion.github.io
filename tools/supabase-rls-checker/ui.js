(function () {
'use strict';
var K = window.KWRLS, $ = function (i) { return document.getElementById(i); }, box = $('src'), out = null, timer, before = null, picks = {}, applied = null;
var T = 'create table public.notes (\n  id uuid primary key default gen_random_uuid(),\n  user_id uuid references auth.users (id),\n  body text\n);\n\nalter table public.notes enable row level security;\n';
var EX = {
  insert: T + '\ncreate policy "Users read their own notes"\non public.notes for select\nto authenticated\nusing ( auth.uid() = user_id );\n\n-- new row violates row-level security policy for table "notes"',
  zero: T + '\n-- new row violates row-level security policy for table "notes"',
  leak: T.replace(/notes/g, 'invoices').replace('body text', 'amount numeric') + '\ncreate policy "Enable all access"\non public.invoices\nfor all\nusing ( true )\nwith check ( true );'
};
var esc = K.esc, WHO = ['The row’s owner', 'Another signed-in user', 'Signed-out visitor'], DO = [['select', 'Read'], ['insert', 'Add'], ['update', 'Change'], ['delete', 'Delete']];
function pick(name) { Array.prototype.forEach.call(document.querySelectorAll('.ex button'), function (b) { b.setAttribute('aria-pressed', String(b.dataset.ex === name)); }); }
function paint(sql) { return esc(sql).replace(/^(--.*)$/gm, '<span class="c">$1</span>').replace(/\b(create policy|drop policy if exists|alter table|on table|alter column|add column|enable row level security|set default|to authenticated|with check|using|for (?:select|insert|update|delete)|grant)\b/g, '<span class="k">$1</span>'); }
var ON = { which: 'on which user of the row asks', rls: 'on whether row-level security is on', trigger: 'on a trigger', grant: 'on a grant we cannot see', 'grant?': 'on a grant we cannot see', unread: 'on a line we could not read' };
function cell(cmd, i, v, why) {
  if (v === '?') return '<td class="q"><b>Depends</b>' + (ON[why] || 'on your own rule') + '</td>';
  // No cell is green: a "No" for somebody else is one answer about this SQL, not a pass
  if (v === 1) return i === 0 ? '<td><b>Yes</b></td>' : '<td class="' + (cmd === 'select' ? 'q' : 'n') + '"><b>Yes</b>' + (cmd === 'insert' ? 'in any name' : 'every row') + '</td>';
  var get = why === 'grant' ? 'no grant' : cmd === 'insert' ? (i === 2 ? '401 error' : '403 error') : cmd === 'select' ? 'sees nothing' : 'nothing changes';
  return '<td' + (i === 0 ? ' class="' + (cmd === 'insert' || cmd === 'select' ? 'n' : 'q') + '"' : '') + '><b>No</b>' + get + '</td>';
}
function table(t) {
  if (!t.access) return '';
  return '<table class="who"><caption class="sr">Who can do what in ' + esc(t.name) + '</caption><thead><tr><th scope="col">' + esc(t.name.replace(/^public\./, '')) + '</th>' + WHO.map(function (w, i) { return '<th scope="col">' + w + (i === 0 && t.owners && t.owners.length ? ' (' + t.owners.map(esc).join(' or ') + ')' : '') + '</th>'; }).join('') + '</tr></thead><tbody>' + DO.map(function (d) { return '<tr><th scope="row">' + d[1] + '</th>' + t.access[d[0]].map(function (v, i) { return cell(d[0], i, v, t.why[d[0]][i]); }).join('') + '</tr>'; }).join('') + '</tbody></table>' + (t.says.length ? '<ul class="know">' + t.says.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>' : '');
}
function draw() {
  var t = box.value; out = K.analyse(t, picks);
  var has = !!out.patch || out.choices.length > 0, waiting = out.choices.some(function (c) { return !c.pick; });
  var none = !out.kind;
  $('idle').hidden = !none; $('live').hidden = none; $('results').hidden = none; $('nope').hidden = !(none && t.trim().length > 3);
  $('undo').hidden = before === null;
  if (none) { $('read').className = 'read'; return; }
  var n = out.bad, w = out.warn, hand = out.byHand, open = out.open, un = out.unread.length, v;
  document.querySelector('#live .nums').hidden = !(n || w || open || un); $('n1').textContent = n || w || open || un; $('l1').textContent = !n && !w && !open && un ? (un === 1 ? 'line not read' : 'lines not read') : !n && !w && open ? (open === 1 ? 'open answer in the table' : 'open answers in the table') : n ? (n === 1 ? 'issue found' : 'issues found') : w ? (w === 1 ? 'thing to look at' : 'things to look at') : 'issues found';
  if (out.checkFirst) v = waiting ? 'Check row-level security first. A grant on a table where it is off opens every row to every signed-in user. Choose below who writes these rows.' : /grant/.test(out.patch) ? 'Check row-level security first. If it is off, this grant opens every row to every signed-in user.' : 'Check row-level security first. The SQL shown only switches it on. With no policy the table then stays shut.';
  else if (n && out.patch && !hand) v = 'A patch to read before you run it. The words above the SQL say what it lets people do.';
  else if (n && has && !hand) v = waiting ? 'There is a patch, and it depends on who writes these rows: your users, or only your server. Choose below to see it.' : 'No patch for this choice. The words below say what to do instead.';
  else if (n && has) v = 'A patch to read before you run it, for a part of it. ' + (hand === 1 ? 'One issue needs' : hand + ' issues need') + ' a change by hand.' + (waiting ? ' First choose below who writes these rows.' : '');
  else if (n) v = 'No ready patch for this one. The reason is explained below.';
  else if (w) v = out.kind === 'code' ? 'Your code alone does not show the policies. Compare them with the SQL below.' : 'Read the note' + (w === 1 ? '' : 's') + ' below before you go live.' + (has ? ' There is also a patch to read before you run it.' : '');
  else if (out.error) v = 'The SQL here does not explain the error that you pasted. ' + (out.error === 'recursion' ? 'Look at the policies of the tables that these policies ask.' : out.error === 'type' ? 'Look for a column that is compared with the user ID and is not a uuid.' : out.error === 'grant' ? 'The grant is in it. Check that it ran in this project, and that the request came from a signed-in user.' : out.error === 'using' ? 'The row exists already, and it may belong to another user.' : 'Look at the request: a missing session, or another user’s ID in the row, gives the same error.');
  else if (before !== null) v = 'With the patch added, nothing is found among the faults this tool knows. We cannot see whether it ran in your database.';
  else v = 'Nothing found among the faults this tool knows. That is no all-clear. If it still fails, look at the request: a missing session gives the same error.';
  /* No all-clear while the table has an open answer. */
  if (!n && open) v = 'Read the table: one or more cells depend on who is asking.' + (w ? ' Read the note' + (w === 1 ? '' : 's') + ' below too.' : '') + (out.error && !w ? ' ' + v : '');
  if (!n && out.rlsUnseen) v = 'Not judged. This SQL does not show whether row-level security is on, and every policy does nothing while it is off.' + (w > 1 ? ' Read the notes below too.' : '');
  /* No all-clear while a line was not read. */
  if (un) v = 'Not judged. We could not read ' + (un === 1 ? 'one line' : un + ' lines') + ' of this SQL in full, so the answer is not complete. ' + (un === 1 ? 'It is' : 'They are') + ' listed below.' + (n ? ' In the rest we found ' + (n === 1 ? 'one issue' : n + ' issues') + '.' : '') + (n && has ? ' There is a patch to read before you run it.' : '');
  /* After the button: first what the patch opened, then what a grant is still missing for, then the rest */
  if (before !== null && applied) {
    var first = '';
    if (applied.wider.length) first += 'With the patch added, access is wider than before: ' + applied.wider.join('; ') + '. ';
    if (applied.granted.length) first += 'With the patch added, ' + applied.granted.join('; ') + '. Your policies allowed that already; the grant is in the patch, and where your project gave none this is wider than before. ';
    if (applied.needsGrant.length) first += applied.needsGrant.join(' ') + ' ';
    if (first) v = (first + (/^With the patch added, nothing is found/.test(v) ? 'We cannot see whether it ran in your database.' : v)).replace(/<[^>]+>/g, '');
  }
  $('read').className = 'read ' + (n ? 'is-bad' : 'is-warn'); $('verdict').textContent = v; $('copy').hidden = !out.patch;
  $('brief').innerHTML = out.issues.slice(0, 5).map(function (i) { return '<li>' + i.title + '</li>'; }).join('');
  $('jump').hidden = !!out.patch;
  var tabs = out.tables.map(table).join(''); $('who-sec').hidden = !tabs; $('who').innerHTML = tabs;
  $('skip-sec').hidden = !un; $('skip').innerHTML = out.unread.map(function (u) { return '<li><b>Line ' + u.line + '</b> <code>' + esc(u.text) + '</code><br>' + u.why + '</li>'; }).join('');
  $('find-sec').hidden = !out.issues.length;
  $('find').innerHTML = out.issues.map(function (i) { return '<li><span class="t ' + (i.level === 'bad' ? '' : 'warn') + '">' + (i.level === 'bad' ? 'Fix' : 'Check') + '</span><div><h3>' + i.title + '</h3><p>' + i.why + (i.table && out.tables.length > 1 ? ' <span class="note">(' + esc(i.table) + ')</span>' : '') + '</p></div></li>'; }).join('');
  $('patch-sec').hidden = !has && !out.says.length; $('code').hidden = !out.patch; $('patch').innerHTML = paint(out.patch); $('says').innerHTML = out.says.map(function (x) { return '<li>' + x + '</li>'; }).join(''); $('apply').hidden = !out.tables.some(function (x) { return x.access; });
  $('pick').hidden = !out.choices.length;
  $('picks').innerHTML = out.choices.map(function (c) {
    function b(way, label) { return '<button type="button" class="pln" data-pick="' + way + '" data-table="' + esc(c.table) + '" aria-pressed="' + (c.pick === way) + '">' + label + '</button>'; }
    return '<li>' + c.name + ': if users write their own rows, ' + c.opens + '. ' + c.rule + ' If only your server writes, you get no policy that lets users write.<br>' + b('users', 'Users write their own rows') + ' ' + b('server', 'Only my server writes') + '</li>';
  }).join('');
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
  if (b.dataset.pick) { picks[b.dataset.table] = b.dataset.pick; draw(); }
  else if (b.dataset.ex) { before = null; picks = {}; applied = null; pick(b.dataset.ex); box.value = EX[b.dataset.ex]; draw(); if (matchMedia('(max-width:860px)').matches) toRead(); }
  else if (b.dataset.copy) copy(b, out.patch);
  else if (b.id === 'apply') { before = box.value; applied = { wider: out.wider, granted: out.granted, needsGrant: out.needsGrant }; picks = {}; box.value = box.value.replace(/^(?!\s*(?:create|alter|drop|grant|using|with)\b).*(?:violates row-level security|permission denied for (?:table|relation|view)|infinite recursion detected in policy).*$/gim, '').replace(/\s+$/, '') + '\n\n-- the patch\n' + out.patch + '\n'; draw(); toRead(); }
  else if (b.id === 'undo') { box.value = before; before = null; picks = {}; applied = null; draw(); }
  else if (b.id === 'clear') { before = null; picks = {}; applied = null; pick(''); box.value = ''; draw(); box.focus(); }
});
box.addEventListener('input', function () { before = null; picks = {}; applied = null; pick(''); clearTimeout(timer); timer = setTimeout(draw, 200); });
draw();
})();
