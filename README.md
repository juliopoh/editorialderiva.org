# Editorial Deriva

An online catalogue and shop for an independent Chilean publisher.

## Architecture

- `storefront/` — Astro static site and Cloudflare Pages Functions for admin, checkout, inventory availability, and Webpay.
- `supabase/` — database migrations and inventory validation scripts.
- `docs/` — current operating notes.

Supabase is the source of truth for books, posts, stock, orders, covers, and post media. The Astro build fetches published content and emits static pages. Cloudflare Pages serves those pages and runs the API functions. Contentful and the old Gatsby/Vercel app are not part of the active project.

## Local development

Create repository-root `.env.local` with `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`, then:

```sh
cd storefront
npm ci
npm run dev
```

`npm run check` and `npm run build` sync the current catalogue from Supabase first. Never commit `.env.local` or service keys.

## Database

Migration files are in `supabase/migrations/`. The Supabase CLI is installed with the storefront tools; invoke it from the repository root as `./storefront/node_modules/.bin/supabase`. Stock changes must go through the inventory RPCs so reservations and movement history stay consistent.

## Cloudflare Pages

The `editorial-deriva` Pages project builds from `storefront/` with `npm run build` and output directory `dist`. Pushes to `main` trigger deployment. Configure `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `WEBPAY_COMMERCE_CODE`, and `WEBPAY_API_KEY` in Cloudflare; the admin's explicit batch-publish action uses `CATALOG_DEPLOY_HOOK_URL`. Saving books or notes updates Supabase without starting a build; select **Publicar cambios** when the saved edits are ready to go live. Apply `202612050004_batched_catalog_publishing.sql` before deploying this feature. Cloudflare Access protects `/admin/`.

The public Pages URL is `https://editorial-deriva.pages.dev`. The custom domain remains disconnected until launch.
