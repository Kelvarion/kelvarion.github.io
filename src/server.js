// A tiny stand-in for the two parts of Supabase this app needs: sign-in, and the
// data API for one table. For local practice only.
import { createServer } from 'node:http';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { openDb, queryAs } from './db.js';

const quote = name => '"' + name.replaceAll('"', '""') + '"';

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export function createApp(db) {
  const secret = randomBytes(32); // new at every start, so old sign-ins stop working
  const b64 = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const sign = text => createHmac('sha256', secret).update(text).digest('base64url');

  function makeToken(user) {
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const text = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: user.id, role: 'authenticated', email: user.email, exp });
    return text + '.' + sign(text);
  }

  // The claims of the signed-in user, or null for a visitor who sent no token.
  function readToken(header) {
    if (!header) return null;
    const [head, payload, signature = ''] = header.replace(/^Bearer /i, '').split('.');
    const expected = Buffer.from(sign(head + '.' + payload)), given = Buffer.from(signature);
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) throw new HttpError(401, 'The token is not valid');
    const claims = JSON.parse(Buffer.from(payload, 'base64url'));
    if (claims.exp < Date.now() / 1000) throw new HttpError(401, 'The token is too old, sign in again');
    return claims;
  }

  async function readJson(req) {
    let text = '';
    for await (const chunk of req) {
      text += chunk;
      if (text.length > 20000) throw new HttpError(413, 'Too much text');
    }
    let value;
    try { value = JSON.parse(text); } catch { /* handled below */ }
    if (!value || typeof value !== 'object' || Array.isArray(value) || !Object.keys(value).length) {
      throw new HttpError(400, 'Send one JSON object');
    }
    return value;
  }

  // Made-up users on your own computer, so there is no password.
  async function signIn(req) {
    const { email } = await readJson(req);
    const [user] = (await db.query('select id, email from auth.users where email = $1', [String(email)])).rows;
    if (!user) throw new HttpError(400, 'There is no such user');
    return { access_token: makeToken(user), user };
  }

  async function notes(req, url, claims) {
    const id = url.searchParams.get('id');
    if (id !== null && !id.startsWith('eq.')) throw new HttpError(400, 'Use ?id=eq.<id>');
    const where = n => (id === null ? '' : ` where id = $${n}`);
    const idValue = id === null ? [] : [id.slice(3)];

    // As in Supabase, a write sends the rows back only when it is asked to
    // (supabase-js does that when you add .select()).
    const rowsBack = /return=representation/.test(req.headers.prefer ?? '');
    const write = async (status, sql, values) => {
      const rows = await queryAs(db, claims, sql + (rowsBack ? ' returning *' : ''), values);
      return rowsBack ? [status, rows] : [status === 201 ? 201 : 204];
    };

    if (req.method === 'GET') {
      return [200, await queryAs(db, claims, `select * from public.notes${where(1)} order by created_at desc`, idValue)];
    }
    if (req.method === 'DELETE') {
      return write(200, `delete from public.notes${where(1)}`, idValue);
    }
    const row = await readJson(req);
    const columns = Object.keys(row), values = Object.values(row);
    if (req.method === 'POST') {
      const places = columns.map((_, i) => '$' + (i + 1)).join(', ');
      return write(201, `insert into public.notes (${columns.map(quote).join(', ')}) values (${places})`, values);
    }
    const set = columns.map((name, i) => `${quote(name)} = $${i + 1}`).join(', ');
    return write(200, `update public.notes set ${set}${where(columns.length + 1)}`, [...values, ...idValue]);
  }

  return createServer(async (req, res) => {
    const send = (status, body) => {
      res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
      res.end(body === undefined ? undefined : JSON.stringify(body));
    };
    let claims = null;
    try {
      const url = new URL(req.url, 'http://localhost');
      if (req.method === 'GET' && url.pathname === '/') {
        const page = await readFile(new URL('../public/index.html', import.meta.url));
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        return res.end(page);
      }
      if (req.method === 'POST' && url.pathname === '/auth/v1/token') return send(200, await signIn(req));
      if (url.pathname === '/rest/v1/notes' && ['GET', 'POST', 'PATCH', 'DELETE'].includes(req.method)) {
        claims = readToken(req.headers.authorization);
        return send(...await notes(req, url, claims));
      }
      send(404, { message: 'Not found' });
    } catch (error) {
      if (error instanceof HttpError) return send(error.status, { message: error.message });
      // An error of the database has a code of five characters. The body is the database's
      // own error. The status follows PostgREST, the program behind Supabase's data API:
      // 42501 is 403 for a signed-in user and 401 for everybody else.
      if (/^[0-9A-Z]{5}$/.test(error.code ?? '')) {
        const status = error.code === '42501' ? (claims ? 403 : 401) : ['23503', '23505'].includes(error.code) ? 409 : 400;
        return send(status, { code: error.code, details: error.detail ?? null, hint: error.hint ?? null, message: error.message });
      }
      console.error(error);
      send(500, { message: 'The server failed, see its window' });
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT ?? 3000);
  createApp(await openDb()).listen(port, '127.0.0.1', () => console.log(`Open http://localhost:${port} (stop with Ctrl+C)`));
}
