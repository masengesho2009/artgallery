# Shared artwork setup

This phase uses the existing Supabase Auth project from `supabase-config.js`.
No service-role or secret key belongs in these HTML or JavaScript files.

## Activation checklist

1. In the existing project, review and apply
   `migrations/20261214_studio_artworks.sql` in the SQL Editor (one time).
   It creates the two studio tables and a **private** image bucket, without
   changing existing authentication or gallery data. If names already exist,
   stop and inspect them rather than overwriting them.
2. In Authentication → Users, verify the intended administrator's existing
   user UUID. Only the project owner should run the following statement with
   the actual confirmed UUID substituted:

   ```sql
   insert into public.studio_admins (user_id)
   values ('REPLACE_WITH_CONFIRMED_AUTH_USER_UUID'::uuid)
   on conflict do nothing;
   ```

   Do not grant membership to all authenticated accounts.
3. Test with the existing admin, an authenticated non-admin and an anonymous
   visitor. Admin CRUD should succeed; non-admin writes and private draft
   access should fail. Published metadata and corresponding image access
   should succeed for anonymous visitors. Verify bucket privacy and inspect
   all existing storage policies for overlapping access before activation.
4. Set `enabled = true` in `studio-cloud.js`, commit, deploy and verify the
   admin dashboard and public gallery. Until then the current local
   workspace remains available.
5. Use **Import local artwork as drafts** in the same browser where old
   artwork was saved. Local data is preserved and nothing imported publishes
   automatically. Review each draft before publishing. Existing hard-coded
   gallery sample entries remain visible and unchanged.

## Behavior and limitations

- Only allowlisted authenticated users can modify artwork metadata or files.
- The public gallery explicitly selects published records.
- Image files are private; the SDK issues signed URLs for accessible images
  for ten minutes. Old signed URLs may remain valid until expiry even after
  unpublishing. This is not an immediate revocation mechanism.
- If an upload's final metadata write fails, the unreferenced image stays
  private. Failed cleanup can leave private orphan images; inspect Storage
  before deleting any orphan. File replacement uses new paths, not overwrites.
- The current frontend lists up to the Supabase API response limit; add
  pagination before the collection grows beyond it.
- The cloud feature must stay disabled until actual database tests pass.
