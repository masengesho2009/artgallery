# K Art | Masengesho Keddy Heroise

- Portfolio: https://keddy-art.vercel.app/
- Admin: https://keddy-art.vercel.app/admin/
- Fallback: https://keddy-pencil.vercel.app/ (same deployment, not an independent host)

## Edit and preview

Use Node 22+ and Python 3. In Codespaces run:

    git pull --ff-only origin main
    npm ci
    npm test
    npm run build
    python3 -m http.server 8000 --directory dist

Open Ports → 8000 → Open in Browser. Append /admin/ for sign-in. Rebuild after edits.
The preview uses the same live database. Do not publish test records.

## Project map

- index.html: quote, artist story and contacts.
- gallery/: sunset background, responsive layout, collection reader and artwork viewer.
- admin/: sign-in, session checks, dashboard, uploads and private drafts.
- shared/config.js: browser-safe project URL and publishable key only. Never use service credentials.
- assets/: pencil photograph. The sunset is embedded in gallery/art.css.
- scripts/build.cjs: copies only allowed files into dist and serves the pinned Supabase client locally.
- supabase/migrations/: original database setup. Do not run the initial migration again on the existing project.
- tests/: adapter tests and browser tests. Browser tests intercept Supabase calls, not real data.
- admin-login.html and admin-dashboard.html: compatibility redirects for older bookmarks.

## Manage the collection

Use an authorized account. Choose New artwork, enter title and medium/year, add an optional
description (2,000 characters), and choose an image (JPEG, PNG, WebP or GIF, up to 10 MB).
Save as Draft first. Review the photo for personal details, then Edit → Publish to public gallery
→ Save artwork. Check the public collection while signed out. Use Draft again to unpublish.
Existing signed URLs may work for ten minutes. Delete is permanent.
Local imports can only read the original browser and origin, not another host.

## Release checks

Run npm run build, npx playwright install chromium, then npm run test:browser.
Vercel builds main into dist. Preview branches do not replace production.
Keep the production URL, not a protected preview URL, in applications.
Test the gallery on another network, including opening a drawing and checking the description.
DNS errors occur before the app loads. Both Vercel names share the same parent domain.
If only the managed network fails, contact its administrator. If the site loads but the collection
shows Retry, check Supabase connectivity, row policies and bucket permissions. Never make the bucket public.
