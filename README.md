# K Art — pencil drawing portfolio

- Public gallery: https://masengesho2009.github.io/artgallery/
- Private management sign-in: https://masengesho2009.github.io/artgallery/admin/

The two routes are separate. Visitors never use the administrator session. On the public page, an anonymous read-only client retrieves explicitly published records and short-lived image links. The admin dashboard requires an existing Supabase login and membership in the existing studio admin allowlist; database and private storage policies enforce the same authorization independently.

## Manage the gallery
1. Visit the admin link and sign in with your existing gallery account.
2. Select **New artwork**, upload a JPEG, PNG, WebP or GIF (up to 10 MB), add title, medium/year and description.
3. Save as a private draft first. Review the work, then change its status to Published to share it. Use Drafts or Artworks to edit and unpublish.
4. Open the public gallery in a fresh tab to verify published works. Drafts never appear publicly. Published image URLs can remain usable for up to ten minutes after unpublishing.
5. If old drawings were saved in the same browser before cloud storage was enabled, the admin offers a private draft import. It does not publish or delete local originals.

Existing Supabase tables, auth and private bucket remain in place. No password or secret/service-role key is committed. Do not commit private photos or backup files to the public repository. Before publishing a photo, check that it contains no personal or location information you do not want to share.

Legacy admin HTML links redirect to the new admin routes. The public gallery intentionally has no admin link.
