/* Supabase RLS checker: reads pasted SQL, client code or an error text. No network, no storage.
   1. words and statements   2. rules (the expression in a policy)   3. statements -> tables, policies, grants
   4. who can do what        5. client code and error text           6. faults and the patch
   Every statement is read in full, or it is listed under "Not read by this tool" and nothing gets an all-clear.
   Judge: tools/site/rls-judge/judge.cjs compares every answer and every patch with a real PostgreSQL. */
(function (root) {
'use strict';
var CMDS = ['select', 'insert', 'update', 'delete'], DOES = { select: 'read', insert: 'add', update: 'change', 'delete': 'delete' };
var API = ['anon', 'authenticated'];
function dict() { return Object.create(null); }
function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
function join(a, word) { return a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' ' + (word || 'and') + ' ' + a[a.length - 1]; }

/* ========== 1. words and statements ========== */
function cut63(v) { // Postgres keeps the first 63 bytes of a name
  if (v.length < 22) return v;
  var n = 0, o = ''; Array.from(v).some(function (ch) { var c = ch.codePointAt(0); n += c < 128 ? 1 : c < 2048 ? 2 : c < 65536 ? 3 : 4; if (n > 63) return true; o += ch; return false; });
  return o;
}
function fold(v) { return cut63(v.replace(/[A-Z]/g, function (c) { return c.toLowerCase(); })); }
/* The next word of the SQL from place i. k: id, str, num, op, p (a sign), bad (never ends), end. Comments go into remarks. */
function word(s, i, remarks) {
  var m, e, d, j;
  for (;;) {
    while (i < s.length && ' \t\n\r\f\v'.indexOf(s[i]) >= 0) i++;
    if (s.substr(i, 2) === '--') { m = /^[^\n\r]*/.exec(s.slice(i))[0]; if (remarks) remarks.push(m.slice(2)); i += m.length; }
    else if (s.substr(i, 2) === '/*') { // comments can hold comments
      for (d = 1, j = i + 2; j < s.length && d; ) { if (s.substr(j, 2) === '/*') { d++; j += 2; } else if (s.substr(j, 2) === '*/') { d--; j += 2; } else j++; }
      if (d) return { k: 'bad', v: '', a: i, b: s.length, why: 'A comment starts here and never ends.' };
      if (remarks) remarks.push(s.slice(i + 2, j - 2)); i = j;
    } else break;
  }
  if (i >= s.length) return { k: 'end', v: '', a: i, b: i };
  var c = s[i], two = s.substr(i, 2);
  if (/^u&['"]/i.test(s.substr(i, 3))) return { k: 'odd', v: 'u&', a: i, b: i + 2 };
  if (c === "'" || /^[ebxn]'/i.test(two)) {
    var esc1 = /^e/i.test(c), t = '';
    for (j = i + (c === "'" ? 1 : 2); j < s.length; j++) {
      if (esc1 && s[j] === '\\') { t += s[++j] || ''; continue; }
      if (s[j] === "'") { if (s[j + 1] === "'") { t += "'"; j++; continue; } return { k: 'str', v: '', s: t, a: i, b: j + 1 }; }
      t += s[j];
    }
    return { k: 'bad', v: '', a: i, b: s.length, why: 'A text in quotes starts here and never ends.' };
  }
  if (c === '"') {
    for (t = '', j = i + 1; j < s.length; j++) { if (s[j] === '"') { if (s[j + 1] === '"') { t += '"'; j++; continue; } return { k: 'id', q: true, v: cut63(t), a: i, b: j + 1 }; } t += s[j]; }
    return { k: 'bad', v: '', a: i, b: s.length, why: 'A name in quotes starts here and never ends.' };
  }
  if (c === '$' && (m = /^\$(?:[A-Za-z_\u0080-\uffff][\w\u0080-\uffff]*)?\$/.exec(s.substr(i, 80)))) {
    e = s.indexOf(m[0], i + m[0].length);
    if (e < 0) return { k: 'bad', v: '', a: i, b: s.length, why: 'A block between ' + m[0] + ' signs starts here and never ends.' };
    return { k: 'str', v: '', s: s.slice(i + m[0].length, e), a: i, b: e + m[0].length };
  }
  if ((m = /^[A-Za-z_\u0080-\uffff][\w$\u0080-\uffff]*/.exec(s.substr(i, 300)))) return { k: 'id', v: fold(m[0]), a: i, b: i + m[0].length };
  if ((m = /^(?:\d[\d_]*(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?/i.exec(s.substr(i, 100)))) return { k: 'num', v: m[0], a: i, b: i + m[0].length };
  if (two === '::' || two === ':=') return { k: 'p', v: two, a: i, b: i + 2 };
  if ((m = /^[+\-*\/<>=~!@#%^&|`?]+/.exec(s.substr(i, 60)))) {
    t = m[0]; if ((j = t.search(/--|\/\*/)) > 0) t = t.slice(0, j);
    while (t.length > 1 && /[+-]$/.test(t) && !/[~!@#%^&|`?]/.test(t)) t = t.slice(0, -1);
    return { k: 'op', v: t, a: i, b: i + t.length };
  }
  return { k: 'p', v: c, a: i, b: i + 1 };
}
var ERROR_LINE = /violates row-level|permission denied|infinite recursion|operator does not exist|\b(?:42501|42P17|PGRST\d+)\b|^\W*(?:error|detail|hint|context|line \d+|sql state|status)\b|\b(?:401|403|500)\b|JWT|StorageApiError|storage\/v1\/object|"(?:code|message|details|hint)"\s*:|forbidden|unauthorized/i;
var CODE = /\bsupabase\b|\.\s*from\s*\(|\bawait\b|\bconst\b|=>|\bconsole\./, DDL = /\b(?:create|alter|drop|grant|revoke|enable|disable)\s+(?:or\s+replace\s+)?\w+/i;
var SQLISH = /\b(?:policy|policies|using|check|grant|revoke|table|security|role|view|function|trigger|create|alter|drop|execute|public|anon|authenticated|begin|end|rls)\b|;\s*$/i;
/* Words that begin an SQL statement. The ones that also begin a sentence or a line of code need more behind them. */
var STARTS = /^(?:(?:create|alter|drop|grant|revoke|comment|commit|rollback|savepoint|release|truncate|analyze|analyse|vacuum|explain|notify|refresh|reindex|cluster|lock|copy|call|prepare|deallocate|reassign|discard|security|select|show|reset|abort|merge|declare|execute|load|checkpoint|listen|unlisten|start)\b|begin\s*(?:;|$|transaction|work|isolation)|end\s*(?:;|$)|set\s+[\w"]|insert\s+into\b|delete\s+from\b|update\s+(?:only\s+)?[\w".]+(?:\s+(?:as\s+)?\w+)?\s+set\b|with\s+(?:recursive\s+)?[\w"]+\s*(?:\([^)]*\)\s*)?as\b|do\s*(?:\$|'|language\b)|values\s*\(|table\s+[\w".]+\s*;|import\s+foreign\b)/i;
function lineOf(s, i) { return s.slice(0, i).split('\n').length; }
function lineAt(s, i) { var a = s.lastIndexOf('\n', i - 1) + 1, b = s.indexOf('\n', i); return s.slice(a, b < 0 ? s.length : b); }
/* Cuts the paste into SQL statements and other lines (app code, an error, plain text). */
function split(text) {
  var out = { sql: [], other: [], remarks: [] }, i = 0, w, st, d, deep, prev;
  while ((w = word(text, i, out.remarks)).k !== 'end') {
    if (w.v === ';' && w.k === 'p') { i = w.b; continue; }
    if (w.k === 'bad' && /comment/.test(w.why)) { out.sql.push({ toks: [], line: lineOf(text, w.a), raw: text.slice(w.a), bad: w.why }); break; }
    if (!STARTS.test(text.substr(w.a, 400))) { d = text.indexOf('\n', w.a); if (d < 0) d = text.length; out.other.push({ raw: text.slice(w.a, d), line: lineOf(text, w.a), a: w.a, b: d }); i = d; continue; }
    st = { toks: [], line: lineOf(text, w.a), a: w.a, b: w.a }; d = 0; deep = 0; prev = '';
    for (;;) {
      if (w.k === 'end') break;
      if (w.k === 'bad') { st.bad = w.why; st.b = w.b; break; }
      if (w.v === ';' && w.k === 'p' && d <= 0 && !deep) { st.b = w.a; st.closed = true; break; }
      if (st.toks.length && d <= 0 && !deep && /[\n\r]/.test(text.slice(st.b, w.a)) && !/^\s*(?:--|\/\*)/.test(lineAt(text, w.a)) && /^\s*$/.test(text.slice(text.lastIndexOf('\n', w.a - 1) + 1, w.a)) && (ERROR_LINE.test(lineAt(text, w.a)) && !STARTS.test(text.substr(w.a, 400)) && !/^\s*(?:using|with|to|for|on|as|values|execute)\b/i.test(lineAt(text, w.a)) || /^\s*(?:await|const|let|supabase)\b/.test(lineAt(text, w.a)))) break; // the statement had no ";" and an error or a line of code follows
      if (w.k === 'p' && w.v === '(') d++; else if (w.k === 'p' && w.v === ')') d--;
      if (w.k === 'id' && !w.q) { if (w.v === 'atomic' && prev === 'begin') deep = 1; else if (deep && w.v === 'case') deep++; else if (deep && w.v === 'end') deep--; prev = w.v; }
      st.toks.push(w); st.b = w.b; w = word(text, w.b, out.remarks);
    }
    st.raw = text.slice(st.a, st.b); out.sql.push(st); i = st.closed ? st.b + 1 : st.b;
    if (st.toks[0].v === 'copy' && /\bfrom\s+stdin\b/i.test(st.raw)) { d = text.indexOf('\n\\.', i); i = d < 0 ? text.length : d + 3; }
  }
  return out;
}

/* A statement that is not read. all: it can change the rights on every table. table: only on this one. */
function Stop(why, scope) { this.why = why; this.scope = scope === undefined ? 'all' : scope; }
function Cur(toks) { this.t = toks; this.i = 0; }
Cur.prototype = {
  at: function () { return this.t[this.i] || { k: 'end', v: '' }; },
  end: function () { return this.i >= this.t.length; },
  is: function (seq) { var c = this; return seq.split(' ').every(function (w, n) { var x = c.t[c.i + n]; return x && x.v === w && !x.q && x.k !== 'str'; }); },
  eat: function (seq) { if (!this.is(seq)) return false; this.i += seq.split(' ').length; return true; },
  any: function (list) { var c = this; return list.filter(function (x) { return c.eat(x); })[0]; },
  need: function (seq) { if (!this.eat(seq)) throw new Stop('We expected “' + seq + '” here, so Postgres would read this line in another way than we do, or refuse it.'); },
  name: function () { var x = this.at(); if (x.k !== 'id' || (!x.q && RESERVED.test(x.v))) throw new Stop('We expected a name here.'); this.i++; return x.v; },
  qname: function () { var p = [this.name()]; while (this.is('.')) { this.i++; var x = this.at(); if (x.k !== 'id') throw new Stop('We expected a name here.'); this.i++; p.push(x.v); } return p; },
  rel: function () { var p = this.qname(); if (p.length > 2) throw new Stop('We do not read a name with three parts.'); return keyOf(p); },
  group: function () { // the words between "(" and its partner
    this.need('('); for (var d = 1, a = this.i; this.i < this.t.length; this.i++) { var x = this.t[this.i]; if (x.k !== 'p') continue; if (x.v === '(') d++; else if (x.v === ')' && --d === 0) { this.i++; return this.t.slice(a, this.i - 1); } }
    throw new Stop('A bracket never closes.');
  },
  rest: function () { var r = this.t.slice(this.i); this.i = this.t.length; return r; },
  done: function () { if (!this.end()) throw new Stop('We could not read the part from “' + this.at().v + '” on.'); }
};
function commas(toks) { // splits at the commas outside brackets
  var out = [[]], d = 0; toks.forEach(function (x) { if (x.k === 'p') { if (x.v === '(' || x.v === '[') d++; else if (x.v === ')' || x.v === ']') d--; else if (x.v === ',' && !d) { out.push([]); return; } } out[out.length - 1].push(x); }); return out;
}
function holds(toks, seq) { var c = new Cur(toks); for (c.i = 0; c.i < toks.length; c.i++) if (c.is(seq)) return true; return false; }
var RESERVED = /^(all|analyse|analyze|and|any|array|as|asc|both|case|cast|check|collate|column|constraint|create|current_date|current_role|current_time|current_timestamp|current_user|default|desc|distinct|do|else|end|except|false|fetch|for|foreign|from|grant|group|having|in|initially|intersect|into|leading|limit|not|null|offset|on|only|or|order|placing|primary|references|returning|select|session_user|some|table|then|to|trailing|true|union|unique|user|using|variadic|when|where|window|with)$/;
function show(x) { return /^[a-z_][a-z0-9_$]*$/.test(x) && !RESERVED.test(x) ? x : q(x); }
function q(n) { return '"' + n.replace(/"/g, '""') + '"'; }
function keyOf(p) { var s = p.length > 1 ? p[p.length - 2] : 'public', n = p[p.length - 1]; return { key: s + '.' + n, schema: s, name: n, sql: show(s) + '.' + show(n) }; }

/* ========== 2. rules ========== */
var GROUP = { uuid: 'uuid', text: 'text', varchar: 'text', 'character varying': 'text', character: 'text', 'char': 'text', bpchar: 'text', citext: 'text', name: 'text', bigint: 'num', int8: 'num', integer: 'num', 'int': 'num', int4: 'num', smallint: 'num', int2: 'num', numeric: 'num', decimal: 'num', real: 'num', float4: 'num', float8: 'num', 'double precision': 'num', bigserial: 'num', serial: 'num', smallserial: 'num', 'boolean': 'bool', bool: 'bool' };
function typeOf(c) { // reads a type: uuid, "uuid", character varying(36), text[], my_type
  var p = c.at(), n;
  if (p.k !== 'id') throw new Stop('We expected a type here.');
  c.i++; n = p.v; while (c.is('.')) { c.i++; n = c.at().v; c.i++; }
  if ((n === 'character' || n === 'char' || n === 'bit') && c.eat('varying')) n = 'character varying';
  if (n === 'double' && c.eat('precision')) n = 'double precision';
  if (c.is('(')) c.group();
  if (/^time(stamp)?$/.test(n)) { if (c.eat('with time zone') || c.eat('without time zone')) n += ' zone'; if (c.is('(')) c.group(); }
  var arr = false; while (c.is('[')) { c.i++; if (c.at().k === 'num') c.i++; c.need(']'); arr = true; } if (c.eat('array')) arr = true;
  return { name: n + (arr ? '[]' : ''), ty: arr ? null : has(GROUP, n) ? GROUP[n] : null };
}
var UNKNOWN = { t: 'unk' };
/* Grammar of an expression, weakest first: or, and, not, is, compare, in/like/between, other operators, ::cast. */
function expr(c) { var a = conj(c); while (c.eat('or')) a = { t: 'or', a: a, b: conj(c) }; return a; }
function conj(c) { var a = neg(c); while (c.eat('and')) a = { t: 'and', a: a, b: neg(c) }; return a; }
function neg(c) { return c.eat('not') ? { t: 'not', a: neg(c) } : isTest(c); }
function isTest(c) {
  var a = compare(c), no, r;
  for (;;) {
    if (c.eat('isnull')) r = { t: 'null?', a: a }; else if (c.eat('notnull')) r = { t: 'not', a: { t: 'null?', a: a } };
    else if (c.eat('is')) {
      no = c.eat('not');
      if (c.eat('null')) r = { t: 'null?', a: a }; else if (c.eat('unknown')) r = { t: 'null?', a: a, bool: true };
      else if (c.eat('true')) r = { t: 'is', a: a, v: 1 }; else if (c.eat('false')) r = { t: 'is', a: a, v: 2 };
      else if (c.eat('distinct from')) r = { t: 'not', a: { t: 'same', a: a, b: compare(c) } };
      else throw new Stop('We do not know this kind of “is”.');
      if (no) r = { t: 'not', a: r };
    } else return a;
    a = r;
  }
}
var COMPARES = { '=': 1, '<>': 1, '!=': 1, '<': 1, '>': 1, '<=': 1, '>=': 1 };
function eachOf(a, list) { return list.map(function (b) { return { t: 'eq', a: a, b: b }; }).reduce(function (x, y) { return { t: 'or', a: x, b: y }; }); }
function compare(c) {
  var a = member(c), op, x, g, items, some;
  while (c.at().k === 'op' && has(COMPARES, c.at().v)) {
    op = c.at().v; c.i++; some = c.any(['any', 'some', 'all']);
    if (some) { // = any (array['a', 'b']) is a list; any other form is a lookup
      x = new Cur(c.group()); while (x.is('(')) { g = new Cur(x.t); items = g.group(); if (!g.end() && !g.is('::')) break; x = new Cur(items); }
      items = op === '=' && some !== 'all' && x.eat('array') && x.is('[') ? bracket(x) : null;
      a = items && (x.end() || x.is('::')) ? eachOf(a, items) : { t: 'maybe', sub: x.t };
    } else { x = member(c); a = op === '=' ? { t: 'eq', a: a, b: x } : op === '<>' || op === '!=' ? { t: 'not', a: { t: 'eq', a: a, b: x } } : { t: 'order', a: a, b: x }; }
  }
  return a;
}
function bracket(c) { // [a, b, c] as expressions
  c.need('['); var out = []; if (c.eat(']')) return null; do out.push(expr(c)); while (c.eat(',')); c.need(']'); return out;
}
function member(c) {
  var a = operators(c), no = false, r, items;
  for (;;) {
    no = false; if (c.is('not in') || c.is('not like') || c.is('not ilike') || c.is('not between') || c.is('not similar')) { c.i++; no = true; }
    if (c.eat('in')) {
      var g = new Cur(c.group()); if (g.is('select') || g.is('with') || g.is('values')) r = { t: 'maybe', sub: g.t };
      else { items = [expr(g)]; while (g.eat(',')) items.push(expr(g)); g.done(); r = eachOf(a, items); }
    } else if (c.any(['like', 'ilike', 'similar to'])) { if (c.any(['any', 'all', 'some'])) c.group(); else operators(c); if (c.eat('escape')) operators(c); r = { t: 'maybe' }; }
    else if (c.eat('between')) { c.eat('symmetric'); operators(c); c.need('and'); operators(c); r = { t: 'maybe' }; }
    else return a;
    a = no ? { t: 'not', a: r } : r;
  }
}
function operators(c) {
  var a = cast(c), op;
  for (;;) {
    if (c.at().k === 'op' && !has(COMPARES, c.at().v)) {
      op = c.at().v; c.i++; if (c.any(['any', 'all', 'some'])) { c.group(); a = { t: 'maybe' }; continue; }
      a = { t: 'op', op: op, a: a, b: cast(c) };
    } else if (c.eat('at time zone')) { cast(c); a = UNKNOWN; }
    else if (c.eat('collate')) c.qname(); else return a;
  }
}
function cast(c) {
  if (c.at().k === 'op' && /^[-+~!@|\/]+$/.test(c.at().v)) { c.i++; cast(c); return UNKNOWN; }
  var a = primary(c);
  for (;;) {
    if (c.eat('::')) a = { t: 'cast', a: a, ty: typeOf(c).ty };
    else if (c.is('[')) { c.i++; for (var d = 1; d && !c.end(); c.i++) { if (c.is('[')) d++; else if (c.is(']')) d--; } a = UNKNOWN; }
    else if (c.is('.')) { c.i++; c.i++; a = UNKNOWN; }
    else return a;
  }
}
function query(toks) { // (select auth.uid()) is the same as auth.uid(); a lookup in a table is not judged
  var c = new Cur(toks), a;
  if (c.eat('select')) try { a = expr(c); if (c.eat('as') || c.at().k === 'id' && !c.is('from') && !c.is('where')) c.name(); if (c.end()) return a; } catch (e) { if (!(e instanceof Stop)) throw e; }
  return { t: 'unk', sub: toks };
}
function primary(c) {
  var x = c.at(), g, a, b, n, args;
  if (x.k === 'end') throw new Stop('A rule stops in the middle.');
  if (x.k === 'str') { c.i++; return { t: 'lit', v: x.s }; }
  if (x.k === 'num') { c.i++; return { t: 'num', v: Number(x.v.replace(/_/g, '')) }; }
  if (c.is('(')) {
    g = new Cur(c.group()); if (g.is('select') || g.is('with') || g.is('values')) return query(g.t);
    a = expr(g); if (g.is(',')) { while (g.eat(',')) expr(g); a = UNKNOWN; } g.done(); return a;
  }
  if (x.k !== 'id') throw new Stop('We do not know the sign “' + (x.v || '?') + '” in this place of a rule.');
  if (!x.q) {
    if (c.eat('true')) return { t: 'bool', v: 1 }; if (c.eat('false')) return { t: 'bool', v: 2 }; if (c.eat('null')) return { t: 'nul' };
    if (c.eat('exists')) { g = c.group(); return { t: 'maybe', sure: true, sub: g }; }
    if (c.eat('case')) {
      b = { t: 'case', on: null, w: [], e: { t: 'nul' } }; if (!c.is('when')) b.on = expr(c);
      while (c.eat('when')) { a = expr(c); c.need('then'); b.w.push([b.on ? { t: 'eq', a: b.on, b: a } : a, expr(c)]); }
      if (c.eat('else')) b.e = expr(c); c.need('end'); return b;
    }
    if (c.is('cast (')) { c.i++; g = new Cur(c.group()); a = expr(g); g.need('as'); b = typeOf(g); g.done(); return { t: 'cast', a: a, ty: b.ty }; }
    if (c.eat('array')) { if (c.is('[')) bracket(c); else c.group(); return UNKNOWN; }
    if (c.any(['current_user', 'current_role', 'user'])) return { t: 'who' };
    if (c.any(['session_user', 'current_date', 'current_timestamp', 'current_time', 'localtime', 'localtimestamp'])) { if (c.is('(')) c.group(); return UNKNOWN; }
    if (c.eat('row')) { c.group(); return UNKNOWN; }
  }
  n = c.qname();
  if (c.is('(')) {
    g = c.group(); if (c.is('filter (') || c.is('over (')) { c.i++; c.group(); }
    n = n.join('.'); a = { t: 'call', f: n, args: [], toks: g };
    if (n === 'coalesce') { args = commas(g); a.args = args.map(function (y) { var z = new Cur(y), e = expr(z); z.done(); return e; }); }
    return a;
  }
  if (c.at().k === 'str') { c.i++; return UNKNOWN; } // interval '1 day'
  return { t: 'col', p: n, n: n[n.length - 1] };
}
function walk(e, f) { if (!e) return; f(e); ['a', 'b', 'on', 'e'].forEach(function (k) { if (e[k] && e[k].t) walk(e[k], f); }); (e.w || []).forEach(function (x) { walk(x[0], f); walk(x[1], f); }); (e.args || []).forEach(function (x) { walk(x, f); }); }
function bare(e) { while (e.t === 'cast') e = e.a; return e; }
function isUser(e) { e = bare(e); return e.t === 'call' && e.f === 'auth.uid' || e.t === 'op' && e.op === '->>' && e.a.t === 'call' && e.a.f === 'auth.jwt' && e.b.t === 'lit' && e.b.v === 'sub'; }

/* What a rule can answer for one visitor and one row. A yes/no is a set of answers that are possible: 1 true, 2 false,
   4 null. A person is A or B. Everything that we cannot know stays open, so an answer is firm only when nothing is open. */
function not3(m) { return (m & 1 ? 2 : 0) | (m & 2 ? 1 : 0) | (m & 4); }
function pairs(a, b, f) { var r = 0; [1, 2, 4].forEach(function (x) { if (a & x) [1, 2, 4].forEach(function (y) { if (b & y) r |= f(x, y); }); }); return r; }
function andM(a, b) { return pairs(a, b, function (x, y) { return x === 2 || y === 2 ? 2 : x === 4 || y === 4 ? 4 : 1; }); }
function orM(a, b) { return pairs(a, b, function (x, y) { return x === 1 || y === 1 ? 1 : x === 4 || y === 4 ? 4 : 2; }); }
function mask(v) { return v.m || (v.nul ? 4 : 7); }
function open(v) { return v.m ? (v.m & 4) > 0 : v.nul || (v.u && !v.nn); } // can it be null?
function equal(a, b, same) {
  if (a.nul || b.nul) return 4;
  if (a.m || b.m) { if (a.m === 1) return mask(b); if (b.m === 1) return mask(a); if (a.m === 2) return not3(mask(b)); if (b.m === 2) return not3(mask(a)); return 7; }
  var n = open(a) || open(b) ? 4 : 0;
  if (same) return 1 | n;
  if (a.p && b.p) return a.p === b.p ? 1 : 2;
  if ((a.p && b.not) || (b.p && a.not)) return 2 | n;
  if (a.c !== undefined && b.c !== undefined) return a.c === b.c ? 1 : typeof a.c === typeof b.c ? 2 : 3;
  return 3 | n;
}
function either(a, b) { if (a.m || b.m) return { m: mask(a) | mask(b), ty: 'bool' }; if (a.p && a.p === b.p || a.nul && b.nul) return a; return { u: 1, nn: !open(a) && !open(b), ty: a.ty || b.ty }; }
function value(e, env) {
  var a, b, r;
  switch (e.t) {
    case 'bool': return { m: e.v, ty: 'bool' };
    case 'nul': return { nul: 1 };
    case 'lit': return { c: e.v };
    case 'num': return { c: e.v, ty: 'num' };
    case 'who': return { c: env.role, ty: 'text' };
    case 'maybe': return { m: e.sure ? 3 : 7, ty: 'bool' };
    case 'col': return env.row(e.n);
    case 'not': return { m: not3(mask(value(e.a, env))), ty: 'bool' };
    case 'and': return { m: andM(mask(value(e.a, env)), mask(value(e.b, env))), ty: 'bool' };
    case 'or': return { m: orM(mask(value(e.a, env)), mask(value(e.b, env))), ty: 'bool' };
    case 'null?': a = value(e.a, env); if (a.m || e.bool) { a = mask(a); return { m: (a & 4 ? 1 : 0) | (a & 3 ? 2 : 0), ty: 'bool' }; } return { m: a.nul ? 1 : open(a) ? 3 : 2, ty: 'bool' };
    case 'is': a = mask(value(e.a, env)); return { m: (a & e.v ? 1 : 0) | (a & ~e.v ? 2 : 0), ty: 'bool' };
    case 'eq': case 'same':
      a = value(e.a, env); b = value(e.b, env);
      if (a.ty && b.ty && a.ty !== b.ty && env.clash) env.clash(e, a.ty, b.ty);
      r = equal(a, b, e.a.t === 'col' && e.b.t === 'col' && e.a.n === e.b.n);
      if (e.t === 'same') r = a.nul && b.nul ? 1 : a.nul ? (open(b) ? 3 : 2) : b.nul ? (open(a) ? 3 : 2) : (r & 3) | (r & 4 ? 3 : 0);
      return { m: r, ty: 'bool' };
    case 'order': a = value(e.a, env); b = value(e.b, env); return { m: a.nul || b.nul ? 4 : 7, ty: 'bool' };
    case 'cast': a = value(e.a, env); r = {}; Object.keys(a).forEach(function (k) { r[k] = a[k]; }); if (e.ty === 'bool' && !a.m && !a.nul) return { m: 7, ty: 'bool' }; if (a.m && e.ty !== 'bool') return { u: 1, ty: e.ty }; r.ty = e.ty; return r;
    case 'case': r = null; b = 1; // b: can we still get this far?
      e.w.forEach(function (w) { a = mask(value(w[0], env)); if (!b) return; if (a & 1) { var v = value(w[1], env); r = r ? either(r, v) : v; } if (a === 1) b = 0; });
      if (b) { a = value(e.e, env); r = r ? either(r, a) : a; } return r;
    case 'op': if (isUser(e)) { a = env.uid; return a.nul ? a : { p: a.p, ty: 'text' }; }
      if (e.op === '->>' && e.a.t === 'call' && e.a.f === 'auth.jwt' && e.b.t === 'lit' && e.b.v === 'role') return { c: env.role, ty: 'text' };
      return { u: 1 };
    case 'call':
      if (e.f === 'auth.uid') return env.uid;
      if (e.f === 'auth.role') return { c: env.role, ty: 'text' };
      if (e.f === 'coalesce') { // the first one that is not null
        r = null; e.args.some(function (y) { a = value(y, env); if (a.nul) return false; r = !r ? a : r.m || a.m ? { m: (mask(r) & 3) | mask(a), ty: 'bool' } : { u: 1, nn: !open(a), ty: r.ty || a.ty }; return !open(a); });
        return r || { nul: 1 };
      }
      return { u: 1 };
  }
  return { u: 1 };
}

/* ========== 3. statements -> tables, policies, grants ========== */
function newTable(m, k, created) {
  var t = m.tables[k.key] = { key: k.key, schema: k.schema, name: k.name, sql: k.sql, cols: dict(), created: created, loose: !created, rls: null, policies: [], acl: rights(m, k.schema, created), trig: dict(), all: m.tables };
  if (k.schema === 'storage' && !created) t.rls = true;
  m.order.push(k.key); return t;
}
/* The rights of the API roles on a new table. On "public" we read them as given (1); newer Supabase projects give none, and the page says so. */
function rights(m, schema, created) {
  var a = {}; API.concat('public').forEach(function (r) { a[r] = {}; CMDS.forEach(function (c) {
    var own = m.later[schema] && m.later[schema][r + c], all = m.later['*'] && m.later['*'][r + c];
    a[r][c] = own !== undefined ? own : all ? 1 : r === 'public' ? 0 : schema === 'public' ? 1 : schema === 'storage' ? 1 : created ? 0 : '?'; }); });
  a.assumed = schema === 'public' && !(m.later.public); a.given = {}; CMDS.forEach(function (c) { if (m.later[schema] && (m.later[schema]['given' + c] || a['public'][c])) a.given[c] = true; }); return a;
}
function touch(m, k) { return m.tables[k.key] || newTable(m, k, false); }
function column(t, toks) {
  var c = new Cur(toks), n = c.name(), ty = typeOf(c), r = c.rest(), i, ref = null, x = new Cur(r);
  for (i = 0; i < r.length; i++) { x.i = i; if (x.eat('references')) { ref = x.rel().key; break; } }
  t.cols[n] = { type: ty.name, ty: ty.ty, ref: ref, user: ref === 'auth.users', dflt: holds(r, 'default') && holds(r, 'auth . uid'), needed: holds(r, 'not null') || holds(r, 'primary key') };
}
function constraint(t, toks) {
  var c = new Cur(toks); if (c.eat('constraint')) c.name();
  if (c.eat('foreign key')) { var g = commas(c.group()); c.need('references'); var ref = c.rel().key; if (g.length === 1) { var k = new Cur(g[0]).name(); if (t.cols[k]) { t.cols[k].ref = ref; t.cols[k].user = ref === 'auth.users'; } } }
  else if (c.eat('primary key') && c.is('(')) commas(c.group()).forEach(function (g) { var k = new Cur(g).name(); if (t.cols[k]) t.cols[k].needed = true; });
}
function copyCols(m, t, key) { var o = m.tables[key]; if (!o || o.loose) { t.loose = true; return; } Object.keys(o.cols).forEach(function (k) { var c = o.cols[k]; t.cols[k] = { type: c.type, ty: c.ty, ref: c.ref, user: c.user, dflt: c.dflt, needed: c.needed }; }); }
function createTable(m, c) {
  var maybe = c.eat('if not exists'), k = c.rel(), t;
  if (m.tables[k.key] && m.tables[k.key].created) { if (maybe) return; throw new Stop('The table is made twice, and Postgres stops at the second time.', k.key); }
  if (m.views[k.key]) throw new Stop('A view has this name already.');
  t = m.tables[k.key]; if (t) { t.created = true; t.loose = false; t.acl = rights(m, k.schema, true); } else t = newTable(m, k, true);
  if (c.eat('partition of')) { t.part = c.rel(); copyCols(m, t, t.part.key); c.rest(); return; }
  if (c.is('of')) throw new Stop('We do not read a table that is made from a type.');
  if (c.is('(')) commas(c.group()).forEach(function (d) {
    var x = new Cur(d); if (!d.length) return;
    if (x.eat('like')) copyCols(m, t, x.rel().key);
    else if (x.any(['constraint', 'primary key', 'foreign key', 'unique', 'check', 'exclude'])) constraint(t, d);
    else if (d.length === 1) t.loose = true; else column(t, d);
  });
  while (!c.end()) {
    if (c.eat('as')) { t.loose = true; t.copy = true; if (!knownCalls(c.t)) throw new Stop('The query calls a function that we do not know.'); c.rest(); }
    else if (c.eat('inherits')) commas(c.group()).forEach(function (g) { var own = t.cols; t.cols = dict(); copyCols(m, t, new Cur(g).rel().key); Object.keys(own).forEach(function (x) { t.cols[x] = own[x]; }); });
    else if (c.eat('partition by')) { c.name(); c.group(); } else if (c.eat('with')) { if (c.is('(')) c.group(); else { c.eat('no'); c.need('data'); } } else if (c.eat('without oids')) continue; else if (c.any(['using', 'tablespace'])) c.name(); else c.done();
  }
}
function uses(p, col) { var hit = false; [p.using, p.check].forEach(function (e) { walk(e, function (x) { if (x.t === 'col' && x.n === col) hit = true; if (x.toks && x.toks.some(function (y) { return y.v === col; })) hit = true; if (x.sub && x.sub.some(function (y) { return y.v === col; })) hit = true; }); }); return hit; }
function alterTable(m, c) {
  c.eat('if exists'); c.eat('only'); var k = c.rel(), t, x, n, from; c.eat('*');
  if (m.views[k.key]) { if (c.eat('owner to')) return owner(c); throw new Stop('This changes a view.', null); }
  t = touch(m, k);
  if (c.eat('rename to')) { move(m, t, { schema: t.schema, name: c.name() }); return c.done(); }
  if (c.eat('set schema')) { move(m, t, { schema: c.name(), name: t.name }); return c.done(); }
  if (c.eat('rename constraint')) return;
  if (c.eat('rename')) {
    c.eat('column'); from = c.name(); c.need('to'); x = c.name(); c.done(); if (t.cols[from]) { t.cols[x] = t.cols[from]; delete t.cols[from]; }
    t.policies.forEach(function (p) { [p.using, p.check].forEach(function (e) { walk(e, function (y) { if (y.t === 'col' && y.n === from) y.n = x; }); }); }); return;
  }
  if (c.eat('attach partition')) { x = touch(m, c.rel()); x.part = k; return; }
  if (c.eat('detach partition')) return;
  commas(c.rest()).forEach(function (d) {
    var a = new Cur(d), miss;
    if (a.eat('enable row level security')) { t.rls = true; return a.done(); }
    if (a.eat('disable row level security')) { t.rls = false; return a.done(); }
    if (a.eat('force row level security') || a.eat('no force row level security')) return a.done();
    if ((a.eat('enable') || a.eat('disable')) && (a.eat('always') || a.eat('replica') || true) && a.eat('trigger')) return;
    if (a.eat('add')) {
      if (a.is('constraint') || a.is('primary key') || a.is('foreign key') || a.is('unique') || a.is('check') || a.is('exclude')) return constraint(t, a.rest());
      a.eat('column'); miss = a.eat('if not exists'); d = a.rest(); if (miss && d[0] && t.cols[d[0].v]) return; return column(t, d);
    }
    if (a.eat('drop constraint')) return;
    if (a.eat('drop')) {
      a.eat('column'); a.eat('if exists'); n = a.name();
      if (m.order.some(function (o) { return m.tables[o].policies.some(function (p) { return (o === t.key || a.is('cascade')) && uses(p, n); }); })) throw new Stop('A policy uses this column. Postgres refuses the line, or drops the policy with it.', a.is('cascade') ? 'all' : t.key);
      delete t.cols[n]; return;
    }
    if (a.eat('alter')) {
      a.eat('column'); n = a.name(); x = t.cols[n];
      if (a.eat('type') || a.eat('set data type')) { d = typeOf(a); if (x) { x.type = d.name; x.ty = d.ty; } }
      else if (a.eat('set default')) { if (x) x.dflt = holds(d, 'auth . uid'); } else if (a.eat('set not null')) { if (x) x.needed = true; } else if (a.eat('drop not null')) { if (x) x.needed = false; } else if (a.eat('drop default')) { if (x) x.dflt = false; }
      else if (!a.any(['set', 'reset', 'add generated', 'drop identity', 'drop expression', 'restart'])) throw new Stop('We do not know this change of a column.', t.key);
      return;
    }
    if (a.eat('owner to')) return owner(a);
    if (a.any(['set (', 'reset (', 'set tablespace', 'set logged', 'set unlogged', 'replica identity', 'validate constraint', 'cluster on', 'set without', 'inherit', 'no inherit'])) return;
    throw new Stop('We do not know this change of a table.', t.key);
  });
}
function owner(c) { if (/^(anon|authenticated|public|authenticator|current_user|session_user|current_role)$/.test(c.at().v)) throw new Stop('The owner of a table goes past its policies, and here an API role can become the owner.'); }
function move(m, t, to) {
  var k = keyOf([to.schema, to.name]), i = m.order.indexOf(t.key); if (m.tables[k.key] && m.tables[k.key].created) throw new Stop('A table has this name already.');
  if (m.tables[k.key]) { m.order.splice(m.order.indexOf(k.key), 1); i = m.order.indexOf(t.key); }
  delete m.tables[t.key]; m.tables[k.key] = t; m.order[i] = k.key; t.was = (t.was || []).concat(t.key); t.key = k.key; t.name = k.name; t.schema = k.schema; t.sql = k.sql;
}
function rule(m, toks) { // the expression of a policy, or "we cannot read it", which is open for everybody
  try { var c = new Cur(toks), e = expr(c); c.done(); return e; } catch (x) { if (!(x instanceof Stop)) throw x; m.late = new Stop('We could not read the rule in this policy, so its answers are “Depends”. ' + x.why, null); return { t: 'unk', sub: toks }; }
}
function policy(m, c, verb) {
  var maybe = verb === 'drop' && c.eat('if exists'), name = c.name(), t, p, x, hadCmd; c.need('on'); t = touch(m, c.rel());
  p = t.policies.filter(function (y) { return y.name === name; })[0];
  if (verb === 'drop') { c.any(['cascade', 'restrict']); c.done(); if (!p && t.created && !maybe) throw new Stop('There is no policy with this name here, so Postgres stops.', t.key); t.policies = t.policies.filter(function (y) { return y !== p; }); return; }
  if (verb === 'create' && p) throw new Stop('The table has a policy with this name already, so Postgres stops here.', t.key);
  if (verb === 'alter') {
    if (!p) throw new Stop(t.created ? 'There is no policy with this name here, so Postgres stops.' : 'This changes a policy that is not in your SQL.', t.key);
    if (c.eat('rename to')) { x = c.name(); c.done(); p.name = x; return; }
  } else p = { name: name, kind: 'permissive', cmd: 'all', roles: ['public'], using: null, check: null };
  if (verb === 'create') {
    if (c.eat('as')) p.kind = c.any(['permissive', 'restrictive']) || c.need('permissive');
    if (c.eat('for')) p.cmd = c.any(['all'].concat(CMDS)) || c.need('all');
  }
  if (c.eat('to')) { p.roles = []; do { x = c.at(); if (x.k !== 'id') throw new Stop('We expected a role here.'); c.i++; p.roles.push(x.v); } while (c.eat(',')); }
  if (c.is('using (')) { c.i++; p.using = rule(m, c.group()); }
  if (c.is('with check (')) { c.i += 2; p.check = rule(m, c.group()); }
  c.done(); if (verb === 'create') t.policies.push(p);
  [p.using, p.check].forEach(function (e) { lookups(m, e, t.key); });
}
function tablesIn(toks) { var out = [], c = new Cur(toks); for (c.i = 0; c.i < toks.length; ) { if (c.eat('from') || c.eat('join')) { c.eat('only'); try { do { if (c.is('(') || c.is('lateral')) break; out.push(c.rel().key); } while (c.eat(',')); } catch (e) { if (!(e instanceof Stop)) throw e; } } else c.i++; } return out; }
function lookups(m, e, from) { walk(e, function (x) { (x.sub ? tablesIn(x.sub) : []).forEach(function (k) { if (k !== from) m.asked[k] = from || true; }); }); }

/* grants */
function roleList(c) { var out = [], x; do { c.eat('group'); x = c.at(); if (x.k !== 'id') throw new Stop('We expected a role here.'); c.i++; out.push(x.v); } while (c.eat(',')); return out; }
function verbs(toks) { // [{v: 'select', part: true when it names columns}]
  var out = []; commas(toks).forEach(function (g) { var c = new Cur(g), w = c.at().v; c.i++; if (w === 'all') c.eat('privileges'); else if (w === 'alter' && c.eat('system')) w = 'other'; var part = c.is('('); if (part) c.group(); c.done(); (w === 'all' ? CMDS : [w]).forEach(function (v) { out.push({ v: v, part: part, all: w === 'all' }); }); }); return out;
}
function until(c, word1) { var a = c.i, d = 0; for (; c.i < c.t.length; c.i++) { if (c.is('(')) d++; else if (c.is(')')) d--; else if (!d && c.is(word1)) { var r = c.t.slice(a, c.i); c.i++; return r; } } c.i = a; return null; }
function setRights(acl, roles, vs, give) {
  roles.forEach(function (r) { if (!acl[r]) return; vs.forEach(function (v) { if (CMDS.indexOf(v.v) < 0) return; if (v.part) { if (give && acl[r][v.v] === 0) acl[r][v.v] = '?'; } else { acl[r][v.v] = give ? 1 : 0; if (r !== 'anon') acl.given[v.v] = give; } }); acl.said = true; if (!give && r !== 'public' && vs.some(function (v) { return !v.part; })) acl.taken = true; });
}
function grant(m, c, give) {
  if (!give && c.eat('grant option for')) return;
  var what = until(c, 'on'), vs, roles, list, k; if (!what) throw new Stop('This gives one role the rights of another role.');
  vs = verbs(what); var word2 = give ? 'to' : 'from', objects = until(c, word2); if (!objects) throw new Stop('We expected “' + word2 + '” here.');
  roles = roleList(c); c.any(['with grant option', 'cascade', 'restrict']); if (c.eat('granted by')) c.i++; c.any(['cascade', 'restrict']); c.done();
  c = new Cur(objects);
  if (c.eat('all tables in schema')) { list = roleList(c); c.done(); m.order.forEach(function (x) { if (list.indexOf(m.tables[x].schema) >= 0) setRights(m.tables[x].acl, roles, vs, give); }); Object.keys(m.views).forEach(function (x) { if (list.indexOf(m.views[x].schema) >= 0) setRights(m.views[x].acl, roles, vs, give); }); return; }
  if (c.eat('schema')) { roleList(c).forEach(function (s) { var u = usage(m, s); vs.forEach(function (v) { if (v.v === 'usage' || v.all) roles.forEach(function (r) { if (u[r] !== undefined) u[r] = give ? 1 : 0; }); }); }); return; }
  if ((k = c.any(['all functions in schema', 'all routines in schema']))) { list = roleList(c); Object.keys(m.funcs).forEach(function (x) { if (list.indexOf(m.funcs[x].schema) >= 0) roles.forEach(function (r) { m.funcs[x].acl[r] = give ? 1 : 0; }); }); return; }
  if (c.any(['function', 'routine', 'procedure'])) { do { k = c.rel(); if (c.is('(')) c.group(); if (m.funcs[k.key]) roles.forEach(function (r) { m.funcs[k.key].acl[r] = give ? 1 : 0; }); } while (c.eat(',')); return c.done(); }
  if (c.any(['sequence', 'all sequences', 'all procedures', 'type', 'domain', 'database', 'language', 'foreign', 'large object', 'parameter', 'tablespace'])) return;
  c.eat('table'); do { k = c.rel(); setRights((m.views[k.key] || touch(m, k)).acl, roles, vs, give); } while (c.eat(',')); c.done();
}
function usage(m, s) { if (!m.usage[s]) { var v = s === 'public' || s === 'storage' || s === 'auth' ? 1 : m.schemas[s] ? 0 : '?'; m.usage[s] = { anon: v, authenticated: v, 'public': s === 'public' ? 1 : 0 }; } return m.usage[s]; }
function defaults(m, c) {
  var mine = true, list = ['*'], give, vs, kind, roles;
  if (c.eat('for role') || c.eat('for user')) mine = roleList(c).some(function (r) { return /^(postgres|current_user|session_user|current_role)$/.test(r); });
  if (c.eat('in schema')) list = roleList(c);
  give = c.eat('grant'); if (!give) { c.need('revoke'); if (c.eat('grant option for')) return; }
  vs = verbs(until(c, 'on') || []); kind = c.name(); c.need(give ? 'to' : 'from'); roles = roleList(c); c.any(['with grant option', 'cascade', 'restrict']); c.done();
  if (kind !== 'tables' || !mine) return;
  list.forEach(function (s) { var l = m.later[s] || (m.later[s] = {}); if (s === 'public' && l.anonselect === undefined) API.forEach(function (r) { CMDS.forEach(function (v) { l[r + v] = 1; }); }); vs.forEach(function (v) { roles.forEach(function (r) { if (s !== '*' || give) l[r + v.v] = give ? 1 : 0; if (r === 'authenticated') l['given' + v.v] = give; }); }); });
}

/* views, functions, triggers */
function view(m, c, st, stored) {
  c.eat('if not exists'); var k = c.rel(), v = { key: k.key, schema: k.schema, sql: k.sql, st: st, stored: stored, invoker: false, acl: rights(m, k.schema, true) }, old = m.views[k.key];
  if (m.tables[k.key]) throw new Stop('A table has this name already.');
  if (old) v.acl = old.acl; if (c.is('(')) c.group(); if (c.is('using') && stored) { c.i++; c.name(); }
  if (c.eat('with')) options(v, c.group()); if (c.eat('tablespace')) c.name(); c.need('as'); if (!knownCalls(c.t)) v.calls = true; m.views[k.key] = v;
}
function options(v, toks) { commas(toks).forEach(function (g) { var c = new Cur(g), x; if (c.eat('security_invoker')) { if (c.end()) { v.invoker = true; return; } c.need('='); x = c.at(); v.invoker = /^(true|on|yes|1)$/i.test(x.k === 'str' ? x.s : x.v); } }); }
function func(m, c) {
  var k = c.rel(), toks, body = null, i; c.group(); toks = c.rest();
  if (/^(auth|storage|pg_catalog|extensions|information_schema)$/.test(k.schema)) throw new Stop('This changes a function that the rules rely on.');
  for (i = toks.length - 1; i > 0; i--) if (toks[i].k === 'str' && toks[i - 1].v === 'as') { body = toks[i].s; break; }
  var f = m.funcs[k.key];
  f = m.funcs[k.key] = { key: k.key, schema: k.schema, sql: k.sql, definer: holds(toks, 'security definer') || !!(f && f.definer), trigger: holds(toks, 'returns trigger') || holds(toks, 'returns event_trigger'), body: body, acl: f ? f.acl : { anon: 1, authenticated: 1, 'public': 1 } };
  return f;
}
function split1(s) { var out = [], w, i = 0; while ((w = word(s, i)).k !== 'end' && w.k !== 'bad') { out.push(w); i = w.b; } return out; }
/* Two kinds of trigger function are easy to read in full: one that only sets a time, and one that only adds a row from the new one. */
function bodyOf(f) {
  if (!f || !f.trigger || f.body == null) return null;
  var c = new Cur(split1(f.body)), sets = [], x, i; if (!c.eat('begin')) return null;
  try {
    for (;;) {
      if (c.eat('return new ;') || c.eat('return null ;')) { c.need('end'); c.eat(';'); return c.end() ? { sets: sets } : null; }
      if (c.eat('new .')) { x = c.name(); if (!c.eat(':=')) c.need('='); if (!c.any(['now ( ) ;', 'current_timestamp ;', 'clock_timestamp ( ) ;', 'statement_timestamp ( ) ;'])) { c.need('timezone ('); if (c.at().k !== 'str') return null; c.i++; c.need(', now ( ) ) ;'); } sets.push(x); continue; }
      c.need('insert into'); c.rel(); c.group(); c.need('values'); x = c.group();
      for (i = 0; i < x.length; i++) if (x[i].k === 'id' && x[i + 1] && x[i + 1].v === '(' && !/^(coalesce|now|split_part|lower|trim|nullif|concat|gen_random_uuid)$/.test(x[i].v) || x[i].v === 'select') return null;
      if (c.eat('on conflict')) { if (c.is('(')) c.group(); c.need('do nothing'); } c.need(';');
    }
  } catch (e) { if (e instanceof Stop) return null; throw e; }
}
function trigger(m, c, st) {
  c.name(); var time = c.any(['before', 'after', 'instead of']), ev = [], k; if (!time) c.need('before');
  do { k = c.any(['insert', 'update', 'delete', 'truncate']); if (!k) c.need('insert'); ev.push(k); if (k === 'update' && c.eat('of')) do c.name(); while (c.eat(',')); } while (c.eat('or'));
  c.need('on'); k = c.rel(); while (!c.end() && !c.is('execute function') && !c.is('execute procedure')) c.i++; if (c.end()) c.need('execute function'); c.i += 2;
  m.trigs.push({ st: st, on: k.key, ev: ev, f: c.rel().key, args: c.group() }); c.done();
}
/* Calls to functions of the project can do anything, also change policies. */
var HARMLESS = /^(in|values|as|exists|and|or|not|on|using|from|where|select|any|all|some|over|filter|then|else|when|by|into|conflict|key|with|returning|join|interval|between|like|union|except|intersect|count|sum|min|max|avg|now|coalesce|nullif|greatest|least|lower|upper|length|trim|substr|substring|left|right|split_part|replace|concat|concat_ws|format|md5|random|round|floor|ceil|abs|array_agg|string_agg|json_agg|jsonb_agg|json_build_object|jsonb_build_object|to_json|to_jsonb|row_to_json|jsonb_array_elements|jsonb_array_elements_text|unnest|generate_series|date_trunc|date_part|extract|to_char|to_timestamp|make_interval|age|gen_random_uuid|uuid_generate_v4|row_number|rank|dense_rank|lag|lead|first_value|last_value|bool_or|bool_and|cast|row|array|uid|role|jwt|crypt|gen_salt|encode|decode|digest|varchar|char|numeric|decimal|timestamp|timestamptz|regexp_replace|array_length|cardinality|percentile_cont|within|group|setval|nextval|pg_get_serial_sequence|current_setting|to_tsvector|to_tsquery|similarity|foldername|filename|extension)$/;
function knownCalls(toks) { return toks.every(function (x, i) { var n = toks[i + 1]; if (x.k !== 'id' || !n || n.v !== '(' || n.k !== 'p') return true; var p = toks[i - 1]; return HARMLESS.test(x.v) || p && (p.v === 'into' || p.v === 'as' || p.v === 'with' || p.v === ',' && toks[0].v === 'with') || i > 2 && p.v === '.' && toks[i - 3] && toks[i - 3].v === 'into'; }); }

function cascades(m, toks) { // does a policy of another table use what goes? A table, view or function is found by its name; for the rest we cannot tell.
  var kind = toks[1].v, names = toks.slice(2).filter(function (x) { return x.k === 'id'; }).map(function (x) { return x.v; });
  return m.order.some(function (o) { return m.tables[o].policies.some(function (p) {
    if (!/^(table|function|view|materialized)$/.test(kind)) return true;
    if (kind === 'table' && names.indexOf(m.tables[o].name) >= 0) return false;
    var hit = false; [p.using, p.check].forEach(function (e) { walk(e, function (x) { if (x.t === 'call' && x.f.split('.').some(function (n) { return names.indexOf(n) >= 0; }) || (x.sub || x.toks || []).some(function (y) { return y.k === 'id' && y.v !== 'public' && names.indexOf(y.v) >= 0; })) hit = true; }); }); return hit;
  }); });
}
function read(m, st) {
  var c = new Cur(st.toks), w, x;
  if (st.bad) throw new Stop(st.bad + ' The rest of the paste is inside it.');
  if (st.toks.some(function (y) { return y.k === 'odd'; })) throw new Stop('We do not read names or texts in the form U&.');
  if (c.eat('create')) {
    x = c.eat('or replace');
    if (c.eat('policy')) return policy(m, c, 'create');
    c.any(['global', 'local']); if (c.eat('temp') || c.eat('temporary')) throw new Stop('We do not read temporary tables and views. A temporary name hides the real one.');
    if (c.eat('unlogged table') || c.eat('table')) return createTable(m, c);
    if (c.eat('view') || c.eat('recursive view')) return view(m, c, st, false);
    if (c.eat('materialized view')) return view(m, c, st, true);
    if (c.eat('function') || c.eat('procedure')) { w = func(m, c); w.st = st; return; }
    if (c.eat('trigger') || c.eat('constraint trigger')) return trigger(m, c, st);
    if (c.eat('schema')) { x = c.eat('if not exists'); if (!c.is('authorization')) { w = c.name(); if (!m.usage[w]) m.schemas[w] = true; } if (c.eat('authorization')) owner(c); else c.done(); return; }
    if (c.any(['index', 'unique index', 'type', 'domain', 'sequence', 'extension', 'collation', 'statistics', 'publication', 'text search'])) return;
    throw new Stop('We do not read this kind of statement.');
  }
  if (c.eat('alter')) {
    if (c.eat('policy')) return policy(m, c, 'alter'); if (c.eat('table')) return alterTable(m, c); if (c.eat('default privileges')) return defaults(m, c);
    if (c.eat('view') || c.eat('materialized view')) {
      c.eat('if exists'); x = m.views[c.rel().key]; if (c.eat('owner to')) return owner(c); if (!x) throw new Stop('This changes a view that is not in your SQL.', null);
      if (c.eat('set (')) { c.i--; return options(x, c.group()); } if (c.eat('alter')) return; throw new Stop('This changes a view.', null);
    }
    if (c.any(['sequence', 'type', 'domain', 'index', 'extension', 'publication', 'collation', 'statistics', 'text search'])) return;
    if (c.any(['function', 'procedure', 'routine', 'schema', 'aggregate', 'trigger', 'database'])) { if (until(c, 'owner')) { c.need('to'); return owner(c); } }
    throw new Stop('We do not read this kind of statement.');
  }
  if (c.eat('drop')) {
    if (c.eat('policy')) return policy(m, c, 'drop');
    if (holds(st.toks, 'cascade') && cascades(m, st.toks)) throw new Stop('“cascade” also drops the policies that use this. We cannot see which ones.');
    if ((w = c.any(['table', 'materialized view', 'view']))) { c.eat('if exists'); do { x = c.rel().key; if (w === 'table') { if (m.tables[x]) { delete m.tables[x]; m.order.splice(m.order.indexOf(x), 1); } } else delete m.views[x]; } while (c.eat(',')); c.any(['cascade', 'restrict']); return c.done(); }
    if (c.eat('function') || c.eat('procedure') || c.eat('routine')) { c.eat('if exists'); do { x = c.rel().key; if (c.is('(')) c.group(); delete m.funcs[x]; } while (c.eat(',')); c.any(['cascade', 'restrict']); return c.done(); }
    if (c.eat('trigger')) { c.eat('if exists'); w = c.name(); c.need('on'); x = c.rel().key; m.trigs = m.trigs.filter(function (t) { return !(t.on === x && new Cur(t.st.toks).t.some(function (y) { return y.v === w; })); }); return; }
    if (c.any(['index', 'type', 'domain', 'sequence', 'extension', 'publication', 'schema', 'statistics', 'collation'])) return;
    throw new Stop('We do not read this kind of statement.');
  }
  if (c.eat('grant')) return grant(m, c, true);
  if (c.eat('revoke')) return grant(m, c, false);
  if (c.eat('set')) {
    c.any(['session', 'local']); if (c.any(['role', 'authorization', 'schema'])) throw new Stop('This changes who runs the rest of the SQL, or where its tables are.');
    if (c.eat('search_path')) { if (!c.eat('to')) c.need('='); x = c.rest().filter(function (y) { return y.v !== ',' && y.v !== '$user' && y.s !== '$user'; })[0]; x = x && (x.k === 'str' ? x.s : x.v); if (x && !/^\s*(public|default)\b/.test(x)) throw new Stop('Names without a schema now mean tables in “' + x + '”.'); }
    return;
  }
  if (c.is('select') || c.is('with') || c.is('insert') || c.is('update') || c.is('delete') || c.is('values') || c.is('merge') || c.is('table')) {
    if (c.is('select') && holds(st.toks, 'set_config (')) { x = st.toks.filter(function (y) { return y.k === 'str'; }); if (x[0] && x[0].s === 'search_path' && x[1] && /^\s*(public\b.*)?$/.test(x[1].s) && st.toks.length < 14) return; throw new Stop('This changes a setting of the database session.'); }
    if (holds(st.toks, 'into') && c.is('select')) throw new Stop('This query makes a table.');
    if (!c.is('select') && st.toks.some(function (y) { return y.k === 'id' && /^pg_/.test(y.v); })) throw new Stop('This writes in the system tables.');
    if (!knownCalls(st.toks)) throw new Stop('This calls a function. We cannot see what it changes.');
    return;
  }
  if (c.any(['comment on', 'begin', 'commit', 'end', 'start transaction', 'savepoint', 'release', 'analyze', 'analyse', 'vacuum', 'notify', 'refresh', 'reindex', 'cluster', 'truncate', 'copy', 'reset', 'show', 'lock', 'listen', 'unlisten', 'checkpoint', 'discard'])) { if (/\bprogram\b/.test(st.raw) && st.toks[0].v === 'copy') throw new Stop('We do not read this kind of statement.'); return; }
  if (c.eat('do')) throw new Stop('A “do” block runs code. We do not read the policies, grants or changes inside it.');
  throw new Stop('We do not read this kind of statement.');
}
function build(stmts) {
  var m = { tables: dict(), order: [], views: dict(), funcs: dict(), trigs: [], usage: dict(), schemas: dict(), later: dict(), asked: dict(), unread: [], taint: false, late: null };
  function skip(st, why) { if (!m.unread.some(function (u) { return u.st === st; })) m.unread.push({ st: st, line: st.line, text: st.raw.replace(/\s+/g, ' ').trim().slice(0, 110), why: why }); }
  stmts.forEach(function (st) {
    m.late = null;
    try { read(m, st); } catch (e) { if (!(e instanceof Stop)) throw e; if (e.scope === 'all') m.taint = true; else if (e.scope && m.tables[e.scope]) m.tables[e.scope].taint = true; skip(st, e.why); }
    if (m.late) skip(st, m.late.why);
  });
  function reach(schema, acl) { var u = usage(m, schema); return API.some(function (r) { return or3(u[r], u['public']) !== 0 && (acl[r] || acl['public']); }); }
  Object.keys(m.views).forEach(function (k) {
    var v = m.views[k], a = { 'public': 0 }; API.forEach(function (r) { a[r] = CMDS.some(function (c) { return or3(v.acl[r][c], v.acl['public'][c]) !== 0; }); });
    if (!reach(v.schema, a)) return;
    if (v.stored) skip(v.st, 'A materialized view is a copy of the rows, and no policy protects it. Everybody who may read <code>' + esc(v.sql) + '</code> sees all of it.');
    else if (!v.invoker) skip(v.st, 'A view reads with the rights of its owner, so it goes past the policies of the tables under it. Everybody who may use <code>' + esc(v.sql) + '</code> can see those rows, and often change them. <code>alter view ' + esc(v.sql) + ' set (security_invoker = true);</code> makes it follow the policies.');
    else if (v.calls) skip(v.st, 'This view calls a function that we cannot see into.');
  });
  Object.keys(m.funcs).forEach(function (k) { var f = m.funcs[k]; if (f.definer && !f.trigger && reach(f.schema, f.acl)) skip(f.st, 'A <code>security definer</code> function goes past every policy. We do not read what it does, or who may call <code>' + esc(f.sql) + '</code>.'); });
  m.trigs.forEach(function (g) {
    var t = m.tables[g.on], b = /(^|\.)moddatetime$/.test(g.f) ? { sets: g.args.map(function (x) { return x.k === 'str' ? x.s : x.v; }) } : bodyOf(m.funcs[g.f]);
    if (b && !(t && b.sets.some(function (x) { return t.policies.some(function (p) { return uses(p, x); }); }))) return;
    if (t) g.ev.forEach(function (e) { t.trig[e] = true; });
    skip(g.st, 'This trigger can change or refuse a row before it is saved. We do not read what it does.');
  });
  m.order.forEach(function (o) { m.tables[o].policies.forEach(function (p) { [p.using, p.check].forEach(function (e) { walk(e, function (x) { // a function in a rule asks tables too
    var f = x.t === 'call' && (m.funcs[x.f] || m.funcs['public.' + x.f]); if (f && f.body) tablesIn(split1(f.body)).forEach(function (k) { if (k !== o) m.asked[k] = m.asked[k] || o; });
  }); }); }); });
  m.unread.sort(function (a, b) { return a.line - b.line; });
  return m;
}

/* ========== 4. who can do what: [the row's owner, another signed-in user, a signed-out visitor] ========== */
function and3(a, b) { return a === 0 || b === 0 ? 0 : a === 1 && b === 1 ? 1 : '?'; }
function or3(a, b) { return a === 1 || b === 1 ? 1 : a === 0 && b === 0 ? 0 : '?'; }
var A = { p: 'A', ty: 'uuid' }, B = { p: 'B', ty: 'uuid' }, WHO = [{ uid: A, role: 'authenticated', i: 0 }, { uid: B, role: 'authenticated', i: 1 }, { uid: { nul: 1, ty: 'uuid' }, role: 'anon', i: 2 }];
/* The user columns of a table: they point to the users, or their name says it. */
var OWNER_NAMES = ['user_id', 'owner_id', 'userid', 'ownerid', 'user_uuid', 'owner', 'author_id', 'created_by'], WEAK = ['profile_id', 'account_id', 'member_id'];
var PERSON = /^(sender|recipient|receiver|creator|assignee|follower|followee|following|friend|requester|addressee|inviter|invitee|host|reviewer|approver|uploader|author|owner|user|buyer|seller|from_user|to_user|initiator|participant|blocker|blocked|liker|employee|manager|student|teacher|patient|doctor)(_?user)?(_?u?u?id)?(_?\d)?$|_(by|to|user)(_id)?$|^user_?(a|b|one|two|\d)(_id)?$/;
function foreign(t, k) { // the column points to a table that is not the list of users, such as accounts
  var c = t.cols[k], o; if (!c || !c.ref || c.user || /\.(app_)?(users?|profiles?|user_profiles?)$/i.test(c.ref)) return false;
  o = t.all[c.ref]; return !(o && o.cols.id && o.cols.id.user);
}
function userCols(t) {
  var strong = [], weak = [];
  Object.keys(t.cols).forEach(function (k) { var c = t.cols[k], n = k.toLowerCase(); if (foreign(t, k)) return;
    if (c.user || c.ref || OWNER_NAMES.indexOf(n) >= 0 || (c.ty === 'uuid' || c.ty === 'text' && /id$/.test(n)) && PERSON.test(n)) strong.push(k); else if (WEAK.indexOf(n) >= 0) weak.push(k); });
  return strong.length ? strong : weak;
}
function compared(p) { var out = []; [p.using, p.check].forEach(function (e) { walk(e, function (x) { if (x.t !== 'eq') return; var c = isUser(x.a) ? bare(x.b) : isUser(x.b) ? bare(x.a) : null; if (c && c.t === 'col' && out.indexOf(c.n) < 0) out.push(c.n); }); }); return out; }
/* The same, and also for "is not distinct from" */
function meant(p) {
  var out = compared(p);
  [p.using, p.check].forEach(function (e) { walk(e, function (x) {
    var two = x.t === 'same' ? [x.a, x.b] : null; if (!two) return;
    var c = isUser(two[0]) ? bare(two[1]) : isUser(two[1]) ? bare(two[0]) : null; if (c && c.t === 'col' && out.indexOf(c.n) < 0) out.push(c.n);
  }); });
  return out;
}
function without(list, x) { return list.filter(function (y) { return y !== x; }); }
/* Whose row is it? The person in a column that the policies compare; if there is none, the user columns. With two of them a cell
   is firm only when it is the same for both. */
function ownersOf(t) {
  var users = userCols(t), all = [], real = function (c) { return !(c === 'id' && t.cols.id && !t.cols.id.user && !t.cols.id.ref && without(users, 'id').length) && !(t.created && !t.loose && !t.cols[c]); };
  t.policies.forEach(function (p) { if (p.kind === 'restrictive') return; meant(p).filter(real).forEach(function (c) { if (all.indexOf(c) < 0) all.push(c); }); });
  if (!all.length) t.policies.forEach(function (p) { meant(p).filter(real).forEach(function (c) { if (all.indexOf(c) < 0) all.push(c); }); });
  return all.length ? all : users;
}
function rowOf(t, set, free) { // set: the columns that we know; free: the visitor chooses the others
  var users = free ? [] : userCols(t).concat(t.owners || []);
  return function (n) {
    var c = t.cols[n] || {}, v;
    if (has(set, n)) { v = {}; Object.keys(set[n]).forEach(function (k) { v[k] = set[n][k]; }); v.ty = c.ty; return v; }
    if (c.ty === 'bool') return { m: c.needed ? 3 : 7, ty: 'bool' };
    return { u: 1, nn: c.needed, ty: c.ty, not: !free && (users.indexOf(n) >= 0 || n === 'id') };
  };
}
function sure(m) { return m === 1 ? 1 : m & 1 ? '?' : 0; }
function judge(e, who, row) { return e == null ? 0 : sure(mask(value(e, { uid: who.uid, role: who.role, row: row }))); }
function applies(p, i) { var r = i === 2 ? 'anon' : 'authenticated'; return p.roles.indexOf('public') >= 0 || p.roles.indexOf(r) >= 0 ? 1 : p.roles.some(function (x) { return /^(current_user|session_user|current_role)$/.test(x); }) ? '?' : 0; }
/* Do the policies let this visitor through? new row: the check counts, and the "using" where there is no check. */
function gate(t, cmd, isNew, who, row) {
  var yes = 0, no = 1, stops = false, v;
  t.policies.forEach(function (p) {
    var on = applies(p, who.i), e = isNew && p.check != null ? p.check : p.cmd === 'insert' ? null : p.using, v;
    if (p.broken || !on || (p.cmd !== 'all' && p.cmd !== cmd)) return;
    if (e != null && p.stops && p.stops[who.i]) stops = true;
    if (p.kind === 'restrictive') { if (e == null) return; v = judge(e, who, row); no = and3(no, on === 1 ? v : v === 1 ? 1 : '?'); }
    else yes = or3(yes, and3(on, judge(e, who, row)));
  });
  v = and3(yes, no); return v === 1 && stops ? '?' : v; // one lookup that Postgres refuses stops the whole request
}
function known(o, v) { var x = {}; if (o != null) x[o] = v; return x; }
function weak(v) { return v === 0 ? 0 : '?'; }
function byPolicies(t, o) { // o: the owner column of this reading, or null
  var old = rowOf(t, known(o, A)), fresh = rowOf(t, known(o, A), true), r = {}, col = o != null && t.cols[o], none = o != null && (!col || !col.needed), empty = rowOf(t, known(o, { nul: 1 }), true);
  var see = WHO.map(function (w) { return gate(t, 'select', false, w, old); });
  function change(w, row) { return and3(gate(t, 'update', true, w, row), gate(t, 'select', false, w, row)); } // the new row has to stay visible too
  r.select = see;
  r.insert = WHO.map(function (w, i) { var v = gate(t, 'insert', true, w, fresh); return i === 2 && none ? or3(v, col ? gate(t, 'insert', true, w, empty) : weak(gate(t, 'insert', true, w, empty))) : v; });
  r.update = WHO.map(function (w, i) {
    var v = change(w, old); if (i && o != null) v = or3(or3(v, change(w, rowOf(t, known(o, B)))), none ? weak(change(w, rowOf(t, known(o, { nul: 1 })))) : 0); // keep the owner, take the row over, or leave it without one
    return and3(and3(see[i], gate(t, 'update', false, w, old)), v);
  });
  r['delete'] = WHO.map(function (w, i) { return and3(see[i], gate(t, 'delete', false, w, old)); });
  return r;
}
/* The same without the read policies. A request that names no row (no filter) does not need them. */
function unfiltered(t) {
  return (t.owners.length ? t.owners : [null]).map(function (o) { return unfilteredFor(t, o); }).reduce(function (a, b) { return { update: a.update.map(function (v, i) { return or3(v, b.update[i]); }), 'delete': a['delete'].map(function (v, i) { return or3(v, b['delete'][i]); }), give: or3(a.give, b.give) }; });
}
function unfilteredFor(t, o) {
  var old = rowOf(t, known(o, A)), r = {};
  function f(w, row) { return and3(gate(t, 'update', false, w, old), gate(t, 'update', true, w, row)); }
  r.update = WHO.map(function (w, i) { return i && o != null ? or3(f(w, old), f(w, rowOf(t, known(o, B)))) : f(w, old); }); r['delete'] = WHO.map(function (w) { return gate(t, 'delete', false, w, old); });
  r.give = o == null ? 0 : f(WHO[0], rowOf(t, known(o, B))); return r;
}
/* A row with nothing in the owner column: who reaches it, although the policies hold them back from the rows of others? */
function ownerless(t, by) {
  var out = [];
  t.owners.forEach(function (o) {
    var col = t.cols[o], row = rowOf(t, known(o, { nul: 1 })), taken = rowOf(t, known(o, B)); if (col && col.needed) return;
    WHO.forEach(function (w, i) {
      if (!i) return; var see = gate(t, 'select', false, w, row), keep = and3(gate(t, 'update', true, w, row), see), take = i === 1 ? and3(gate(t, 'update', true, w, taken), gate(t, 'select', false, w, taken)) : 0;
      var now = { select: see, update: and3(and3(see, gate(t, 'update', false, w, row)), or3(keep, take)), 'delete': and3(see, gate(t, 'delete', false, w, row)) };
      CMDS.forEach(function (c) { if (c !== 'insert' && by[c][i] === 0 && now[c] !== 0) out.push({ col: o, who: i, cmd: c, sure: now[c] === 1 }); });
    });
  });
  return out;
}
function rulesSay(t) { // the policies alone, as if row-level security were on
  t.owners = ownersOf(t); var all = (t.owners.length ? t.owners : [null]).map(function (o) { return byPolicies(t, o); }), r = {};
  t.each = all; CMDS.forEach(function (c) { r[c] = [0, 1, 2].map(function (i) { return all.every(function (x) { return x[c][i] === all[0][c][i]; }) ? all[0][c][i] : '?'; }); });
  return r;
}
function granted(m, t, c, i) { var r = i === 2 ? 'anon' : 'authenticated', u = usage(m, t.schema), g = function (v) { return or3(t.acl[r][v], t.acl['public'][v]); }, v = and3(or3(u[r], u['public']), g(c)); return c === 'update' || c === 'delete' ? and3(v, g('select')) : v; }
function access(m, t) { // {select: [..], ...} and why a cell is open
  var by = rulesSay(t), res = {}, why = {};
  CMDS.forEach(function (c) { why[c] = []; res[c] = [0, 1, 2].map(function (i) {
    var v = t.rls === false ? 1 : by[c][i], g = granted(m, t, c, i); why[c][i] = v === '?' ? (t.each.some(function (x) { return x[c][i] === '?'; }) ? 'rule' : 'which') : '';
    if (t.rls === null && v !== 1) { v = '?'; why[c][i] = 'rls'; }
    if (t.trig[c]) { v = '?'; why[c][i] = 'trigger'; }
    v = and3(v, g); if (g === 0) why[c][i] = 'grant'; else if (g === '?' && v === '?') why[c][i] = why[c][i] || 'grant?';
    if (m.taint || t.taint) { v = '?'; why[c][i] = 'unread'; }
    return v; }); });
  return { cells: res, why: why, by: by };
}
function facts(m, t) { // what each policy uses, and what Postgres refuses
  t.policies.forEach(function (p) {
    var f = p.found = {}, users = userCols(t), cols = compared(p); p.broken = null; p.stops = [false, false, false];
    if (p.cmd === 'insert' && p.using != null) p.broken = 'insertUsing';
    if ((p.cmd === 'select' || p.cmd === 'delete') && p.check != null) p.broken = 'checkNotAllowed';
    f.cols = cols; f.owner = cols[0];
    [p.using, p.check].forEach(function (e) {
      if (e == null) return;
      walk(e, function (x) {
        if (x.t === 'col' && t.created && !t.loose && !t.cols[x.n] && x.n !== t.name && !/^(ctid|xmin|xmax|cmin|cmax|tableoid)$/.test(x.n)) f.noColumn = x.n;
        var toks = x.sub || x.toks || []; if (x.t === 'lit' && x.v === 'user_metadata' || toks.some(function (y) { return y.s === 'user_metadata' || y.v === 'raw_user_meta_data'; })) f.metadata = true;
        var fn = x.t === 'call' && (m.funcs[x.f] || m.funcs['public.' + x.f]);
        p.stops = p.stops.map(function (was, i) {
          var r = i === 2 ? 'anon' : 'authenticated';
          return was || (x.sub ? tablesIn(x.sub) : []).some(function (k) { // may this role read the table that the rule asks?
            var o = m.tables[k], sch = k.split('.')[0]; if (k === t.key) return true; if (!o) return sch !== 'public' && !/^[^.]*\.?(unnest|generate_series|jsonb?_\w+|string_to_table|regexp_split_to_table)$/.test(k) && !m.views[k];
            return granted(m, o, 'select', i) !== 1 || o.policies.some(function (y) { return [y.using].some(function (z) { var h = false; walk(z, function (w) { if (w.sub && tablesIn(w.sub).some(function (n) { return n === o.key || n === t.key || /^auth\./.test(n); })) h = true; }); return h; }); });
          }) || !!fn && or3(fn.acl[r], fn.acl['public']) === 0; });
        if (x.sub && tablesIn(x.sub).indexOf('auth.users') >= 0) f.authUsers = true;
        if (x.sub && tablesIn(x.sub).some(function (k) { return k === t.key || (t.was || []).indexOf(k) >= 0; })) f.recursion = true;
      });
      value(e, { uid: A, role: 'authenticated', row: rowOf(t, {}), clash: function (x, a, b) { if (a === 'uuid' || b === 'uuid') { var c = [x.a, x.b].map(bare).filter(function (y) { return y.t === 'col'; })[0]; if (c && isUser(x.a) !== isUser(x.b)) f.typeClash = c.n; else f.otherClash = true; } } });
    });
    if (cols.indexOf('id') >= 0 && t.cols.id && !t.cols.id.user && !t.cols.id.ref && without(users, 'id').length && !f.typeClash) f.rowId = true;
    if (f.noColumn || f.typeClash) p.broken = p.broken || 'refused';
  });
}
/* One policy alone: what it says for an old row of A, for a new row in the name of A, and for a new row in the visitor's own name. */
function alone(t, p) {
  var o = compared(p).filter(function (c) { return t.owners.indexOf(c) >= 0; })[0] || t.owners[0], old = rowOf(t, known(o, A)), fresh = rowOf(t, known(o, A), true), empty = rowOf(t, known(o, { nul: 1 }), true), chk = p.check != null ? p.check : p.cmd === 'insert' ? null : p.using;
  p.who = [0, 1, 2].map(function (i) { return applies(p, i); });
  p.u = WHO.map(function (w) { return judge(p.using, w, old); }); p.c = WHO.map(function (w) { return judge(chk, w, fresh); });
  if (o != null) p.c[2] = or3(p.c[2], t.cols[o] && !t.cols[o].needed ? judge(chk, WHO[2], empty) : 0);
  p.self = judge(chk, WHO[1], rowOf(t, known(o, B)));
}

/* ========== 5. client code and error text ========== */
function quoteEnd(s, i) { var c = s[i]; for (var j = i + 1; j < s.length; j++) { if (s[j] === '\\') j++; else if (s[j] === c) return j + 1; else if (s[j] === '\n' && c !== '`') return -1; } return -1; }
function balanced(s, i) { for (var d = 0, e; i < s.length; i++) { if (/['"`]/.test(s[i]) && (e = quoteEnd(s, i)) > 0) { i = e - 1; continue; } if (s[i] === '(') d++; else if (s[i] === ')' && --d === 0) return i; } return -1; }
function readCode(text) {
  var out = [], re = /(\.\s*storage\s*)?\.\s*from\s*\(\s*(['"`])([^'"`]+)\2\s*\)/g, m, tail, op, b;
  while ((m = re.exec(text))) {
    tail = text.slice(m.index + m[0].length); var stop = /;|\n\s*\n|\.\s*from\s*\(/.exec(tail); if (stop) tail = tail.slice(0, stop.index);
    if (m[1]) { if (/^\s*\.\s*(upload|createSignedUploadUrl)/.test(tail)) out.push({ storage: true, bucket: m[3], op: 'insert' }); continue; }
    if (!(op = /^\s*\.\s*(insert|upsert|update|delete|select)\s*\(/.exec(tail))) continue;
    var i = tail.indexOf('(', op.index), j = balanced(tail, i), arg = tail.slice(i + 1, j < 0 ? undefined : j), keys = null;
    if ((b = /^\s*\[?\s*\{([\s\S]*)\}\s*\]?\s*(?:,|$)/.exec(arg)) && !/\.\.\./.test(b[1])) keys = topCommas(b[1].replace(/\{[^{}]*\}/g, '0')).map(function (k) { return (/^\s*['"]?(\w+)/.exec(k) || [])[1]; }).filter(Boolean);
    out.push({ table: m[3], op: op[1], keys: keys, returns: op[1] !== 'select' && j > 0 && /^\s*\.[\s\S]*?\.?\s*select\s*\(/.test(tail.slice(j + 1)) });
  }
  return out;
}
function topCommas(s) { var out = [''], d = 0, i = 0, e; while (i < s.length) { if (/['"`]/.test(s[i]) && (e = quoteEnd(s, i)) > 0) { out[out.length - 1] += s.slice(i, e); i = e; continue; } if (/[(\[]/.test(s[i])) d++; else if (/[)\]]/.test(s[i])) d--; if (s[i] === ',' && !d) out.push(''); else out[out.length - 1] += s[i]; i++; } return out; }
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
  if (e.table) e.table = e.table.replace(/[.,]+$/, '');
  return e;
}

/* ========== 6. faults and the patch ========== */
var LABEL = { select: 'Users read their own rows', insert: 'Users insert their own rows', update: 'Users update their own rows', 'delete': 'Users delete their own rows' };
var POWER = /^(role|roles|user_role|is_admin|admin|is_superuser|is_staff|is_moderator|permissions?|plan|tier|credits?|balance|points|tokens|quota|is_pro|is_premium|is_paid|is_verified|verified|approved|is_approved|subscription\w*|stripe_\w+)$/i;
function ownPolicy(t, cmd, col, ty, taken) { // drop first, so that the patch can run twice
  var name = LABEL[cmd]; while (taken.indexOf(name) >= 0) name += ' (new)'; taken.push(name);
  var ex = '( (select auth.uid())' + (ty === 'text' ? '::text' : '') + ' = ' + show(col) + ' )';
  return 'drop policy if exists ' + q(name) + ' on ' + t.sql + ';\ncreate policy ' + q(name) + '\non ' + t.sql + ' for ' + cmd + '\nto authenticated\n' + (cmd === 'insert' ? 'with check ' + ex : cmd === 'update' ? 'using ' + ex + '\nwith check ' + ex : 'using ' + ex) + ';';
}
function ownRule(cmd, col, ty) { // the same policy, as the rules above read it
  var uid = { t: 'call', f: 'auth.uid', args: [] }, e = { t: 'eq', a: ty === 'text' ? { t: 'cast', a: uid, ty: 'text' } : uid, b: { t: 'col', n: col } };
  return { name: '', kind: 'permissive', cmd: cmd, roles: ['authenticated'], using: cmd === 'insert' ? null : e, check: cmd === 'insert' || cmd === 'update' ? e : null };
}
var NOBODY = 'Nobody can add rows through the API. If that is what you want, leave it.';
function code(x) { return '<code>' + esc(x) + '</code>'; }

/* In words: who can do what after the patch. Everything the patch gives is in here. */
function words(t, a, many) {
  var out = [], c = a.cells, pre = many ? code(t.sql) + ': ' : '', own = t.owners.length ? join(t.owners.map(code), 'or') : null;
  function list(f) { return CMDS.filter(f).map(function (x) { return DOES[x]; }); }
  function yes(i, f) { return CMDS.filter(function (x) { return c[x][i] === 1 && !(f && f(x)); }); }
  function rows(who, l) { var r = l.filter(function (x) { return x !== 'insert'; }).map(function (x) { return DOES[x]; }), s = []; if (r.length) s.push(join(r) + ' every row'); if (l.indexOf('insert') >= 0) s.push('add rows in anybody’s name'); return who + ' can ' + s.join(' and ') + '.'; }
  var all = yes(1), mine = yes(0, function (x) { return c[x][1] === 1; }), vis = yes(2), none = list(function (x) { return c[x][0] === 0 && c[x][1] === 0 && c[x][2] === 0; }), odd = list(function (x) { return c[x].indexOf('?') >= 0; });
  if (mine.length) out.push('After this, every signed-in user can ' + join(mine.map(function (x) { return DOES[x]; })) + ' rows' + (own ? ' where ' + own + ' is their own id.' : '.'));
  if (all.length) out.push(rows('After this, every signed-in user', all));
  if (vis.length) out.push(rows('Visitors without an account', vis));
  if (none.length) out.push('Nobody can ' + join(none, 'or') + ' rows through the API. If that is what you want, leave it.');
  if (odd.length) out.push('Who can ' + join(odd, 'or') + ' rows also depends on a rule or a line of yours that we cannot judge.');
  var no = CMDS.filter(function (x) { return c[x][0] === 0 && (c[x][1] !== 0 || c[x][2] !== 0); }); if (no.length) out.push('A signed-in user cannot ' + join(no.map(function (x) { return DOES[x]; }), 'or') + ' their own rows.');
  return out.map(function (x) { return pre + x; });
}
/* What the grants do to each role, when the SQL says something about them or the table is outside "public". */
function grantWords(m, t) {
  if (!t.acl.said && t.acl.assumed && t.schema === 'public' && !m.usage['public'] || t.schema === 'storage' && !t.acl.said) return [];
  return [['Signed-in users', 1], ['Signed-out visitors', 2]].map(function (w) {
    var yes = CMDS.filter(function (c) { return granted(m, t, c, w[1]) === 1; }), no = CMDS.filter(function (c) { return granted(m, t, c, w[1]) === 0; }), role = code(w[1] === 1 ? 'authenticated' : 'anon');
    if (no.length === 4) return w[0] + ' (' + role + ') have no grant on this table. Postgres refuses them with “permission denied”, whatever the policies say.';
    if (yes.length === 4) return w[0] + ' (' + role + ') have the grant to read, add, change and delete. The policies decide the rest.';
    var s = [], half = CMDS.filter(function (c) { return yes.indexOf(c) < 0 && no.indexOf(c) < 0; }); function v(l) { return l.map(function (c) { return DOES[c]; }); }
    if (yes.length) s.push('have the grant to ' + join(v(yes))); if (no.length) s.push('have no grant to ' + join(v(no), 'or')); if (half.length) s.push('may have a grant to ' + join(v(half), 'or') + ', or only on some columns');
    return w[0] + ' (' + role + ') ' + s.join('. They ') + '.';
  }).concat(t.schema !== 'public' && t.schema !== 'storage' ? ['The API reaches the schema ' + code(t.schema) + ' only if it is listed under “Exposed schemas” in the project settings.'] : []);
}

/* ---------- who writes these rows: the users, or only the server ---------- */
/* A patch that lets signed-in users add, change or delete rows is never "the fix" on its own. The visitor chooses for each table, and
   until then there is no patch. The parts of a patch are our own lines, so they are read back by their form. */
var SERVER_RULE = 'A table whose rows give a right, a role, money or a limit must be written by your server, not by the user.';
var SERVICE = 'Write it from your server with the <code>service_role</code> key, which goes past row-level security. Never put that key in the app or in the browser.';
var OWN_WRITE = /^drop policy if exists "Users (insert|update|delete) their own rows[^"]*" on /, GRANT_LINE = /^grant ([a-z, ]+) on table ([\s\S]+) to authenticated;$/;
function granting(parts) { var out = []; parts.forEach(function (p) { var g = GRANT_LINE.exec(p); if (g) g[1].split(', ').forEach(function (c) { if (out.indexOf(c) < 0) out.push(c); }); }); return out; }
function writesOf(parts) {
  var w = granting(parts); parts.forEach(function (p) { var o = OWN_WRITE.exec(p); if (o) w.push(o[1]); });
  return ['insert', 'update', 'delete'].filter(function (c) { return w.indexOf(c) >= 0; });
}
/* "Only my server writes" gets no policy, no grant and no default: only what closes, which is row-level security and the removal of an open
   rule. A read policy would not be harmless: it can wake up an update or delete rule of the reader's that did nothing without it. */
function serverOnly(parts) { return parts.filter(function (p) { return /^(alter table [^\n]* enable row level security|drop policy if exists [^\n]*);$/.test(p); }); }
/* What a patch lets users write: what it says itself, and the update or delete that a new right to read brings to life. */
function widens(parts, before, after) {
  var w = writesOf(parts), read = granting(parts).indexOf('select') >= 0 || parts.some(function (p) { return /^drop policy if exists "Users read their own rows[^"]*" on /.test(p); });
  if (read && before && after) ['update', 'delete'].forEach(function (c) { if (w.indexOf(c) < 0 && [0, 1].some(function (i) { return after[c][i] !== 0 && before[c][i] !== 1; })) w.push(c); });
  return ['insert', 'update', 'delete'].filter(function (c) { return w.indexOf(c) >= 0; });
}
function called(t) { return code(t.name) + (t.schema !== 'public' ? ' in the schema ' + code(t.schema) : ''); }
/* What signed-in users can then do, in words. a: who can do what after the patch, or null where we do not see the table. */
function opens(t, a, writes, asked) {
  var n = called(t);
  return 'every signed-in user can then ' + join(writes.map(function (c) {
    var v = DOES[c], own = a ? a.cells[c][0] : asked[c] ? 1 : '?', other = a ? a.cells[c][1] : 0;
    if (!a && !asked[c]) return v + ' rows of ' + n + ' as far as your policies there allow, which this tool cannot see';
    if (other === 1) return c === 'insert' ? v + ' rows in anybody’s name to ' + n : v + ' every row of ' + n;
    if (own === 1) return c === 'insert' ? v + ' rows in their own name to ' + n : v + ' their own rows in ' + n;
    if (own === 0 && other === 0) return v + ' rows in ' + n + ' once the grants let them reach it';
    return v + ' rows in ' + n + ' as far as a rule of yours allows';
  }));
}

function analyse(text, picks) {
  text = String(text || '').replace(/^\ufeff/, '').slice(0, 400000); picks = picks || {};
  var src = split(text), m = build(src.sql), out = { tables: [], issues: [], notes: [], says: [], unread: [], patch: '', assumed: [], kind: null, choices: [], wider: [], granted: [], needsGrant: [] };
  /* lines that are not SQL: app code, an error, or something we cannot place */
  var block = src.other.map(function (l) { return l.raw; }).join('\n'), isCode = CODE.test(block), sqlSeen = src.sql.some(function (s) { return !s.bad && !/^(select|begin|end|set|show|comment|with|start|call|execute|load|lock|copy|security|declare|discard|notify|release)$/.test(s.toks[0].v); });
  if (!sqlSeen && !m.order.length) { m.unread = []; m.taint = false; }
  else src.other.forEach(function (l) {
    var s = l.raw.trim(); if (/^(```.*|sql|\\(un)?restrict\b.*|[-=_*#\s]+|\.\.\.|…)$/i.test(s)) return;
    var ddl = DDL.test(s); if (!ddl && (ERROR_LINE.test(s) || (isCode && !/\b(?:policy|using|grant|revoke)\b/i.test(s)))) return;
    if (ddl || SQLISH.test(s) || /^\\/.test(s)) m.taint = true;
    m.unread.push({ line: l.line, text: s.slice(0, 110), why: 'We could not place this line. It is not a statement that we know.' });
  });
  m.unread.sort(function (a, b) { return a.line - b.line; });
  out.unread = m.unread.map(function (u) { return { line: u.line, text: u.text, why: u.why }; });
  var said = src.remarks.join('\n').split('\n').filter(function (l) { return /violates row-level security|permission denied for|infinite recursion detected|operator does not exist|\b42501\b/i.test(l); }).join('\n');
  var calls0 = readCode(block), err = readError(sqlSeen ? block.split('\n').filter(function (l) { return ERROR_LINE.test(l); }).concat(said).join('\n') : text), hints = [];
  src.remarks.join('\n').split('\n').forEach(function (l) { var x = /^\s*owner\s*:\s*(.+?)\s*$/i.exec(l), c; if (x) try { c = new Cur(split1(x[1])); hints.push(c.qname()); } catch (e) { if (!(e instanceof Stop)) throw e; } });
  if (err && sqlSeen) out.error = err.using ? 'using' : err.kind;
  function find(raw) { // the table that an error text or a line of code means
    var p = raw.indexOf('.') > 0 && !m.tables['public.' + raw] ? raw.split('.') : [raw], k = keyOf(p), same;
    if (!m.tables[k.key] && p.length === 1) { same = m.order.filter(function (o) { return m.tables[o].name === raw; }); if (same.length === 1) return m.tables[same[0]]; }
    return m.tables[k.key] || k;
  }
  function virtual(raw) { var k = find(raw), t; if (k.policies) return k; if (m.views[k.key]) return null; t = newTable(m, k, false); t.rls = true; t.guess = true; return t; }
  var storage = calls0.filter(function (c) { return c.storage; })[0];
  if ((storage && !sqlSeen) || (err && /^(storage\.)?objects$/.test(err.table || '') && !m.tables['storage.objects'])) return storageAnswer(out, storage, err, picks);
  var calls = calls0.filter(function (c) { return !c.storage && c.op !== 'select'; });
  if (err && err.kind === 'jwt' && !sqlSeen) { out.kind = 'error'; out.issues.push({ id: 'jwt', level: 'bad', title: 'The request arrived without a valid session', why: 'A 401 or an expired token means that Supabase did not know who was asking. No policy change repairs that. Wait until <code>supabase.auth.getSession()</code> has returned a session before the first request, and send the request with the same client that signed the user in.' }); return finish(out, []); }
  if (err && err.kind === 'recursion' && !(err.table && find(err.table).policies)) { out.kind = 'error'; out.issues.push(recursionIssue(err.table || 'your table')); return finish(out, []); }
  if (err && err.kind === 'type' && !sqlSeen) { out.kind = 'error'; out.issues.push({ id: 'type', level: 'bad', title: 'The user ID column is not a uuid', why: '<code>auth.uid()</code> is a <code>uuid</code> and your column has another type, so Postgres cannot compare them. For a text column write <code>(select auth.uid())::text = user_id</code>. Paste your <code>create table</code> here and you get the finished policy.' }); return finish(out, []); }
  if (err && (err.kind === 'rls' || err.kind === 'grant') && err.table) virtual(err.table);
  calls.forEach(function (c) { virtual(c.table); });
  if (err && !m.order.length && !m.unread.length) virtual('your_table');
  if (!m.order.length) { if (m.unread.length && sqlSeen) out.kind = 'sql'; return finish(out, []); }
  out.kind = sqlSeen ? 'sql' : err ? 'error' : 'code';
  var patches = [], patched = [];
  m.order.forEach(function (key) {
    var t = m.tables[key], mine = [], sql = [], drop = [], need = {}, want = {}, keep = {}, taken;
    function add(id, level, title, why) { mine.push({ id: id, level: level, title: title, why: why, table: t.sql }); }
    var myErr = err && (!err.table || find(err.table) === t) ? err : null, myCalls = calls.filter(function (c) { return find(c.table) === t; });
    if (t.rls === null && t.created) t.rls = false;
    if (!t.created && !t.policies.length && !t.guess && !myErr && !myCalls.length) { if (t.rls === false && !m.taint) add('norls', 'bad', 'Row-level security is switched off for this table', 'Without it, everybody who has your public (anon) key and a grant on the table can read and change every row.'); else return; }
    var unseen = t.rls === null, dark = m.taint || t.taint;
    facts(m, t); var a = access(m, t), by = a.by, users = userCols(t), hint = hints.filter(function (h) { return (h.length < 2 || h[h.length - 2] === t.name) && t.cols[h[h.length - 1]]; })[0];
    t.policies.forEach(function (p) { alone(t, p); });

    /* the owner column: one user column, or the visitor names it. We never choose between two. */
    var owner = null, assumed = false, several = null;
    if (hint) owner = hint[hint.length - 1];
    else if (users.length > 1) several = users;
    else if (users.length) owner = users[0];
    else {
      var from = t.owners.filter(function (c) { return !(t.created && !t.loose && !t.cols[c]) && !foreign(t, c); });
      if (from.length > 1) several = from; else if (from.length) owner = from[0];
      else if (!t.created) { myCalls.forEach(function (c) { (c.keys || []).forEach(function (k) { if (!owner && OWNER_NAMES.concat(WEAK).indexOf(k) >= 0) owner = k; }); }); if (!owner) owner = /^(profiles?|users?|user_profiles?)$/i.test(t.name) ? 'id' : 'user_id'; assumed = true; }
    }
    if (owner && !t.created && t.owners.length === 1 && t.owners[0] !== owner && !hint) owner = t.owners[0];
    var elsewhere = !owner && !several ? Object.keys(t.cols).filter(function (k) { return foreign(t, k) && (OWNER_NAMES.concat(WEAK).indexOf(k.toLowerCase()) >= 0); })[0] : null;
    var col = owner && t.cols[owner], ty = col ? col.ty : null, usable = !!owner && !(col && ty !== 'uuid' && ty !== 'text');
    var power = Object.keys(t.cols).filter(function (k) { return POWER.test(k); })[0], asked = m.asked[t.key], guard = power || asked, ownName = owner || (several && several[0]) || 'user_id';
    var grantErr = !!(myErr && myErr.kind === 'grant' && !t.guess);

    /* faults inside single policies */
    var bareSay = unfiltered(t); bareSay.select = by.select; bareSay.insert = by.insert;
    t.policies.forEach(function (p) {
      var n = '“' + esc(p.name) + '”', f = p.found, gone = false, covers = p.cmd === 'all' ? CMDS : [p.cmd];
      if (p.broken === 'insertUsing') { gone = true; add('insertUsing', 'bad', n + ' uses USING for an insert', 'Postgres refuses this with “only WITH CHECK expression allowed for INSERT”. <code>USING</code> looks at rows that already exist, and a new row does not exist yet. So the policy was never created.'); }
      else if (p.broken === 'checkNotAllowed') { gone = true; add('checkNotAllowed', 'bad', n + ' has a WITH CHECK that does not belong there', 'Reading and deleting take only <code>USING</code>. Postgres refuses the policy, so it was never created.'); }
      else if (f.noColumn) { gone = true; add('noColumn', 'bad', n + ' names a column that the table does not have', 'There is no column ' + code(f.noColumn) + ' in this <code>create table</code>, so the policy cannot be created.'); }
      else if (f.typeClash) { gone = true; add('typeClash', 'bad', n + ' compares two types that do not fit', '<code>auth.uid()</code> is a <code>uuid</code> and ' + code(f.typeClash) + ' is ' + code(t.cols[f.typeClash].type) + ', as they are written here. Postgres stops with “operator does not exist” and the policy is never created.' + (t.cols[f.typeClash].ty === 'text' ? ' The ID has to be cast to text.' : t.cols[f.typeClash].ty === 'uuid' ? ' Take the cast to text away.' : ' This type cannot hold a Supabase user ID, so the column itself has to become a <code>uuid</code>.')); }
      else if (f.rowId) { gone = f.cols.length === 1; add('rowId', 'bad', n + ' compares the user with the row’s own id', '<code>id</code> is the number of the row, not of the person, so for an ordinary row this is never true.' + (several ? '' : ' The owner is in ' + code(ownName) + '.')); }
      if (f.owner && foreign(t, f.owner)) add('refOwner', 'warn', n + ' compares the user with the ID of another table', code(f.owner) + ' points to ' + code(t.cols[f.owner].ref) + '. The policy lets the owner in only if the ID there is the user’s own ID. If it is not, nobody passes.');
      if (f.recursion) add('recursion', 'bad', recursionIssue(t.sql).title + ' (' + n + ')', recursionIssue(t.sql).why);
      if (f.authUsers) add('authUsers', 'bad', n + ' looks in auth.users', 'The API roles may not read <code>auth.users</code>. Postgres then stops with “permission denied for table users”, also for rows that another policy would let through. Compare with <code>auth.uid()</code> or <code>auth.jwt()</code>, or move the lookup into a <code>security definer</code> function in a private schema.');
      if (f.metadata) add('metadata', 'bad', n + ' trusts user_metadata', 'Every signed-in user can edit their own <code>user_metadata</code>, so anybody can give themselves the role you check for. Keep roles in <code>app_metadata</code> or in a table that users cannot write.');
      if (p.cmd === 'insert' && !p.broken && p.check == null && p.kind !== 'restrictive') { gone = true; add('noCheck', 'bad', n + ' has no WITH CHECK', 'An insert policy without a condition allows nothing. The insert still fails with 42501.'); }
      if (p.kind === 'restrictive') return;
      if (gone) { if (p.who[0]) covers.forEach(function (c) { want[c] = true; }); drop.push(p); return; }

      /* Who gets in through this policy? Only where the other policies do not hold them back. */
      function lets(i, c) { return p.who[i] === 1 && bareSay[c][i] !== 0 && covers.indexOf(c) >= 0 && (c === 'insert' ? p.c[i] === 1 : p.u[i] === 1 && (c !== 'update' || p.c[i] === 1 || (i && p.self === 1))); }
      var others = CMDS.filter(function (c) { return lets(1, c); }), visitors = CMDS.filter(function (c) { return lets(2, c); }), wide = others.concat(visitors.filter(function (c) { return others.indexOf(c) < 0; })), writes = wide.filter(function (c) { return c !== 'select'; });
      var base = p.cmd === 'insert' ? p.c : p.u, any = base[0] === 1 && base[1] === 1 && base[2] !== 1, noUser = visitors.length && !others.length && p.u[1] !== 1 && base[2] === 1 && base[1] === 0;
      var openRow = wide.length && (p.who[1] === 1 && base[1] === 1 || p.who[2] === 1 && base[2] === 1), give = !openRow && (p.cmd === 'all' || p.cmd === 'update') && p.check != null && p.who[1] === 1 && p.c[1] === 1 && (p.cmd === 'all' && by.insert[1] !== 0 || p.u[0] !== 0 && bareSay.give !== 0);
      var take = (p.cmd === 'all' || p.cmd === 'update') && p.check != null && bareSay.update[1] !== 0 && p.u[1] === 1 && p.who[1] === 1 && p.c[1] !== 1 && p.self === 1;
      var form = p.cmd === 'insert' && (assumed || (!owner && !several && t.policies.every(function (x) { return !x.found.noColumn && (x.cmd === 'insert' || x.cmd === 'select'); })));
      var TAKE = 'Another user can take the row over: <code>USING</code> lets them reach it, and <code>WITH CHECK</code> looks only at the new owner. So they save the row with their own ID in ' + code(ownName) + ', and it is theirs.';
      if (noUser) {
        var harmless = p.cmd === 'insert' && form || p.cmd === 'select' && !f.owner; gone = !harmless;
        add('noUser', gone ? 'bad' : 'warn', n + ' lets every signed-out visitor in', 'The condition is true for everybody who has no account. So anybody with your public (anon) key can ' + (visitors.length === 4 ? 'read, add, change and delete rows' : join(visitors.map(function (c) { return c === 'insert' ? 'add rows' : DOES[c] + ' every row'; }))) + '.' + (gone ? usable && !several ? ' The patch takes the policy out.' : '' : p.cmd === 'select' ? ' That is right only if these rows are public.' : ' That is right only for a contact form or a waiting list.'));
      } else if (give) { gone = true; add('giveAway', 'bad', n + ' lets users put rows in someone else’s name', 'The <code>WITH CHECK</code> does not look at the owner. ' + (p.cmd === 'all' ? 'A user can save a row with somebody else in ' + code(ownName) + '.' : 'A user can take their own row and change ' + code(ownName) + ' to another person.')); }
      else if (!openRow && visitors.indexOf('insert') >= 0) { add('noOwnerRows', 'warn', n + ' leaves rows without an owner open', 'A row with nothing in ' + code(ownName) + ' belongs to nobody, and this rule lets everybody in there. Visitors without an account can add such rows.' + (p.cmd === 'all' ? ' Everybody can read, change and delete them.' : '') + ' If that is not what you want, set the column to <code>not null</code> and take that part out of the rule.'); }
      else if (openRow && writes.length && !any && !form) {
        var old = wide.filter(function (c) { return c !== 'insert'; }).map(function (c) { return { select: 'reading', update: 'changing', 'delete': 'deleting' }[c]; });
        gone = true; add('writeLeak', 'bad', n + ' opens the table for ' + (visitors.length ? 'everybody' : 'every signed-in user'), 'The rule lets people reach rows that are not theirs. ' + (old.length ? 'No row is protected: ' + join(old) + ' works on the rows of all users.' : '') + (wide.indexOf('insert') >= 0 ? ' Rows can be saved in anybody’s name.' : '') + (old.length && writes.every(function (c) { return c === 'insert' || by[c][1] === 0 && by[c][2] === 0; }) ? ' Today only the read policy holds others back, and it does not count for a request that has no filter.' : '') + (take ? ' ' + TAKE : '') + (visitors.length ? (p.roles.indexOf('public') >= 0 ? ' There is no <code>to authenticated</code> limit either, so it works without an account.' : ' The role <code>anon</code> is allowed, so it works without an account.') : ''));
      } else if (take) { gone = true; add('takeOver', 'bad', n + ' lets another user take a row over', TAKE); }
      else if (writes.length) add('wideWrite', 'warn', n + (form && !any ? ' lets ' + (visitors.length ? 'anybody' : 'every signed-in user') + ' add rows' : ' only asks whether somebody is signed in'), form && !any ? 'That is right for a contact form or a waiting list. If each row belongs to a user, it needs an owner column and a check on it.' : 'So every user can write rows that belong to another user. That is right only if everybody shares this table.');
      else if (wide.length) add('publicRead', 'warn', n + ' lets ' + (visitors.length ? 'everybody' : 'every signed-in user') + ' read every row', 'That is right for a blog or a price list. If these rows belong to people, replace it with <code>using ( (select auth.uid()) = ' + (several ? 'the owner column' : esc(show(ownName))) + ' )</code>.');
      if (gone) { drop.push(p); covers.forEach(function (c) { if (p.who[0] && (by[c][0] !== 0 || t.rls === false)) want[c] = true; if ((give || take) && f.owner) keep[c] = true; }); }
    });

    var leans = dark || t.rls === false ? [] : ['update', 'delete'].filter(function (c) { return [1, 2].some(function (i) { return by[c][i] === 0 && bareSay[c][i] !== 0; }) && !drop.some(function (p) { return p.cmd === c || p.cmd === 'all'; }); });
    if (leans.length) add('leansOnRead', 'warn', 'Only the read policy holds others back here', 'The policy to ' + join(leans.map(function (c) { return DOES[c]; }), 'or') + ' rows does not name the owner in every case, so it can also be true for the rows of others. A request with a filter does not reach them, because the read policy hides them. A request without a filter does. Add the check on the owner to that policy too.');

    var orphans = dark || t.rls === false || !t.policies.length ? [] : ownerless(t, by).filter(function (z) { return !drop.length && granted(m, t, z.cmd, z.who) !== 0; });
    if (orphans.length && !mine.some(function (x) { return x.id === 'noOwnerRows'; })) {
      var free = [], reach = [], sure = orphans.some(function (z) { return z.sure; }), out2 = orphans.some(function (z) { return z.who === 2; }); orphans.forEach(function (z) { if (free.indexOf(z.col) < 0) free.push(z.col); if (reach.indexOf(z.cmd) < 0) reach.push(z.cmd); });
      add('noOwnerRows', 'warn', 'Rows without an owner are open', 'A row with nothing in ' + join(free.map(code), 'or') + ' belongs to nobody. ' + (out2 ? 'People who do not own it' : 'Every signed-in user') + (sure ? ' can ' : ' can perhaps ') + join(reach.map(function (c) { return DOES[c]; })) + ' it. If that is not what you want, set the column to <code>not null</code>.');
    }

    /* two user columns: who can write in whose name? */
    var parties = [], pairsOf = []; t.policies.forEach(function (p) { p.found.cols.forEach(function (c) { if (parties.indexOf(c) < 0 && !(c === 'id' && p.found.rowId)) parties.push(c); }); });
    if (parties.length > 1) parties.forEach(function (x) { parties.forEach(function (y) {
      if (x === y) return; var set = known(x, A), row, adds, edits; set[y] = B; row = rowOf(t, set);
      adds = gate(t, 'insert', true, WHO[1], row) === 1 && by.insert[1] !== 1; edits = gate(t, 'select', false, WHO[1], row) === 1 && gate(t, 'update', false, WHO[1], row) === 1 && gate(t, 'update', true, WHO[1], row) === 1 && by.update[1] !== 1;
      if (adds || edits) pairsOf.push({ x: x, y: y, adds: adds, edits: edits });
    }); });
    // One column alone that decides who may add is the writer: a message to somebody else is not a fault. Two that each do are.
    function back(z, k) { return pairsOf.some(function (q) { return q.x === z.y && q.y === z.x && q[k]; }); }
    var writers = pairsOf.filter(function (z) { return z.adds && !back(z, 'adds'); }).map(function (z) { return z.y; }), both = pairsOf.some(function (z) { return z.edits && back(z, 'edits'); });
    pairsOf = pairsOf.map(function (z) { return { x: z.x, y: z.y, adds: z.adds && back(z, 'adds'), edits: z.edits && (back(z, 'edits') || writers.indexOf(z.x) >= 0) }; }).filter(function (z) { return z.adds || z.edits; });
    if (pairsOf.length) {
      var forge = pairsOf.some(function (z) { return z.adds; });
      add('twoParties', forge ? 'bad' : 'warn', forge ? 'One user can write in the name of another' : both ? 'Two people can change the same row' : 'One user can change a row that another user wrote', pairsOf.map(function (z) { return 'The person in ' + code(z.y) + ' can ' + join((z.adds ? ['add a row with somebody else in ' + code(z.x)] : []).concat(z.edits ? ['change a row that belongs to the person in ' + code(z.x)] : [])) + '.'; }).join(' ') + (forge ? ' The rule says “this column or that column”, and it also decides who may write. Give the insert and the update a policy of their own that names only the column of the writer. We do not choose the column for you.' : both ? ' That is right only if both of them own the row.' : ' That is right only if the row is theirs too.'));
    }

    /* faults of the table as a whole */
    if (t.rls === false && !dark) add('norls', 'bad', t.policies.length ? 'The policies do nothing, because row-level security is off' : 'Row-level security is not switched on', (t.policies.length ? 'Nothing in this SQL runs <code>enable row level security</code>, and without it Postgres ignores every policy. ' : 'Nothing in this SQL runs <code>enable row level security</code>. ') + 'Anybody with your public (anon) key and a grant on the table can then read and change every row.' + (t.part ? ' This is a part of ' + code(t.part.sql) + '. The policies there do not count when somebody asks this table by its own name.' : t.copy ? ' This table is a copy. The policies of the table that it comes from do not come with it.' : ''));
    if (unseen && t.policies.length) { add('rlsUnseen', 'warn', 'Every policy here does nothing while row-level security is off', 'This SQL does not switch it on for ' + code(t.sql) + ', and we cannot see your database. If it is off, everybody with a grant reads and changes every row. The line <code>alter table ' + esc(t.sql) + ' enable row level security;</code> does no harm when it is on already.'); }
    var live = t.policies.filter(function (p) { return !p.broken; }), permIns = live.filter(function (p) { return p.kind === 'permissive' && (p.cmd === 'insert' || p.cmd === 'all'); });
    var stopper = live.some(function (p) { return p.kind === 'restrictive' && (p.cmd === 'insert' || p.cmd === 'all') && p.who[0] && p.c[0] === 0; });
    if (stopper) add('restrictiveBlock', 'bad', 'A restrictive policy takes the insert away again', 'All restrictive policies have to say yes, and here one never does. Look at the policy that has <code>as restrictive</code> in it. We leave it alone, because somebody may have put it there on purpose.');

    /* what the error or the code asks for */
    var upsert = myCalls.some(function (c) { return c.op === 'upsert'; }), asks = false;
    if (myErr && myErr.kind === 'rls') {
      asks = true; if (myErr.using) want.update = true; else want.insert = true;
      if (myErr.using || by.insert[0] !== 1) want.select = true;
      else if (t.rls && !dark && usable && by.select[0] === 0 && !myCalls.some(function (c) { return c.returns; })) { want.select = true; add('returning', 'warn', 'The new row cannot be read back', 'The insert itself is allowed. If your code has <code>.select()</code> after <code>.insert()</code>, it also reads the new row, and without a <code>SELECT</code> policy the whole insert fails with this message.'); }
    }
    myCalls.forEach(function (c) { asks = true; if (c.op === 'insert' || c.op === 'upsert') want.insert = true; if (c.op === 'upsert' || c.op === 'update') want.update = true; if (c.op === 'delete') want['delete'] = true; if (c.returns || c.op !== 'insert' || !t.policies.length) want.select = true; });
    if (hint && !t.policies.length) CMDS.forEach(function (c) { want[c] = true; });
    if (t.rls === false && !t.policies.length) CMDS.forEach(function (c) { if (granted(m, t, c, 0) !== 0) want[c] = true; });
    if (t.guess) {
      var up = (myErr && myErr.using) || upsert, onlyUpd = !up && myCalls.length && myCalls.every(function (c) { return c.op === 'update' || c.op === 'delete'; });
      if (myErr && myErr.kind === 'grant') { want = {}; add('grant', 'bad', 'The role has no grant on this table', '“permission denied for table” comes before any policy is looked at. The role was never given the right to use the table at all. Newer Supabase projects do not grant it by themselves. ' + (myErr.view ? '<strong>Do not just grant it.</strong> This is a view, and a view normally reads with the rights of its owner, so it can show rows that the policies on the table would hide. Check first that the view was made with <code>security_invoker = true</code>, and then grant <code>select</code> only.' : '<strong>Check row-level security first.</strong> The grant gives every signed-in user the table as far as its policies allow. If row-level security is off, that is every row, to read, change and delete. We cannot see it from the error alone, so a patch here switches it on before any grant. With no policy the table then stays shut. Paste the <code>create table</code> SQL as well and you get the policies here.')); }
      else if (myErr && myErr.kind === 'rls') { if (up) want.insert = true; add('blocked', 'bad', up ? 'The upsert met a row that it may not change' : 'No policy allows this row to be written', up ? 'The message says <code>(USING expression)</code>. The row exists already, so the upsert became an update, and that needs an <code>UPDATE</code> policy as well as the <code>INSERT</code> one.' : 'Row-level security is on for ' + code(t.sql) + ' and no <code>INSERT</code> policy let this row through. A <code>SELECT</code> policy does not count for an insert.'); }
      else if (myCalls.length) { want.select = true; add('needs', 'warn', onlyUpd ? 'This call needs an UPDATE or DELETE policy, and a SELECT policy' : 'This call needs an INSERT policy' + (up ? ' and an UPDATE policy' : ''), onlyUpd ? 'Without them nothing is changed, and Supabase reports no error.' : 'Your app code does not show which policies exist. If this one is missing, the call fails with 42501.'); }
      if (myErr && myErr.kind === 'grant' && !myErr.view) { out.checkFirst = true; sql.push('alter table ' + t.sql + ' enable row level security;', 'grant select, insert, update, delete on table ' + t.sql + ' to authenticated;', '-- The table needs policies too. Paste its create table SQL in the box and you get them.'); }
    } else if (!dark && t.rls !== false && !t.policies.length) {
      add('zero', asks ? 'bad' : 'warn', 'Row-level security is on, and there is not one policy', (asks ? 'With no policy, Postgres refuses every new row with 42501 and shows an empty table to everybody.' : 'Nobody can read, add, change or delete rows through the API. If that is what you want, leave it.' + (usable && !several && !hint ? ' If each row belongs to a user, add the line <code>-- owner: ' + esc(show(owner)) + '</code> to the box, and you get the policies to read.' : '')));
    } else if (!dark && t.rls !== false && by.insert[0] === 0 && !stopper && !drop.some(function (p) { return p.cmd === 'insert' || p.cmd === 'all'; })) {
      var roles = permIns.length && permIns.every(function (p) { return !p.who[0]; }), only = live.length && live.every(function (p) { return p.kind === 'restrictive'; }), lvl = asks && want.insert ? 'bad' : 'warn', closed = by.insert.every(function (v) { return v === 0; });
      var tail = lvl === 'bad' || !closed ? '' : NOBODY + ' If your app has to add rows, paste the error or the line of code that fails, and you get a policy to read.' + (by.select[0] !== 0 && by.update[0] === 0 && by['delete'][0] === 0 ? ' Changing and deleting are closed too.' : '') + ' ';
      if (roles && !owner && !several) add('insertRole', 'warn', 'Only signed-out visitors can add rows', tail + 'The insert policy is for ' + code(permIns[0].roles.join(', ')) + '. A visitor who is signed in gets a 403. If both should work, run <code>alter policy ' + esc(q(permIns[0].name)) + ' on ' + esc(t.sql) + ' to anon, authenticated;</code>');
      else if (roles) add('insertRole', lvl, 'The insert policy is not for signed-in users', tail + 'It is limited to ' + code(permIns[0].roles.join(', ')) + '. Signed-in users send the role <code>authenticated</code>, so their insert fails.');
      else if (only) add('restrictive', lvl, 'There are only restrictive policies', tail + 'A restrictive policy can only take rights away. At least one permissive policy has to give them first.');
      else if (!permIns.length) add('insertMissing', lvl, 'No policy allows an insert', tail || 'There is a policy for ' + (join(live.map(function (p) { return p.cmd; }).filter(function (c, i, x) { return x.indexOf(c) === i; })) || 'something else') + ', and none for new rows. Every insert fails with “new row violates row-level security policy”.');
      else add('insertBlocked', lvl, 'The insert policy turns every row away', tail || 'As written, its condition is never true for the owner of the row.');
    }
    if (!dark && t.rls !== false && !t.guess && myErr && myErr.using && by.update[0] === 0 && !upsert) {
      if (live.some(function (p) { return p.kind === 'permissive' && (p.cmd === 'update' || p.cmd === 'all') && p.who[0] && p.u[0] !== 0; })) add('upsertRead', 'bad', 'The upsert cannot see the row that it has to change', 'The message says <code>(USING expression)</code>. The row exists already, so the upsert became an update. Postgres then needs a <code>SELECT</code> policy too, and no policy here lets the owner read.');
      else add('upsert', 'bad', 'The UPDATE policy is missing', 'The message says <code>(USING expression)</code>. The row exists already, so the upsert became an update, and no policy here lets the owner change a row.');
    }
    if (!dark && t.rls !== false && !t.guess) myCalls.forEach(function (c) {
      if (c.returns && by.select[0] === 0) add('returning', 'bad', 'insert().select() cannot read the row back', 'Your code asks for the new row right after saving it. That needs a <code>SELECT</code> policy, and without one the whole insert fails with the same 42501 message.');
      if (c.op === 'upsert' && by.update[0] === 0) add('upsert', 'bad', 'The upsert has no UPDATE policy', 'If the row exists already, an upsert is an update. It then fails with “(USING expression)” in the message.');
      if ((c.op === 'update' || c.op === 'delete') && by[c.op][0] === 0) add('noWrite', 'bad', 'No policy lets the owner ' + DOES[c.op] + ' a row', 'The call changes nothing, and Supabase reports no error.');
    });
    myCalls.forEach(function (c) { if ((c.op === 'insert' || c.op === 'upsert') && c.keys && c.keys.length && owner && c.keys.indexOf(owner) < 0 && !(col && col.dflt)) add('noOwnerSent', 'warn', 'Your code does not send ' + esc(owner), (t.guess ? 'If the column has no default, the' : 'The') + ' row arrives with an empty owner. Then <code>auth.uid() = ' + esc(owner) + '</code> is not true and the insert is refused.' + (usable ? ' If users write their own rows, the patch lets the database fill it in.' : '')); });
    if (!t.guess && !dark && by.select[0] === 0 && live.some(function (p) { return p.kind === 'permissive' && p.who[0] && (p.cmd === 'update' || p.cmd === 'delete'); })) add('noRead', 'warn', 'Changing and deleting do nothing here', 'Updates and deletes on ' + code(t.sql) + ' also need a <code>SELECT</code> policy. Without one they change nothing and report no error.');
    var shut = !t.guess && !grantErr && !dark && CMDS.filter(function (c) { return (t.rls === false || by[c][0] !== 0) && granted(m, t, c, 0) === 0; });
    if (shut && shut.length) add('noGrant', 'warn', 'Signed-in users have no grant to ' + join(shut.map(function (c) { return DOES[c]; }), 'or'), (t.acl.taken ? 'The SQL takes the right away from <code>authenticated</code> with <code>revoke</code>.' : 'Nothing in this SQL gives <code>authenticated</code> the right to use ' + code(t.sql) + (t.schema !== 'public' ? ', and Supabase does it by itself only in the schema <code>public</code>.' : '.')) + ' Postgres then answers “permission denied”, before it looks at a policy. If that is what you want, leave it.');

    /* build the patch. It gives a right only where the SQL, the error or the code shows that somebody wanted it. */
    if (grantErr && !dark && CMDS.every(function (c) { return t.acl.given[c] || (by[c][0] === 0 && by[c][1] === 0); })) grantErr = false; else if (grantErr) add('grant', 'bad', 'The role has no grant on this table', '');
    var hands = mine.some(function (x) { return x.id === 'recursion' || x.id === 'metadata' || x.id === 'authUsers'; }), kept = t.policies.filter(function (p) { return drop.indexOf(p) < 0; });
    taken = kept.map(function (p) { return p.name; });
    var bad = mine.some(function (x) { return x.level === 'bad' && x.id !== 'grant'; }), sim = { key: t.key, schema: t.schema, name: t.name, sql: t.sql, cols: t.cols, created: t.created, loose: t.loose, rls: true, policies: kept, all: t.all }, after = rulesSay(sim), closing = [], held = [];
    if (t.rls === false || (unseen && (t.policies.length || grantErr))) closing.push('alter table ' + t.sql + ' enable row level security;');
    drop.forEach(function (p) { closing.push('drop policy if exists ' + q(p.name) + ' on ' + t.sql + ';'); });
    CMDS.forEach(function (c) { if (want[c] && after[c][0] === 0) need[c] = true; });
    if ((need.update || need['delete']) && after.select[0] === 0) need.select = true;
    if (guard && !dark) ['insert', 'update', 'delete'].forEach(function (c) { if (need[c] && !(keep[c] && t.rls !== false)) { held.push(DOES[c]); delete need[c]; } });
    var wanted = CMDS.some(function (c) { return need[c]; }), ask = !t.guess && !hands && !dark && !usable && (wanted || held.length || !t.policies.length || several && drop.length);
    if (ask) {
      add('askOwner', bad || (elsewhere && !t.policies.length) ? 'bad' : 'warn', 'Which column holds the user?', several ? 'This table has more than one user column: ' + join(several.map(code)) + '. The right one depends on what the table is for, so we do not choose. Add a line such as <code>-- owner: ' + esc(show(several[0])) + '</code> with the column of the person who writes the row, and you get the policies to read.'
        : elsewhere ? code(elsewhere) + ' points to ' + code(t.cols[elsewhere].ref) + ', so it holds the ID of another table and not the ID of the signed-in user. We write no owner policy on it. If each row belongs to one user, add a column that references <code>auth.users</code> and paste the SQL again. If people reach the row through ' + code(t.cols[elsewhere].ref) + ', the policy has to look up there who belongs to it.'
        : owner ? code(owner) + ' has the type ' + code(col.type) + ', and that cannot hold a Supabase user ID. The column has to become a <code>uuid</code> first.'
        : 'We see no column for the user in ' + code(t.sql) + ', so we write no owner policy. If each row belongs to a user, run <code>alter table ' + esc(t.sql) + ' add column if not exists user_id uuid references auth.users (id) default auth.uid();</code> and paste the SQL again with that column. If everybody may read these rows, such as a price list, <code>create policy "Everybody reads" on ' + esc(t.sql) + ' for select using (true);</code> is enough.');
      need = {}; wanted = false;
    }
    if (held.length) add('guarded', bad ? 'bad' : 'warn', 'We write no policy that lets users ' + join(held, 'or') + ' rows here', power ? code(t.sql) + ' has the column ' + code(power) + '. A user who may write their own row may write that column too, and give themselves more rights. Let your server write this table with the <code>service_role</code> key.' : 'Another rule or function looks in ' + code(t.sql) + ' to decide who gets in' + (typeof asked === 'string' && m.tables[asked] ? ' to ' + code(m.tables[asked].sql) : '') + '. A user who may add their own row there lets themselves in. Let your server write this table with the <code>service_role</code> key.');
    bad = mine.some(function (x) { return x.level === 'bad' && x.id !== 'grant'; });
    if (dark || hands || (t.guess && myErr && myErr.kind === 'grant')) need = {};
    else if (bad || wanted || unseen || t.guess) {
      sql = closing.slice(); var sends = mine.some(function (x) { return x.id === 'noOwnerSent'; });
      if (usable && owner !== 'id' && !(col && col.dflt) && !foreign(t, owner) && (sends || (need.insert && myErr && !myErr.using && myErr.kind === 'rls'))) sql.splice(t.rls === false || unseen ? 1 : 0, 0, '-- Lets the app leave ' + owner + ' out. The database fills it in.\nalter table ' + t.sql + '\n  alter column ' + show(owner) + ' set default auth.uid()' + (ty === 'text' ? '::text' : '') + ';');
      if (wanted) CMDS.forEach(function (c) { if (need[c]) { sql.push(ownPolicy(t, c, owner, ty, taken)); sim.policies = sim.policies.concat(ownRule(c, owner, ty)); } });
      if (wanted) after = rulesSay(sim); // a new read policy can wake up a policy that could do nothing before
    }
    /* the grant: what the policies allow signed-in users, and nothing else */
    var allowed = CMDS.filter(function (c) { return after[c][0] !== 0 || after[c][1] !== 0; }), line = 'grant ' + allowed.join(', ') + ' on table ' + t.sql + ' to authenticated;';
    if (grantErr) {
      var safe = !hands && !dark && allowed.length && !(ask && !t.policies.length), issue = mine.filter(function (x) { return x.id === 'grant'; })[0];
      if (safe) { if (!sql.length) sql = closing.slice(); sql.push(line); }
      issue.why = '“permission denied for table” comes before any policy is looked at. The role was never given the right to use the table at all. Newer Supabase projects do not grant it by themselves. ' + (safe ? 'A patch can grant what the policies allow, and nothing else.' + (after.select[2] !== 0 ? ' Signed-out visitors have the role <code>anon</code>. If they should read this table, run <code>grant select on table ' + esc(t.sql) + ' to anon;</code> too.' : '') : '<strong>Repair the policies first.</strong> A grant gives every signed-in user the table as far as its policies allow, so we do not write it before they are right.');
    } else if (wanted && sql.length && t.schema === 'public' && !t.acl.taken && allowed.length && allowed.every(function (c) { return granted(m, t, c, 0) === 1; }) && !allowed.every(function (c) { return t.acl.given[c]; })) sql.push(line);
    if (assumed && sql.length && !(myErr && myErr.kind === 'grant' && t.guess)) out.assumed.push('We cannot see your columns, so the patch assumes that the owner is in ' + code(owner) + ' with the type <code>uuid</code>. Change the name if yours is different.' + (t.name === 'your_table' ? ' Put your table’s name in place of <code>your_table</code> too.' : ''));
    if (power && !held.length && t.policies.some(function (p) { return !p.broken && p.kind === 'permissive' && p.who[0] && p.cmd !== 'select' && p.cmd !== 'delete'; })) out.notes.push(code(t.sql) + ' has the column ' + code(power) + '. Somebody who may write their own row may write that column too, and give themselves more rights. Keep it in a table that only your server can write, or grant updates on the other columns only.');
    if (need.insert && !t.guess) { var ids = Object.keys(t.cols).filter(function (k) { return k !== owner && k !== 'id' && /_id$/.test(k); }); if (ids.length) out.notes.push('Whoever may add a row to ' + code(t.sql) + ' also chooses what goes in ' + join(ids.map(code)) + '. Check that this lets nobody into a group, a team or an order of others.'); }
    out.issues = out.issues.concat(mine); if (sql.length) patched.push({ t: t, need: need, parts: sql, before: t.guess ? null : a.cells, ungranted: !!(myErr && myErr.kind === 'grant') });
    var says = t.guess ? [] : grantWords(m, t); if (unseen && t.policies.length) says.unshift('Every policy on this table does nothing while row-level security is off, and this SQL does not switch it on.'); if (!dark && t.rls !== false && t.owners.length > 1 && a.why.select.concat(a.why.insert, a.why.update, a.why['delete']).concat('').some(function (y) { return y === 'which' || y === 'rule'; })) t.owners.forEach(function (o, n) {
      var x = t.each[n], can = CMDS.filter(function (c) { return x[c][0] === 1; }), not = CMDS.filter(function (c) { return x[c][0] === 0; }); function l(v, w) { return join(v.map(function (c) { return DOES[c]; }), w); }
      says.push((n ? '' : 'A row can name more than one user. ') + 'The person in ' + code(o) + ' can ' + (can.length ? l(can) + ' it' + (not.length ? ', and cannot ' + l(not, 'or') + ' it' : '') : 'not ' + l(not, 'or') + ' it') + '.');
    });
    if (!dark && t.rls !== false && t.owners.length > 1) { // one column alone that decides who may add
      var writer = t.owners.filter(function (o, n) { var x = t.each[n].insert; return x[0] === 1 && x[1] === 0; });
      if (writer.length === 1 && a.why.insert.indexOf('grant') < 0) says.push('To add a row, a signed-in user has to put their own id in ' + code(writer[0]) + '.');
    }
    if (dark) says.push('A line that we could not read can change these answers.');
    out.tables.push({ name: t.sql, guess: !!t.guess, access: t.guess ? null : a.cells, why: a.why, says: says, rls: t.rls, policies: t.policies.length, owner: owner, owners: t.owners });
  });

  if (!out.tables.length && !out.issues.length && !out.unread.length) out.kind = null;
  out.rlsUnseen = out.issues.some(function (i) { return i.id === 'rlsUnseen'; });
  /* who writes: ask for every table where the patch would let users write */
  var pre = function (x, many) { return many ? code(x.t.sql) + ': ' : ''; }, many = patched.length > 1 || out.tables.length > 1;
  function readBack(lists) { return build(src.sql.concat(split(lists.map(function (p) { return p.join('\n\n'); }).join('\n\n')).sql)); }
  function accessIn(model, x) { var t = model.tables[x.t.key]; if (!t || x.t.guess) return null; if (t.rls === null) t.rls = t.created ? false : null; facts(model, t); return { t: t, a: access(model, t) }; }
  var full = patched.length ? readBack(patched.map(function (x) { return x.parts; })) : null;
  patched.forEach(function (x) {
    var r = accessIn(full, x);
    x.writes = widens(x.parts, x.before, r && r.a.cells); if (!x.writes.length) return;
    x.opens = opens(x.t, r && r.a, x.writes, x.need); x.pick = picks[x.t.sql] === 'users' || picks[x.t.sql] === 'server' ? picks[x.t.sql] : null;
    out.choices.push({ table: x.t.sql, name: called(x.t), opens: x.opens, rule: SERVER_RULE, pick: x.pick });
  });
  var waiting = out.choices.some(function (c) { return !c.pick; });
  if (patched.length && !waiting) {
    var finals = patched.map(function (x) { return x.pick === 'server' ? serverOnly(x.parts) : x.parts; });
    patches = finals.filter(function (p) { return p.length; }).map(function (p) { return p.join('\n\n'); });
    var m2 = readBack(finals);
    patched.forEach(function (x, i) {
      var parts = finals[i], head = pre(x, many), r = accessIn(m2, x), server = x.pick === 'server', gives = granting(parts);
      if (x.pick === 'users') {
        out.says.push(head + 'After this, ' + x.opens + '. ' + SERVER_RULE);
        // Wider than before, for certain: the policies did not allow it, we do not see the table, or the error says that the grant is missing
        var wider = x.ungranted || !x.before || x.writes.some(function (c) { return x.before[c][0] !== 1 || r && r.a.cells[c][1] !== 0 && x.before[c][1] !== 1; });
        if (wider) out.wider.push(x.opens); else if (gives.length) out.granted.push(x.opens);
      }
      if (x.t.guess) {
        var l = server ? [] : CMDS.filter(function (c) { return x.need[c]; }).map(function (c) { return DOES[c]; });
        if (l.length) out.says.push(head + 'After this, every signed-in user can ' + join(l) + ' rows where ' + code(ownersOf(m2.tables[x.t.key] || x.t)[0] || 'user_id') + ' is their own id.', head + 'Policies that you have already stay as they are, and we cannot see them.');
        else if (gives.length) out.says.push(head + 'After this, signed-in users have the grant to ' + join(gives.map(function (c) { return DOES[c]; })) + '. With no policy, the table still stays shut.');
        else if (server) out.says.push(head + 'Policies that you have already stay as they are, and we cannot see them.');
      } else if (r) {
        out.says = out.says.concat(words(r.t, r.a, many));
      }
      if (server) {
        var still = r ? CMDS.filter(function (c) { return c !== 'select' && (r.a.cells[c][0] !== 0 || r.a.cells[c][1] !== 0); }) : [];
        out.says.push(head + 'This choice gives no policy and no grant, for reading either.' + (parts.length ? ' The SQL shown only closes: it switches row-level security on or takes an open rule away.' : ''));
        out.says.push(head + 'Only your server writes: this gives signed-in users no new right to add, change or delete rows in ' + called(x.t) + '. ' + SERVICE + (still.length ? ' What your SQL already has can still let users ' + join(still.map(function (c) { return DOES[c]; })) + ' rows there. Drop that policy if only your server should write.' : ''));
      }
      // Outside "public" the role also needs the schema itself
      var u = x.t.schema !== 'public' && x.t.schema !== 'storage' && parts.some(function (p) { return /enable row level security/.test(p); }) ? usage(m2, x.t.schema) : null;
      if (u && or3(u.authenticated, u['public']) !== 1) {
        var door = head + 'The role <code>authenticated</code> also needs the grant <code>usage</code> on the schema ' + code(x.t.schema) + ', and we do not see it. Without it the owner is still refused with “permission denied for schema” until a grant exists.';
        out.says.push(door); out.needsGrant.push(door);
      }
      if (!parts.length || x.t.guess && !server) return;
      if (gives.length) out.says.push(head + 'The role <code>authenticated</code> gets the grant on the table for this. Newer Supabase projects do not give it by themselves.');
      var missing = CMDS.filter(function (c) { return gives.indexOf(c) < 0 && !x.t.acl.given[c]; });
      if (missing.length && parts.some(function (p) { return /enable row level security/.test(p); })) {
        var need = head + 'If your project does not give grants by itself (newer Supabase projects do not), the owner is still refused with “permission denied for table” until a grant exists. This patch holds no grant to ' + join(missing.map(function (c) { return DOES[c]; }), 'or') + '.';
        out.says.push(need); out.needsGrant.push(need);
      } else if (!gives.length && !x.t.acl.taken && missing.length) out.says.push(head + 'The patch holds no grant. If signed-in users get “permission denied for table”, paste that error here too, and you get the grant.');
      if (x.t.acl.taken) out.says.push(head + 'The SQL above takes rights away with <code>revoke</code>. The patch does not give them back, so those roles still get “permission denied for table”.');
    });
  }
  return finish(out, patches);
}
function recursionIssue(n) { return { id: 'recursion', level: 'bad', title: 'A policy asks its own table', why: 'To check the policy on ' + code(n) + ', Postgres has to read ' + code(n) + ', which runs the policy again. It stops with 42P17, “infinite recursion”, and the API answers 500. Move the lookup into a <code>security definer</code> function in a private schema and call that from the policy. This one needs a look at your roles, so there is no ready patch.' }; }
function storageAnswer(out, call, err, picks) {
  var b = call ? call.bucket : 'your-bucket';
  out.kind = err ? 'error' : 'code';
  out.issues.push({ id: 'storage', level: err ? 'bad' : 'warn', table: 'storage.objects', title: err ? 'No policy allows this file upload' : 'This upload needs a policy on storage.objects', why: 'Files are rows in <code>storage.objects</code>, and Supabase refuses uploads until a policy there allows them. Policies on your own tables do not count.' });
  var adds = 'every signed-in user can then add files to the bucket ' + code(b) + ' in the folder that has their own id as its name', pick = picks['storage.objects'] === 'users' || picks['storage.objects'] === 'server' ? picks['storage.objects'] : null;
  out.choices.push({ table: 'storage.objects', name: 'the bucket ' + code(b), opens: adds, rule: SERVER_RULE, pick: pick });
  if (pick === 'server') out.says.push('Only your server writes: you get no policy. Upload the files through your server. ' + SERVICE);
  if (pick !== 'users') return finish(out, []);
  out.wider.push(adds);
  out.assumed.push((call ? '' : 'Put in the name of your bucket. ') + 'The patch expects the file path to start with the user’s ID, for example <code>&lt;user id&gt;/photo.png</code>.');
  out.says.push('After this, ' + adds + '. ' + SERVER_RULE);
  return finish(out, ['drop policy if exists "Users upload to their own folder" on storage.objects;\ncreate policy "Users upload to their own folder"\non storage.objects for insert\nto authenticated\nwith check (\n  bucket_id = \'' + b.replace(/'/g, "''") + '\'\n  and (storage.foldername(name))[1] = (select auth.uid())::text\n);']);
}
function finish(out, patches) {
  out.patch = patches.join('\n\n'); out.bad = out.issues.filter(function (i) { return i.level === 'bad'; }).length; out.warn = out.issues.length - out.bad;
  out.open = out.tables.reduce(function (n, t) { return n + (t.access ? CMDS.reduce(function (k, c) { return k + t.access[c].filter(function (v) { return v === '?'; }).length; }, 0) : 0); }, 0);
  out.byHand = out.issues.filter(function (i) { return i.level === 'bad' && /^(recursion|metadata|authUsers|restrictiveBlock|askOwner|twoParties|guarded)$/.test(i.id); }).length;
  return out;
}
function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
var api = { analyse: analyse, parse: function (text) { return build(split(String(text)).sql); }, esc: esc };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.KWRLS = api;
})(typeof window !== 'undefined' ? window : this);
