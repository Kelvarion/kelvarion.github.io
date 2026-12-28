# Practice app: a signed-in user gets 403 when saving a note

A small practice app with one planted fault, and its fix. In the first commit sign-in
works and reading works, but saving a note answers 403 with this error, the same one a
Supabase project gives:

```json
{"code":"42501","details":null,"hint":null,"message":"new row violates row-level security policy for table \"notes\""}
```

We built it to show this fault and its fix. It is not client work.

## Run it

You need Node 20 or newer. You do not need a Supabase account or Docker.

```
git clone --single-branch -b practice-app-supabase-403 https://github.com/Kelvarion/kelvarion.github.io practice-app
cd practice-app
npm install
npm start
npm test
```

Open http://localhost:3000, sign in as one of the two made-up users, write a note
and press "Save note". Notes live in memory: stop the app and they are gone.

To see the fault, go back one commit with `git checkout HEAD~1` and start the app again.
`git checkout practice-app-supabase-403` brings the fix back.

## The fault

This is the insert rule in `supabase/migrations/20261228030000_create_notes.sql`:

```sql
create policy "Users can add their own notes"
  on public.notes for insert to authenticated
  with check ((select auth.uid()) = id);
```

`id` is the id of the note, a new random value each time. It is never the id of the
user, so the database refuses every normal save. The owner of the note is in `user_id`.

**Why we planted this one.** Two causes of this error are easy to meet in a first or
generated app: the app leaves `user_id` out, or the rule names the wrong column. We took
the second. `auth.uid() = id` is right for a `profiles` table, where the row's id is the
user's id, and Supabase's own guide uses it there
([Managing user data](https://supabase.com/docs/guides/auth/managing-user-data)).
Copied to a table where each row has its own id, it is wrong. It is also hard to see:
the app sends the right `user_id`, the rule has a good name, and the error does not say
which column was compared. We have not counted which cause is more common.

The rule is wrong in the other direction too. A user who sends their own user id as the
`id` of the note may put anybody in `user_id`. The tests of the first commit show both.

## The fix

One rule, in one new migration, `supabase/migrations/20261228033000_fix_notes_insert_policy.sql`.
The app did not change.

```sql
alter policy "Users can add their own notes"
  on public.notes
  with check ((select auth.uid()) = user_id);
```

Do not switch row level security off and do not use `with check (true)`. Both make the
error go away, and both let a user save notes in somebody else's name.

`npm test` proves the fix with two users: each saves, reads, changes and deletes their own
notes. Neither can read, change or delete the other's, or add a note in the other's name.
A signed-out visitor gets nothing.

## What is real here and what is not

- The database is a real PostgreSQL, run inside Node by
  [PGlite](https://github.com/electric-sql/pglite). The rules and the error text are its own.
- `local/supabase-local.sql` makes a small copy of what a Supabase project already has: the roles
  `anon` and `authenticated`, the table `auth.users` and the function `auth.uid()`.
- `src/server.js` stands in for Supabase's sign-in and data API. It sets the role and the
  claims for each request. For error 42501 it answers 403 to a signed-in user and 401 to
  everybody else, as [PostgREST](https://docs.postgrest.org/en/stable/references/errors.html) does.
- It was not run on a hosted Supabase project.
- The sign-in has no password. Use this app for practice only.

## License

MIT, Kelvarion. PGlite has its own license (Apache-2.0).
