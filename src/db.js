// A real PostgreSQL inside Node (PGlite). It lives in memory: stop the app and the notes are gone.
import { PGlite } from '@electric-sql/pglite';
import { readdir, readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);

export async function openDb() {
  const db = await PGlite.create();
  await db.exec(await readFile(new URL('local/supabase-local.sql', root), 'utf8'));
  const folder = new URL('supabase/migrations/', root);
  for (const file of (await readdir(folder)).filter(f => f.endsWith('.sql')).sort()) {
    await db.exec(await readFile(new URL(file, folder), 'utf8'));
  }
  return db;
}

// Run one statement the way Supabase's API does: inside a transaction, with the
// role and the claims of the person who sent the request.
export function queryAs(db, claims, sql, params) {
  return db.transaction(async tx => {
    await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims ?? { role: 'anon' })]);
    await tx.exec(`set local role ${claims ? 'authenticated' : 'anon'}`);
    return (await tx.query(sql, params)).rows;
  });
}
