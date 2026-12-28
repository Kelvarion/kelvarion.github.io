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

test('the fault: a signed-in user saves a note and gets 403', async () => {
  for (const user of [a, b]) {
    const answer = await call(user, 'POST', '/rest/v1/notes', { user_id: user.id, body: 'my note' });
    assert.equal(answer.status, 403);
    assert.deepEqual(answer.body, RLS_ERROR);
  }
  assert.deepEqual(await stored(), []);
});

test('the sign-in itself works: reading answers 200 with an empty list', async () => {
  assert.deepEqual(await call(a, 'GET', '/rest/v1/notes'), { status: 200, body: [] });
});

test("the same rule lets a note in under the other user's name", async () => {
  // The rule looks at "id". A user who sends their own user id as the id of the note
  // passes, whatever is in "user_id".
  const answer = await call(a, 'POST', '/rest/v1/notes', { id: a.id, user_id: b.id, body: 'written by A' });
  assert.equal(answer.status, 201);
  assert.deepEqual(await stored(), [{ id: a.id, user_id: b.id, body: 'written by A' }]);
});

test('signed out: 401 for saving and for reading', async () => {
  const save = await call(null, 'POST', '/rest/v1/notes', { user_id: a.id, body: 'no name' });
  const read = await call(null, 'GET', '/rest/v1/notes');
  assert.deepEqual([save.status, save.body.code], [401, '42501']);
  assert.deepEqual([read.status, read.body.code], [401, '42501']);
});
