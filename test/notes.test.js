// Every test talks to the running app over HTTP, as the page does.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { createApp } from '../src/server.js';

const RLS_ERROR = {
  code: '42501',
  details: null,
  hint: null,
  message: 'new row violates row-level security policy for table "notes"'
};

let db, app, base, a, b;

async function call(user, method, path, body, prefer = '') {
  const headers = { prefer, ...(user && { authorization: 'Bearer ' + user.token }) };
  const res = await fetch(base + path, { method, headers, body: body && JSON.stringify(body) });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

async function signIn(email) {
  const { status, body } = await call(null, 'POST', '/auth/v1/token', { email });
  assert.equal(status, 200);
  return { id: body.user.id, token: body.access_token };
}

// What is really in the table, read as the owner of the database.
const stored = async () => (await db.query('select id, user_id, body from public.notes order by body')).rows;

before(async () => {
  db = await openDb();
  app = createApp(db);
  await new Promise(done => app.listen(0, '127.0.0.1', done));
  base = `http://127.0.0.1:${app.address().port}`;
  a = await signIn('user-a@example.com');
  b = await signIn('user-b@example.com');
});
beforeEach(() => db.exec('delete from public.notes'));
after(async () => { app.closeAllConnections(); app.close(); await db.close(); });

const rows = 'return=representation';
const save = (user, note, prefer) => call(user, 'POST', '/rest/v1/notes', note, prefer);

// One note of each user, saved through the app.
async function oneNoteEach() {
  const [noteA] = (await save(a, { user_id: a.id, body: 'note of A' }, rows)).body;
  const [noteB] = (await save(b, { user_id: b.id, body: 'note of B' }, rows)).body;
  return { noteA, noteB, before: await stored() };
}

test('each user saves a note and reads only their own', async () => {
  // Once as the page saves, without asking for the row back.
  assert.deepEqual(await save(a, { user_id: a.id, body: 'note of A' }), { status: 201, body: null });
  assert.deepEqual(await save(b, { user_id: b.id, body: 'note of B' }), { status: 201, body: null });
  for (const [user, body] of [[a, 'note of A'], [b, 'note of B']]) {
    const answer = await call(user, 'GET', '/rest/v1/notes');
    assert.equal(answer.status, 200);
    assert.deepEqual(answer.body.map(n => [n.user_id, n.body]), [[user.id, body]]);
  }
});

test('each user can change and delete their own note', async () => {
  const { noteA, noteB } = await oneNoteEach();
  const changed = await call(a, 'PATCH', `/rest/v1/notes?id=eq.${noteA.id}`, { body: 'changed by A' }, rows);
  assert.deepEqual([changed.status, changed.body.map(n => n.body)], [200, ['changed by A']]);
  const deleted = await call(b, 'DELETE', `/rest/v1/notes?id=eq.${noteB.id}`, null, rows);
  assert.deepEqual([deleted.status, deleted.body.map(n => n.id)], [200, [noteB.id]]);
  assert.deepEqual((await stored()).map(n => n.body), ['changed by A']);
});

test("nobody can read the other user's note, even with its id", async () => {
  const { noteA, noteB } = await oneNoteEach();
  assert.deepEqual(await call(a, 'GET', `/rest/v1/notes?id=eq.${noteB.id}`), { status: 200, body: [] });
  assert.deepEqual(await call(b, 'GET', `/rest/v1/notes?id=eq.${noteA.id}`), { status: 200, body: [] });
});

test("nobody can change or delete the other user's note", async () => {
  const { noteA, noteB, before } = await oneNoteEach();
  for (const [user, other] of [[a, noteB], [b, noteA]]) {
    const path = `/rest/v1/notes?id=eq.${other.id}`;
    assert.deepEqual(await call(user, 'PATCH', path, { body: 'not yours' }, rows), { status: 200, body: [] });
    assert.deepEqual(await call(user, 'DELETE', path, null, rows), { status: 200, body: [] });
  }
  assert.deepEqual(await stored(), before);
  // "Delete everything", with no id in the request, takes only the user's own note.
  await call(a, 'DELETE', '/rest/v1/notes');
  assert.deepEqual((await stored()).map(n => n.body), ['note of B']);
});

test("nobody can add a note in the other user's name", async () => {
  for (const [user, other] of [[a, b], [b, a]]) {
    const tries = [
      { user_id: other.id, body: 'in the name of the other' },
      { id: user.id, user_id: other.id, body: 'this one passed the old rule' }
    ];
    for (const note of tries) for (const prefer of ['', rows]) {
      assert.deepEqual(await save(user, note, prefer), { status: 403, body: RLS_ERROR });
    }
  }
  assert.deepEqual(await stored(), []);
});

test('nobody can hand their own note to the other user', async () => {
  const { noteA, before } = await oneNoteEach();
  const answer = await call(a, 'PATCH', `/rest/v1/notes?id=eq.${noteA.id}`, { user_id: b.id });
  assert.deepEqual(answer, { status: 403, body: RLS_ERROR });
  assert.deepEqual(await stored(), before);
});

test('signed out: nothing can be read, added, changed or deleted', async () => {
  const { noteA, before } = await oneNoteEach();
  const path = `/rest/v1/notes?id=eq.${noteA.id}`;
  for (const answer of [
    await call(null, 'GET', '/rest/v1/notes'),
    await save(null, { user_id: a.id, body: 'no name' }),
    await call(null, 'PATCH', path, { body: 'no name' }),
    await call(null, 'DELETE', path)
  ]) assert.deepEqual([answer.status, answer.body.code], [401, '42501']);
  assert.deepEqual(await stored(), before);
});

test('signed out: still nothing when the table is open to "anon"', async () => {
  // Many Supabase projects give the role "anon" every right on a new table. Then the
  // rules alone must keep a visitor out.
  const { before } = await oneNoteEach();
  await db.exec('grant all on public.notes to anon');
  try {
    assert.deepEqual(await call(null, 'GET', '/rest/v1/notes'), { status: 200, body: [] });
    assert.deepEqual(await save(null, { user_id: a.id, body: 'no name' }), { status: 401, body: RLS_ERROR });
    await call(null, 'PATCH', '/rest/v1/notes', { body: 'no name' });
    await call(null, 'DELETE', '/rest/v1/notes');
    assert.deepEqual(await stored(), before);
  } finally {
    await db.exec('revoke all on public.notes from anon');
  }
});

test('a changed token is refused', async () => {
  const [head, , signature] = a.token.split('.');
  const claims = Buffer.from(JSON.stringify({ sub: b.id, role: 'authenticated', exp: 9999999999 })).toString('base64url');
  assert.equal((await call({ token: [head, claims, signature].join('.') }, 'GET', '/rest/v1/notes')).status, 401);
});
