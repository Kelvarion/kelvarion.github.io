/* Supabase RLS checker: reads pasted SQL, client code or an error text. No network, no storage. */
(function (root) {
'use strict';
var CMDS = ['select', 'insert', 'update', 'delete'];
var OWNER_NAMES = ['user_id', 'owner_id', 'userid', 'ownerid', 'owner', 'author_id', 'created_by', 'profile_id', 'account_id', 'member_id'];

/* ---------- reading SQL ---------- */
function quoteEnd(s, i) { // index after a '...' string or "..." name that closes on the same line, or -1 (an apostrophe in prose)
  var c = s[i];
  for (var j = i + 1; j < s.length && s[j] !== '\n'; j++) if (s[j] === c) { if (s[j + 1] === c) j++; else return j + 1; }
  return -1;
}
function clean(s) { // drop comments, keep strings
  var o = '', i = 0, e;
  while (i < s.length) {
    if ((s[i] === "'" || s[i] === '"') && (e = quoteEnd(s, i)) > 0) { o += s.slice(i, e); i = e; }
    else if (s.substr(i, 2) === '--') { while (i < s.length && s[i] !== '\n') i++; }
    else if (s.substr(i, 2) === '/*') { e = s.indexOf('*/', i + 2); i = e < 0 ? s.length : e + 2; o += ' '; }
    else o += s[i++];
  }
  return o;
}
function statements(s) {
  var out = [], cur = '', i = 0, e, m;
  while (i < s.length) {
    if ((s[i] === "'" || s[i] === '"') && (e = quoteEnd(s, i)) > 0) { cur += s.slice(i, e); i = e; continue; }
    if (s[i] === '$' && (m = /^\$[A-Za-z_]*\$/.exec(s.slice(i, i + 40)))) { e = s.indexOf(m[0], i + m[0].length); e = e < 0 ? s.length : e + m[0].length; cur += ' $body$ '; i = e; continue; }
    if (s[i] === ';') { out.push(cur); cur = ''; i++; continue; }
    cur += s[i++];
  }
  out.push(cur); return out;
}
function balanced(s, i) { // s[i] is "(": returns the index of its partner
  var d = 0, e;
  for (; i < s.length; i++) {
    if ((s[i] === "'" || s[i] === '"') && (e = quoteEnd(s, i)) > 0) { i = e - 1; continue; }
    if (s[i] === '(') d++; else if (s[i] === ')' && --d === 0) return i;
  }
  return -1;
}
function splitTop(s, re) { // split outside brackets and strings; re is anchored
  var out = [], cur = '', d = 0, i = 0, e, m;
  while (i < s.length) {
    if ((s[i] === "'" || s[i] === '"') && (e = quoteEnd(s, i)) > 0) { cur += s.slice(i, e); i = e; continue; }
    if (s[i] === '(') d++; else if (s[i] === ')') d--;
    if (d === 0 && (m = re.exec(s.slice(i, i + 12)))) { out.push(cur); cur = ''; i += m[0].length; continue; }
    cur += s[i++];
  }
  out.push(cur); return out;
}
var ID = '(?:"[^"]+"|[A-Za-z_][\\w$]*)', NAME = ID + '(?:\\s*\\.\\s*' + ID + ')?';
function part(x) { x = x.trim(); return x[0] === '"' ? x.slice(1, -1) : x.toLowerCase(); }
var RESERVED = /^(all|analyse|analyze|and|any|array|as|asc|both|case|cast|check|collate|column|constraint|create|current_date|current_user|default|desc|distinct|do|else|end|except|false|fetch|for|foreign|from|grant|group|having|in|initially|intersect|into|leading|limit|not|null|offset|on|only|or|order|placing|primary|references|returning|select|session_user|some|table|then|to|trailing|true|union|unique|user|using|variadic|when|where|window|with)$/;
function show(x) { return /^[a-z_][a-z0-9_$]*$/.test(x) && !RESERVED.test(x) ? x : '"' + x + '"'; }
function tableKey(raw) {
  if (!new RegExp('^' + NAME + '$').test(raw)) raw = '"' + raw.replace(/"/g, '') + '"';
  var p = raw.match(new RegExp(ID, 'g')).map(part), sch = p.length > 1 ? p[0] : 'public', n = p[p.length - 1];
  return { key: sch + '.' + n, name: n, sql: show(sch) + '.' + show(n) };
}

/* ---------- what a rule lets through: [owner, another signed-in user, signed-out visitor] ---------- */
function and3(a, b) { return a === 0 || b === 0 ? 0 : a === 1 && b === 1 ? 1 : '?'; }
function or3(a, b) { return a === 1 || b === 1 ? 1 : a === 0 && b === 0 ? 0 : '?'; }
function zip(f, a, b) { return a.map(function (x, i) { return f(x, b[i]); }); }
function unwrap(e) { e = e.trim(); while (e[0] === '(' && balanced(e, 0) === e.length - 1) e = e.slice(1, -1).trim(); return e; }
function squash(e) {
  return e.replace(/\(\s*select\s+(auth\s*\.\s*(?:uid|role|jwt)\s*\(\s*\))(?:\s+as\s+\w+)?\s*\)/gi, '$1').replace(/auth\s*\.\s*(uid|role|jwt)\s*\(\s*\)/gi, function (m, f) { return 'auth.' + f.toLowerCase() + '()'; }).replace(/\s+/g, ' ').trim();
}
function rule(expr, t, found) { // found collects what the rule uses
  if (expr == null) return [0, 0, 0];
  var e = unwrap(squash(expr)), parts, m, L = e.toLowerCase();
  if ((parts = splitTop(e, /^\s+or\s+/i)).length > 1) return parts.map(function (p) { return rule(p, t, found); }).reduce(function (a, b) { return zip(or3, a, b); });
  if ((parts = splitTop(e, /^\s+and\s+/i)).length > 1) return parts.map(function (p) { return rule(p, t, found); }).reduce(function (a, b) { return zip(and3, a, b); });
  if (L === 'true' || L === '1 = 1' || L === '1=1') { found.always = true; return [1, 1, 1]; }
  if (L === 'false') return [0, 0, 0];
  if (L === 'auth.uid() is not null' || /^\(?auth\.role\(\)\)? = 'authenticated'(::text)?$/.test(L) || /^'authenticated'(::text)? = \(?auth\.role\(\)\)?$/.test(L)) { found.anySignedIn = true; return [1, 1, 0]; }
  if (L === 'auth.uid() is null' || /^\(?auth\.role\(\)\)? = 'anon'(::text)?$/.test(L) || /^'anon'(::text)? = \(?auth\.role\(\)\)?$/.test(L)) { found.noUser = true; return [0, 0, 1]; }
  if (/user_metadata/.test(L)) { found.metadata = true; return ['?', '?', 0]; }
  if (new RegExp('\\bfrom\\s+(?:only\\s+)?(?:public\\s*\\.\\s*)?"?' + t.name.replace(/[^\w]/g, '\\$&') + '"?(?![\\w.])', 'i').test(e)) found.recursion = true;
  var cast = '(?:\\s*::\\s*(\\w+))?', col = '(' + ID + '(?:\\s*\\.\\s*' + ID + '){0,2})';
  if ((m = new RegExp('^\\(?auth\\.uid\\(\\)' + cast + '\\)?' + cast + '\\s*=\\s*' + col + cast + '$', 'i').exec(e))) m = { col: m[3], uidCast: m[1] || m[2], colCast: m[4] };
  else if ((m = new RegExp('^' + col + cast + '\\s*=\\s*\\(?auth\\.uid\\(\\)' + cast + '\\)?' + cast + '$', 'i').exec(e))) m = { col: m[1], uidCast: m[3] || m[4], colCast: m[2] };
  if (m) {
    var c = part(m.col.match(new RegExp(ID, 'g')).pop()), info = t.cols[c];
    found.owner = c;
    if (t.created && !info) { found.noColumn = c; return [0, 0, 0]; }
    if (info && !m.uidCast && !m.colCast && !/^uuid/.test(info.type)) { found.typeClash = c; return [0, 0, 0]; }
    if (c === 'id' && !(info && info.user) && ownerFromColumns(t)) { found.rowId = true; return [0, 0, 0]; }
    return [1, 0, 0];
  }
  return ['?', '?', /auth\.uid\(\)/.test(L) && !/ or | is null|coalesce|not /.test(L) ? 0 : '?'];
}

/* ---------- parsing ---------- */
function refOf(text) { var m = new RegExp('\\breferences\\s+(' + NAME + ')', 'i').exec(text); return m ? tableKey(m[1].trim()).key : null; }
function foreign(t, k) { // the column points to a table that is not the list of users, such as accounts
  var c = t.cols[k], o; if (!c || !c.ref || c.user || /\.(app_)?(users?|profiles?|user_profiles?)$/i.test(c.ref)) return false;
  o = t.all && t.all[c.ref]; return !(o && o.cols.id && o.cols.id.user);
}
function ownerFromColumns(t) {
  var i, k;
  for (i = 0; i < OWNER_NAMES.length; i++) for (k in t.cols) if (k.toLowerCase() === OWNER_NAMES[i] && !foreign(t, k)) return k;
  for (k in t.cols) if (t.cols[k].user && k !== 'id') return k;
  return t.cols.id && t.cols.id.user ? 'id' : null;
}
function readColumn(t, def) {
  var m = new RegExp('^\\s*(' + ID + ')\\s+([\\s\\S]+)$').exec(def); if (!m) return;
  var r = m[2];
  t.cols[part(m[1])] = { type: r.trim().toLowerCase().replace(/\s+/g, ' '), user: /references\s+"?auth"?\s*\.\s*"?users/i.test(r), ref: refOf(r), dflt: /default\s+\(?\s*(?:\(\s*select\s+)?auth\s*\.\s*uid\s*\(/i.test(r), needed: /not\s+null/i.test(r) };
}
function parse(text) {
  var tables = {}, order = [], sqlSeen = false, grants = [];
  function table(raw) { var k = tableKey(raw); if (!tables[k.key]) { tables[k.key] = { key: k.key, name: k.name, sql: k.sql, cols: {}, created: false, rls: null, policies: [], all: tables }; order.push(k.key); } return tables[k.key]; }
  function key(t, d) { var m = new RegExp('foreign\\s+key\\s*\\(\\s*(' + ID + ')\\s*\\)', 'i').exec(d), c = m && t.cols[part(m[1])]; if (c) { c.ref = refOf(d); if (c.ref === 'auth.users') c.user = true; } }
  statements(clean(text)).forEach(function (st) {
    var g = new RegExp('\\bgrant\\s+([a-z, \\s]+?)\\s+on\\s+(?:table\\s+)?(all\\s+tables\\s+in\\s+schema\\s+' + ID + '|' + NAME + ')\\s+to\\s+([\\s\\S]+)$', 'i').exec(st); if (g) grants.push({ verbs: g[1].toLowerCase(), on: g[2], to: g[3].toLowerCase() });
    var h = /\b(create\s+policy|alter\s+policy|drop\s+policy|create\s+(?:unlogged\s+)?table|alter\s+table)\b/i.exec(st); if (!h) return;
    var s = st.slice(h.index).trim(), m, t, i, j;
    if ((m = new RegExp('^create\\s+(?:unlogged\\s+)?table\\s+(?:if\\s+not\\s+exists\\s+)?(' + NAME + ')\\s*\\(', 'i').exec(s))) {
      i = m[0].length - 1; j = balanced(s, i); if (j < 0) return;
      sqlSeen = true; t = table(m[1]); t.created = true;
      splitTop(s.slice(i + 1, j), /^,/).forEach(function (d) {
        if (/^\s*(constraint|primary\s+key|foreign\s+key|unique|check|exclude|like)\b/i.test(d)) key(t, d); else readColumn(t, d);
      });
    } else if ((m = new RegExp('^alter\\s+table\\s+(?:if\\s+exists\\s+)?(?:only\\s+)?(' + NAME + ')\\s+([\\s\\S]+)$', 'i').exec(s))) {
      sqlSeen = true; t = table(m[1]);
      splitTop(m[2], /^,/).forEach(function (a) {
        var x;
        if (/^\s*enable\s+row\s+level\s+security/i.test(a)) t.rls = true;
        else if (/^\s*disable\s+row\s+level\s+security/i.test(a)) t.rls = false;
        else if (/^\s*add\s+(constraint\s+\S+\s+)?foreign\s+key/i.test(a)) key(t, a);
        else if ((x = /^\s*add\s+(?:column\s+)?(?:if\s+not\s+exists\s+)?(?!constraint|primary|foreign|unique|check)([\s\S]+)$/i.exec(a))) readColumn(t, x[1]);
        else if ((x = new RegExp('^\\s*alter\\s+(?:column\\s+)?(' + ID + ')\\s+(?:set\\s+data\\s+)?(set\\s+default|type)\\s+([\\s\\S]+)$', 'i').exec(a)) && t.cols[part(x[1])]) {
          if (/default/i.test(x[2])) t.cols[part(x[1])].dflt = /auth\s*\.\s*uid/i.test(x[3]); else t.cols[part(x[1])].type = x[3].trim().toLowerCase();
        }
      });
    } else if ((m = new RegExp('^(create|alter|drop)\\s+policy\\s+(?:if\\s+exists\\s+)?(' + ID + ')\\s+on\\s+(?:table\\s+)?(' + NAME + ')([\\s\\S]*)$', 'i').exec(s))) {
      sqlSeen = true; t = table(m[3]);
      var verb = m[1].toLowerCase(), name = part(m[2]), rest = m[4];
      if (verb === 'drop') { t.policies = t.policies.filter(function (p) { return p.name !== name; }); return; }
      var p = verb === 'alter' ? t.policies.filter(function (q) { return q.name === name; })[0] : null;
      if (!p) { p = { name: name, kind: 'permissive', cmd: 'all', roles: ['public'], using: null, check: null }; t.policies.push(p); }
      var flat = '', k = 0, bits = [];
      while (k < rest.length) { if (rest[k] === '(') { j = balanced(rest, k); if (j < 0) j = rest.length; bits.push(rest.slice(k + 1, j)); flat += ' \u0001 '; k = j + 1; } else flat += rest[k++]; }
      var n = 0, words = flat.replace(/\u0001/g, function () { return '\u0001' + (n++) + '\u0002'; }), x;
      if ((x = /\bas\s+(permissive|restrictive)/i.exec(words))) p.kind = x[1].toLowerCase();
      if ((x = /\bfor\s+(all|select|insert|update|delete)\b/i.exec(words))) p.cmd = x[1].toLowerCase();
      if ((x = /\bto\s+([^\u0001]+?)(?=\s+(?:using|with)\b|\s*$)/i.exec(words))) p.roles = x[1].split(',').map(function (r) { return part(r); });
      if ((x = /\busing\s*\u0001(\d+)/i.exec(words))) p.using = bits[+x[1]];
      if ((x = /\bwith\s+check\s*\u0001(\d+)/i.exec(words))) p.check = bits[+x[1]];
    }
  });
  grants.forEach(function (g) {
    var every = /^all\s+tables\s+in\s+schema\s+(.+)$/i.exec(g.on);
    order.forEach(function (k) { if (every ? k.indexOf(part(every[1]) + '.') === 0 : tableKey(g.on.trim()).key === k) (tables[k].grants = tables[k].grants || []).push(g); });
  });
  return { tables: tables, order: order, sqlSeen: sqlSeen };
}

/* ---------- one table: who can do what ---------- */
function access(t) {
  var none = [0, 0, 0], res = {}, vis;
  t.policies.forEach(function (p) {
    p.found = {}; p.broken = null;
    if (p.cmd === 'insert' && p.using != null) p.broken = 'insertUsing';
    if ((p.cmd === 'select' || p.cmd === 'delete') && p.check != null) p.broken = 'checkNotAllowed';
    p.u = rule(p.using, t, p.found);
    p.cFound = {}; p.c = p.check != null ? rule(p.check, t, p.cFound) : p.cmd === 'insert' ? none : p.u;
    if (p.cmd === 'insert') p.found = p.cFound;
    ['noColumn', 'typeClash', 'recursion', 'metadata', 'rowId', 'owner'].forEach(function (k) { if (p.cFound[k] && !p.found[k]) p.found[k] = p.cFound[k]; });
    if (p.found.noColumn || p.found.typeClash) p.broken = p.broken || 'wontRun';
    var pub = p.roles.indexOf('public') >= 0;
    p.who = [pub || p.roles.indexOf('authenticated') >= 0, pub || p.roles.indexOf('authenticated') >= 0, pub || p.roles.indexOf('anon') >= 0].map(Number);
  });
  if (t.rls === false) { CMDS.forEach(function (c) { res[c] = [1, 1, 1]; }); return res; }
  function gate(cmd, side) {
    var yes = none, no = [1, 1, 1];
    t.policies.forEach(function (p) {
      if (p.broken || (p.cmd !== 'all' && p.cmd !== cmd)) return;
      var v = p[side];
      if (p.kind === 'restrictive') { if (cmd === 'insert' ? p.check == null && (p.cmd === 'insert' || p.using == null) : p.using == null && (side === 'u' || p.check == null)) return; no = no.map(function (x, i) { return p.who[i] ? and3(x, v[i]) : x; }); }
      else yes = zip(or3, yes, v.map(function (x, i) { return p.who[i] ? x : 0; }));
    });
    return zip(and3, yes, no);
  }
  res.select = vis = gate('select', 'u'); res.insert = gate('insert', 'c');
  res.update = zip(and3, zip(and3, gate('update', 'u'), gate('update', 'c')), vis);
  res['delete'] = zip(and3, gate('delete', 'u'), vis);
  return res;
}

/* ---------- client code and error text ---------- */
function readCode(text) {
  var out = [], re = /(\.\s*storage\s*)?\.\s*from\s*\(\s*(['"`])([^'"`]+)\2\s*\)/g, m, tail, op, b;
  while ((m = re.exec(text))) {
    tail = text.slice(m.index + m[0].length); var stop = /;|\n\s*\n|\.\s*from\s*\(/.exec(tail); if (stop) tail = tail.slice(0, stop.index);
    if (m[1]) { if (/^\s*\.\s*(upload|createSignedUploadUrl)/.test(tail)) out.push({ storage: true, bucket: m[3], op: 'insert' }); continue; }
    if (!(op = /^\s*\.\s*(insert|upsert|update|delete|select)\s*\(/.exec(tail))) continue;
    var i = tail.indexOf('(', op.index), j = balanced(tail, i), arg = tail.slice(i + 1, j < 0 ? undefined : j), keys = null;
    if ((b = /^\s*\[?\s*\{([\s\S]*)\}\s*\]?\s*(?:,|$)/.exec(arg)) && !/\.\.\./.test(b[1])) keys = splitTop(b[1].replace(/\{[^{}]*\}/g, '0'), /^,/).map(function (k) { return (/^\s*['"]?(\w+)/.exec(k) || [])[1]; }).filter(Boolean);
    out.push({ table: m[3], op: op[1], keys: keys, returns: op[1] !== 'select' && j > 0 && /^\s*\.[\s\S]*?\.?\s*select\s*\(/.test(tail.slice(j + 1)) });
  }
  return out;
}
function readError(text) {
  var m, e = {};
  if ((m = /new row violates row-level security policy(?:\s+"[^"]+")?(\s*\(USING expression\))?(?:\s+for\s+(?:table|relation)\s+(?:\\?["“]([^"“”\\]+)|'?([\w.$-]+)))?/i.exec(text))) { e.kind = 'rls'; e.using = !!m[1]; e.table = m[2] || m[3]; }
  else if ((m = /permission denied for (?:table|relation|view)\s+(?:\\?["“]([^"“”\\]+)|'?([\w.$-]+))/i.exec(text))) { e.kind = 'grant'; e.table = m[1] || m[2]; e.view = /permission denied for view/i.test(m[0]); }
  else if ((m = /infinite recursion detected in policy for relation\s+(?:\\?["“]([^"“”\\]+)|'?([\w.$-]+))/i.exec(text))) { e.kind = 'recursion'; e.table = m[1] || m[2]; }
  else if (/operator does not exist:\s*(uuid\s*=\s*(text|character varying|bigint|integer)|(text|character varying|bigint|integer)\s*=\s*uuid)/i.test(text)) e.kind = 'type';
  else if (/JWT expired|PGRST301|PGRST303|invalid JWT/i.test(text)) e.kind = 'jwt';
  else if (/\b42501\b|\b403\b|row-level security/i.test(text)) e.kind = 'rls';
  else if (/\b401\b/.test(text)) e.kind = 'jwt';
  else return null;
  if (/StorageApiError|storage\/v1\/object/i.test(text) && e.kind === 'rls') e.table = 'objects';
  e.signedOut = /\b401\b/.test(text);
  if (e.table) e.table = e.table.replace(/[.,]+$/, '');
  return e;
}

/* ---------- the patch ---------- */
var LABEL = { select: 'Users read their own rows', insert: 'Users insert their own rows', update: 'Users update their own rows', 'delete': 'Users delete their own rows' };
function q(n) { return '"' + n.replace(/"/g, '""') + '"'; }
function ownPolicy(t, cmd, col, type, taken) {
  var name = LABEL[cmd]; while (taken.indexOf(name) >= 0) name += ' (new)'; taken.push(name);
  var ex = '( (select auth.uid())' + (type && !/^uuid/.test(type) ? '::text' : '') + ' = ' + show(col) + ' )';
  return 'create policy ' + q(name) + '\non ' + t.sql + ' for ' + cmd + '\nto authenticated\n' + (cmd === 'insert' ? 'with check ' + ex : cmd === 'update' ? 'using ' + ex + '\nwith check ' + ex : 'using ' + ex) + ';';
}

function analyse(text) {
  text = String(text || '').slice(0, 400000);
  var parsed = parse(text), code = readCode(text), err = readError(parsed.sqlSeen ? text.replace(/create\s+policy[\s\S]*?;/gi, ' ') : text), out = { tables: [], issues: [], notes: [], patch: '', assumed: [], kind: null };
  /* An error message in the paste. A mere mention of row-level security in a comment is none. */
  if (err && parsed.sqlSeen && (err.kind !== 'rls' || /violates row-level security|\b42501\b|\b403\b/i.test(text))) out.error = err.using ? 'using' : err.kind;
  var storage = code.filter(function (c) { return c.storage; })[0];
  function virtual(raw) { var k = tableKey(raw); if (!parsed.tables[k.key]) { parsed.tables[k.key] = { key: k.key, name: k.name, sql: k.sql, cols: {}, created: false, rls: true, policies: [], guess: true, all: parsed.tables }; parsed.order.push(k.key); } return parsed.tables[k.key]; }
  var isStorage = (storage && !parsed.sqlSeen) || (err && /^(storage\.)?objects$/.test(err.table || ''));
  if (isStorage) return storageAnswer(out, storage, err);
  var calls = code.filter(function (c) { return !c.storage && c.op !== 'select'; });
  if (err && err.kind === 'jwt' && !parsed.sqlSeen) { out.kind = 'error'; out.issues.push({ id: 'jwt', level: 'bad', title: 'The request arrived without a valid session', why: 'A 401 or an expired token means that Supabase did not know who was asking. No policy change repairs that. Wait until <code>supabase.auth.getSession()</code> has returned a session before the first request, and send the request with the same client that signed the user in.' }); return finish(out, []); }
  if (err && err.kind === 'recursion' && !(err.table && parsed.tables[tableKey(err.table).key])) { out.kind = 'error'; out.issues.push(recursionIssue(err.table || 'your table')); return finish(out, []); }
  if (err && err.kind === 'type' && !parsed.sqlSeen) { out.kind = 'error'; out.issues.push({ id: 'type', level: 'bad', title: 'The user ID column is not a uuid', why: '<code>auth.uid()</code> is a <code>uuid</code> and your column has another type, so Postgres cannot compare them. For a text column write <code>(select auth.uid())::text = user_id</code>. Paste your <code>create table</code> here and you get the finished policy.' }); return finish(out, []); }
  if (err && (err.kind === 'rls' || err.kind === 'grant') && err.table) { virtual(err.table); }
  calls.forEach(function (c) { virtual(c.table); });
  if (err && !parsed.order.length) virtual('your_table');
  if (!parsed.order.length) return finish(out, []);
  out.kind = parsed.sqlSeen ? 'sql' : err ? 'error' : 'code';
  var patches = [];
  parsed.order.forEach(function (key) {
    var t = parsed.tables[key], mine = [], sql = [], drop = [], need = {}, taken;
    function add(id, level, title, why) { mine.push({ id: id, level: level, title: title, why: why, table: t.sql }); }
    var myErr = err && (!err.table || tableKey(err.table).key === key) ? err : null, myCalls = calls.filter(function (c) { return tableKey(c.table).key === key; });
    if (t.rls === null) { if (t.created) t.rls = false; else { t.rls = true; t.rlsUnseen = true; } }
    if (!t.created && !t.policies.length && !t.guess && !myErr && !myCalls.length) { if (t.rls === false) add('norls', 'bad', 'Row-level security is switched off for this table', 'Without it, everybody who has your public (anon) key and a grant on the table can read and change every row.'); else if (t.rlsUnseen) return; }
    var a = access(t), owner = ownerFromColumns(t), fromPolicy = null, addedColumn = false, assumed = false, noOwner = false;
    t.policies.forEach(function (p) { if (p.found.owner && p.found.owner !== 'id' && !p.found.noColumn) fromPolicy = fromPolicy || p.found.owner; });
    if (!owner && !t.created) { owner = fromPolicy; myCalls.forEach(function (c) { (c.keys || []).forEach(function (k) { if (!owner && OWNER_NAMES.indexOf(k) >= 0) owner = k; }); }); t.policies.forEach(function (p) { if (!owner && p.found.owner) owner = p.found.owner; }); if (!owner && /^(profiles?|users?|user_profiles?)$/i.test(t.name)) owner = 'id'; if (!owner) owner = 'user_id'; if (!fromPolicy && !t.policies.some(function (p) { return p.found.owner; })) assumed = true; }
    if (!owner && fromPolicy) owner = fromPolicy;
    if (!owner) { owner = 'user_id'; noOwner = true; }
    var elsewhere = noOwner && t.created ? OWNER_NAMES.filter(function (k) { return foreign(t, k); })[0] : null, grantErr = !!(myErr && myErr.kind === 'grant' && !t.guess), after = a;
    var col = t.cols[owner], type = col ? col.type : 'uuid', castable = /^(uuid|text|varchar|character|citext)/.test(type);

    /* faults inside single policies */
    t.policies.forEach(function (p) {
      var n = '“' + esc(p.name) + '”', f = p.found, gone = false;
      if (p.broken === 'insertUsing') { gone = true; add('insertUsing', 'bad', n + ' uses USING for an insert', 'Postgres refuses this with “only WITH CHECK expression allowed for INSERT”. <code>USING</code> looks at rows that already exist, and a new row does not exist yet. So the policy was never created.'); }
      else if (p.broken === 'checkNotAllowed') { gone = true; add('checkNotAllowed', 'bad', n + ' has a WITH CHECK that does not belong there', 'Reading and deleting take only <code>USING</code>. Postgres refuses the policy, so it was never created.'); }
      else if (f.noColumn) { gone = true; add('noColumn', 'bad', n + ' names a column that the table does not have', 'There is no column <code>' + esc(f.noColumn) + '</code> in this <code>create table</code>, so the policy cannot be created.'); }
      else if (f.typeClash) { gone = castable || !col; add('typeClash', 'bad', n + ' compares a uuid with ' + esc(t.cols[f.typeClash].type.split(' ')[0]), '<code>auth.uid()</code> is a <code>uuid</code> and <code>' + esc(f.typeClash) + '</code> is not. Postgres stops with “operator does not exist” and the policy is never created.' + (castable ? ' The patch casts the ID to text.' : ' This type cannot hold a Supabase user ID, so the column itself has to become a <code>uuid</code>.')); }
      else if (f.rowId) { gone = true; add('rowId', 'bad', n + ' compares the user with the row’s own id', '<code>id</code> is the number of the row, not of the person, so this is never true. The owner is in <code>' + esc(owner) + '</code>.'); }
      if (f.owner && foreign(t, f.owner)) add('refOwner', 'warn', n + ' compares the user with the ID of another table', '<code>' + esc(f.owner) + '</code> points to <code>' + esc(t.cols[f.owner].ref) + '</code>. The policy lets the owner in only if the ID there is the user’s own ID. If it is not, nobody passes.');
      if (f.recursion) add('recursion', 'bad', recursionIssue(t.sql).title + ' (' + n + ')', recursionIssue(t.sql).why);
      if (f.metadata) add('metadata', 'bad', n + ' trusts user_metadata', 'Every signed-in user can edit their own <code>user_metadata</code>, so anybody can give themselves the role you check for. Keep roles in <code>app_metadata</code> or in a table that users cannot write.');
      if (p.cmd === 'insert' && !p.broken && p.check == null && p.kind !== 'restrictive') { gone = true; add('noCheck', 'bad', n + ' has no WITH CHECK', 'An insert policy without a condition allows nothing. The insert still fails with 42501.'); }
      if (p.kind === 'restrictive') { if (gone) { drop.push(p); } return; }
      if (!gone) {
        var open = p.found.always || p.cFound.always, any = p.found.anySignedIn || p.cFound.anySignedIn, writes = p.cmd !== 'select', ins = p.cmd === 'insert' || p.cmd === 'all', out3 = p.who[2] && ((p.cmd !== 'insert' && p.u[2] === 1) || (ins && p.c[2] === 1));
        var wide = out3 || (p.who[1] && ((p.cmd !== 'insert' && p.u[1] === 1) || (p.cmd === 'insert' && p.c[1] === 1))), give = !wide && writes && p.cmd !== 'insert' && p.check != null && p.who[1] && p.c[1] === 1 && (p.cmd === 'all' || p.u[0] !== 0);
        var form = p.cmd === 'insert' && (assumed || (noOwner && t.policies.every(function (x) { return !x.found.noColumn && (x.cmd === 'insert' || x.cmd === 'select'); })));
        var noUser = out3 && !open && (p.found.noUser || p.cFound.noUser), onlyAdds = noUser && p.cmd === 'insert' && form, onlyReads = noUser && !writes && !p.found.owner;
        if (noUser) {
          gone = !onlyAdds && !onlyReads;
          add('noUser', gone ? 'bad' : 'warn', n + ' lets every signed-out visitor in', 'The condition is true for everybody who has no account. So anybody with your public (anon) key can ' + (p.cmd === 'all' ? 'read, add, change and delete rows' : { select: 'read every row', insert: 'add rows', update: 'change every row', 'delete': 'delete every row' }[p.cmd]) + '.' + (gone ? ' The patch takes the policy out.' : onlyReads ? ' That is right only if these rows are public.' : ' That is right only for a contact form or a waiting list.'));
        }
        else if (give) { gone = true; add('giveAway', 'bad', n + ' lets users put rows in someone else’s name', 'The <code>WITH CHECK</code> does not look at the owner. ' + (p.cmd === 'all' ? 'A user can save a row with somebody else in <code>' + esc(owner) + '</code>.' : 'A user can take their own row and change <code>' + esc(owner) + '</code> to another person.')); }
        else if (wide && open && writes && !form) { gone = true; add('writeLeak', 'bad', n + ' opens the table for ' + (out3 ? 'everybody' : 'every signed-in user'), (p.cmd === 'insert' || (p.cmd === 'all' && p.u[1] !== 1) ? '<code>true</code> means that the row is never looked at, so rows can be saved in anybody’s name.' : '<code>true</code> means that no row is protected: ' + (p.cmd === 'all' ? 'reading, changing and deleting' : p.cmd === 'update' ? 'changing' : 'deleting') + ' works on the rows of all users.') + (out3 ? (p.roles.indexOf('public') >= 0 ? ' There is no <code>to authenticated</code> limit either, so it works without an account.' : ' The role <code>anon</code> is allowed, so it works without an account.') : '')); }
        else if (wide && open && !writes) add('publicRead', 'warn', n + ' lets ' + (out3 ? 'everybody' : 'every signed-in user') + ' read every row', 'That is right for a blog or a price list. If these rows belong to people, replace it with <code>using ( (select auth.uid()) = ' + esc(show(owner)) + ' )</code>.');
        else if (wide && writes) add('wideWrite', 'warn', n + (form && open ? ' lets ' + (out3 ? 'anybody' : 'every signed-in user') + ' add rows' : ' only asks whether somebody is signed in'), form && open ? 'That is right for a contact form or a waiting list. If each row belongs to a user, it needs an owner column and a check on it.' : 'So every user can write rows that belong to another user. That is right only if everybody shares this table.');
      }
      if (gone) drop.push(p);
    });

    /* faults of the table as a whole */
    if (t.rls === false && (t.created || t.policies.length)) add('norls', 'bad', t.policies.length ? 'The policies do nothing, because row-level security is off' : 'Row-level security is not switched on', (t.policies.length ? 'Nothing in this SQL runs <code>enable row level security</code>, and without it Postgres ignores every policy. ' : 'Nothing in this SQL runs <code>enable row level security</code>. ') + 'Anybody with your public (anon) key and a grant on the table can then read and change every row.');
    var live = t.policies.filter(function (p) { return !p.broken; }), permIns = live.filter(function (p) { return p.kind === 'permissive' && (p.cmd === 'insert' || p.cmd === 'all'); });
    var stopper = live.some(function (p) { return p.kind === 'restrictive' && (p.cmd === 'insert' || p.cmd === 'all') && p.who[0] && p.c[0] === 0; });
    if (stopper) add('restrictiveBlock', 'bad', 'A restrictive policy takes the insert away again', 'All restrictive policies have to say yes, and here one never does. Look at the policy that has <code>as restrictive</code> in it. We leave it alone, because somebody may have put it there on purpose.');
    if (t.rls && !t.guess && !t.policies.length && (t.created || !t.rlsUnseen)) add('zero', 'bad', 'Row-level security is on, and there is not one policy', 'With no policy, Postgres refuses every new row with 42501 and shows an empty table to everybody. That is the safe default, and the app needs rules of its own.');
    else if (t.guess) {
      var up = (myErr && myErr.using) || myCalls.some(function (c) { return c.op === 'upsert'; }), onlyUpd = !up && myCalls.length && myCalls.every(function (c) { return c.op === 'update' || c.op === 'delete'; });
      if (myErr && myErr.kind === 'grant') add('grant', 'bad', 'The role has no grant on this table', '“permission denied for table” comes before any policy is looked at. The role was never given the right to use the table at all. Newer Supabase projects do not grant it by themselves. ' + (myErr.view ? '<strong>Do not just grant it.</strong> This is a view, and a view normally reads with the rights of its owner, so it can show rows that the policies on the table would hide. Check first that the view was made with <code>security_invoker = true</code>, and then grant <code>select</code> only.' : '<strong>Check row-level security first.</strong> The grant gives every signed-in user the table as far as its policies allow. If row-level security is off, that is every row, to read, change and delete. We cannot see it from the error alone, so the SQL below switches it on before the grant. With no policy the table then stays shut. Paste the <code>create table</code> SQL as well and you get the policies here.'));
      else if (myErr && myErr.kind === 'rls') add('blocked', 'bad', up ? 'The upsert met a row that it may not change' : 'No policy allows this row to be written', up ? 'The message says <code>(USING expression)</code>. The row exists already, so the upsert became an update, and that needs an <code>UPDATE</code> policy as well as the <code>INSERT</code> one.' : 'Row-level security is on for <code>' + esc(t.sql) + '</code> and no <code>INSERT</code> policy let this row through. A <code>SELECT</code> policy does not count for an insert.');
      else if (myCalls.length) add('needs', 'warn', onlyUpd ? 'This call needs an UPDATE or DELETE policy, and a SELECT policy' : 'This call needs an INSERT policy' + (up ? ' and an UPDATE policy' : ''), onlyUpd ? 'Without them nothing is changed, and Supabase reports no error.' : 'Your app code does not show which policies exist. If this one is missing, the call fails with 42501.');
      if (!(myErr && myErr.kind === 'grant')) { need.insert = !onlyUpd; need.select = true; if (up || onlyUpd) need.update = true; if (myCalls.some(function (c) { return c.op === 'delete'; })) need['delete'] = true; }
      else if (!myErr.view) { out.checkFirst = true; sql.push('alter table ' + t.sql + ' enable row level security;', 'grant select, insert, update, delete on table ' + t.sql + ' to authenticated;', '-- The table needs policies too. Paste its create table SQL in the box and you get them.'); }
    } else if (t.rls && a.insert[0] === 0 && !t.policies.some(function (p) { return p.broken && (p.cmd === 'insert' || p.cmd === 'all') || p.found.rowId && (p.cmd === 'insert' || p.cmd === 'all') || p.cmd === 'insert' && p.check == null; })) {
      if (permIns.length && permIns.every(function (p) { return !p.who[0]; }) && noOwner) add('insertRole', 'warn', 'Only signed-out visitors can add rows', 'The insert policy is for <code>' + esc(permIns[0].roles.join(', ')) + '</code>. A visitor who is signed in gets a 403. If both should work, run <code>alter policy ' + esc(q(permIns[0].name)) + ' on ' + esc(t.sql) + ' to anon, authenticated;</code>');
      else if (permIns.length && permIns.every(function (p) { return !p.who[0]; })) add('insertRole', 'bad', 'The insert policy is not for signed-in users', 'It is limited to <code>' + esc(permIns[0].roles.join(', ')) + '</code>. Signed-in users send the role <code>authenticated</code>, so their insert fails.');
      else if (!permIns.length && live.some(function (p) { return p.kind === 'restrictive'; }) && !live.some(function (p) { return p.kind === 'permissive'; })) add('restrictive', 'bad', 'There are only restrictive policies', 'A restrictive policy can only take rights away. At least one permissive policy has to give them first.');
      else if (!permIns.length) add('insertMissing', 'bad', 'No policy allows an insert', 'There is a policy for ' + (live.map(function (p) { return p.cmd; }).filter(function (c, i, x) { return x.indexOf(c) === i; }).join(' and ') || 'something else') + ', and none for new rows. Every insert fails with “new row violates row-level security policy”.');
      else if (!stopper) add('insertBlocked', 'bad', 'The insert policy turns every row away', 'As written, its condition is never true for the owner of the row.');
    }
    if (t.rls && !t.guess && myErr && myErr.using && a.update[0] === 0 && !myCalls.some(function (c) { return c.op === 'upsert'; })) {
      var mayChange = live.some(function (p) { return p.kind === 'permissive' && (p.cmd === 'update' || p.cmd === 'all') && p.who[0] && p.u[0] !== 0; });
      if (mayChange) { need.readBack = true; add('upsertRead', 'bad', 'The upsert cannot see the row that it has to change', 'The message says <code>(USING expression)</code>. The row exists already, so the upsert became an update. Postgres then needs a <code>SELECT</code> policy too, and no policy here lets the owner read.'); }
      else { need.update = true; add('upsert', 'bad', 'The UPDATE policy is missing', 'The message says <code>(USING expression)</code>. The row exists already, so the upsert became an update, and no policy here lets the owner change a row.'); }
    }
    if (t.rls && !t.guess) myCalls.forEach(function (c) {
      if (c.returns && a.select[0] === 0) add('returning', 'bad', 'insert().select() cannot read the row back', 'Your code asks for the new row right after saving it. That needs a <code>SELECT</code> policy, and without one the whole insert fails with the same 42501 message.');
      if (c.op === 'upsert' && a.update[0] === 0) { add('upsert', 'bad', 'The upsert has no UPDATE policy', 'If the row exists already, an upsert is an update. It then fails with “(USING expression)” in the message.'); need.update = true; }
    });
    myCalls.forEach(function (c) { if ((c.op === 'insert' || c.op === 'upsert') && c.keys && c.keys.length && c.keys.indexOf(owner) < 0 && !(col && col.dflt) && !noOwner) add('noOwnerSent', 'warn', 'Your code does not send ' + esc(owner), (t.guess ? 'If the column has no default, the' : 'The') + ' row arrives with an empty owner. Then <code>auth.uid() = ' + esc(owner) + '</code> is not true and the insert is refused. The patch lets the database fill it in.'); });

    var granted = grantErr && (t.grants || []).some(function (g) { return /\bauthenticated\b|\bpublic\b/.test(g.to) && (/\ball\b/.test(g.verbs) || CMDS.every(function (c) { return (a[c][0] === 0 && a[c][1] === 0) || g.verbs.indexOf(c) >= 0; })); });
    if (grantErr && !granted) add('grant', 'bad', 'The role has no grant on this table', '');
    /* build the patch, then test it on the same rules */
    var bad = mine.filter(function (x) { return x.level === 'bad'; });
    if (elsewhere && bad.some(function (x) { return x.id !== 'grant'; })) { add('askOwner', 'bad', 'Which column holds the user?', '<code>' + esc(elsewhere) + '</code> points to <code>' + esc(t.cols[elsewhere].ref) + '</code>, so it holds the ID of another table and not the ID of the signed-in user. We write no owner policy on it. If each row belongs to one user, add a column that references <code>auth.users</code> and paste the SQL again. If people reach the row through <code>' + esc(t.cols[elsewhere].ref) + '</code>, the policy has to look up there who belongs to it.'); bad = mine.filter(function (x) { return x.level === 'bad'; }); }
    else elsewhere = null;
    var taken2 = t.policies.filter(function (p) { return drop.indexOf(p) < 0; });
    taken = taken2.map(function (p) { return p.name; });
    var hands = bad.some(function (x) { return x.id === 'recursion' || x.id === 'metadata'; }), fixable = castable && !hands && !elsewhere && (bad.length || t.guess) && !(myErr && myErr.kind === 'grant' && t.guess);
    if (elsewhere) { // close what is open, and leave the owner to the visitor
      if (t.rls === false) sql.push('alter table ' + t.sql + ' enable row level security;');
      drop.forEach(function (p) { sql.push('drop policy if exists ' + q(p.name) + ' on ' + t.sql + ';'); });
    }
    if (fixable) {
      if (t.rls === false) sql.push('alter table ' + t.sql + ' enable row level security;');
      var addAt = sql.length, adds = '-- The table has no owner column yet. Rows that exist already stay without an owner.\nalter table ' + t.sql + '\n  add column user_id uuid references auth.users (id) default auth.uid();';
      if (!noOwner && owner !== 'id' && !foreign(t, owner) && !(col && col.dflt) && (t.guess ? need.insert : true) && (bad.some(function (x) { return /insert|zero|blocked|noCheck|norls/i.test(x.id); }) || mine.some(function (x) { return x.id === 'noOwnerSent'; }))) sql.push('-- Lets the app leave ' + owner + ' out. The database fills it in.\nalter table ' + t.sql + '\n  alter column ' + show(owner) + ' set default auth.uid()' + (/^uuid/.test(type) ? '' : '::text') + ';');
      drop.forEach(function (p) { sql.push('drop policy if exists ' + q(p.name) + ' on ' + t.sql + ';'); });
      if (!t.guess) {
        var sim = { key: t.key, name: t.name, sql: t.sql, cols: t.cols, created: t.created, rls: true, policies: taken2, all: t.all }, b = after = access(sim);
        CMDS.forEach(function (c) {
          var lost = drop.some(function (p) { return p.cmd === c || p.cmd === 'all'; });
          if (b[c][0] === 0 && (lost || c === 'insert' || !t.policies.length || (c === 'select' && (b.insert[0] === 0 || need.update || need.readBack || mine.some(function (x) { return x.id === 'returning'; }))) || (c === 'update' && need.update))) need[c] = true;
        });
        access(t);
      }
      if (noOwner && CMDS.some(function (c) { return need[c]; })) { sql.splice(addAt, 0, adds); addedColumn = true; }
      CMDS.forEach(function (c) { if (need[c]) sql.push(ownPolicy(t, c, owner, type, taken)); });
      if (!need.insert && !need.select && !need.update && !need['delete'] && !drop.length && t.rls !== false && !mine.some(function (x) { return x.id === 'noOwnerSent'; })) sql = [];
    }
    if (grantErr && !granted) {
      var verbs = CMDS.filter(function (c) { return need[c] || after[c][0] !== 0 || after[c][1] !== 0; }), safe = !hands && !elsewhere && verbs.length && (t.rls || fixable), issue = mine.filter(function (x) { return x.id === 'grant'; })[0];
      if (safe) {
        if (t.rlsUnseen) sql.unshift('alter table ' + t.sql + ' enable row level security;');
        sql.push('grant ' + verbs.join(', ') + ' on table ' + t.sql + ' to authenticated;');
      }
      issue.why = '“permission denied for table” comes before any policy is looked at. The role was never given the right to use the table at all. Newer Supabase projects do not grant it by themselves. ' + (safe ? 'The patch grants what the policies allow, and nothing else.' + (after.select[2] !== 0 ? ' Signed-out visitors have the role <code>anon</code>. If they should read this table, run <code>grant select on table ' + esc(t.sql) + ' to anon;</code> too.' : '') : '<strong>Repair the policies first.</strong> A grant gives every signed-in user the table as far as its policies allow, so we do not write it before they are right.');
    }
    if (assumed && sql.length && !(myErr && myErr.kind === 'grant')) out.assumed.push('We cannot see your columns, so the patch assumes that the owner is in <code>' + esc(owner) + '</code> with the type <code>uuid</code>. Change the name if yours is different.' + (t.name === 'your_table' ? ' Put your table’s name in place of <code>your_table</code> too.' : ''));
    if (addedColumn) out.assumed.push('<code>' + esc(t.sql) + '</code> has no column for the owner. The patch adds one, which is right if each row belongs to a user, and wrong for shared data.');
    if (t.rlsUnseen) out.notes.push('The SQL does not show whether row-level security is on for <code>' + esc(t.sql) + '</code>. We read it as switched on.');
    if (t.rls && !t.guess && live.some(function (p) { return p.cmd === 'update' || p.cmd === 'delete'; }) && a.select[0] === 0) out.notes.push('Updates and deletes on <code>' + esc(t.sql) + '</code> also need a <code>SELECT</code> policy. Without one they change nothing and report no error.');
    var power = Object.keys(t.cols).filter(function (k) { return /^(role|roles|is_admin|admin|is_superuser|plan|tier|credits|balance|is_pro|is_premium|subscription\w*)$/i.test(k); });
    if (power.length && (need.insert || need.update || t.policies.some(function (p) { return !p.broken && p.who[0] && p.cmd !== 'select' && p.cmd !== 'delete'; }))) out.notes.push('<code>' + esc(t.sql) + '</code> has the column <code>' + esc(power[0]) + '</code>. Somebody who may write their own row may write that column too, and give themselves more rights. Keep it in a table that only your server can write, or grant updates on the other columns only.');
    out.issues = out.issues.concat(mine); if (sql.length) patches.push(sql.join('\n\n'));
    out.tables.push({ name: t.sql, guess: !!t.guess, access: t.guess ? null : access(t), rls: t.rls, policies: t.policies.length, owner: owner });
  });
  return finish(out, patches);
}
function recursionIssue(n) { return { id: 'recursion', level: 'bad', title: 'A policy asks its own table', why: 'To check the policy on <code>' + esc(n) + '</code>, Postgres has to read <code>' + esc(n) + '</code>, which runs the policy again. It stops with 42P17, “infinite recursion”, and the API answers 500. Move the lookup into a <code>security definer</code> function in a private schema and call that from the policy. This one needs a look at your roles, so there is no ready patch.' }; }
function storageAnswer(out, call, err) {
  var b = call ? call.bucket : 'your-bucket';
  out.kind = err ? 'error' : 'code';
  out.issues.push({ id: 'storage', level: err ? 'bad' : 'warn', table: 'storage.objects', title: err ? 'No policy allows this file upload' : 'This upload needs a policy on storage.objects', why: 'Files are rows in <code>storage.objects</code>, and Supabase refuses uploads until a policy there allows them. Policies on your own tables do not count.' });
  out.assumed.push((call ? '' : 'Put in the name of your bucket. ') + 'The patch expects the file path to start with the user’s ID, for example <code>&lt;user id&gt;/photo.png</code>.');
  return finish(out, ['create policy "Users upload to their own folder"\non storage.objects for insert\nto authenticated\nwith check (\n  bucket_id = \'' + b.replace(/'/g, "''") + '\'\n  and (storage.foldername(name))[1] = (select auth.uid())::text\n);']);
}
function finish(out, patches) {
  out.patch = patches.join('\n\n'); out.bad = out.issues.filter(function (i) { return i.level === 'bad'; }).length; out.warn = out.issues.length - out.bad;
  out.open = out.tables.reduce(function (n, t) { return n + (t.access ? CMDS.reduce(function (k, c) { return k + t.access[c].filter(function (v) { return v === '?'; }).length; }, 0) : 0); }, 0);
  out.byHand = out.issues.filter(function (i) { return i.id === 'recursion' || i.id === 'metadata' || i.id === 'restrictiveBlock' || i.id === 'askOwner'; }).length;
  return out;
}
function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
var api = { analyse: analyse, parse: parse, esc: esc };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.KWRLS = api;
})(typeof window !== 'undefined' ? window : this);
