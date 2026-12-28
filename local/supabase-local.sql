-- A hosted Supabase project already has these things. This file makes a small
-- copy of them, so that the migrations run on a plain PostgreSQL.
-- Do not run this file on a real Supabase project.

create role anon nologin noinherit;
create role authenticated nologin noinherit;

create schema auth;
grant usage on schema auth, public to anon, authenticated;

create table auth.users (
  id uuid primary key,
  email text not null unique
);

-- The id of the signed-in user, read from the claims of the request.
create function auth.uid() returns uuid language sql stable as $$
  select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid
$$;

-- Two made-up users.
insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'user-a@example.com'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'user-b@example.com');
