-- The insert rule compared the user with the id of the note. It must compare the
-- user with the owner of the note.
alter policy "Users can add their own notes"
  on public.notes
  with check ((select auth.uid()) = user_id);
