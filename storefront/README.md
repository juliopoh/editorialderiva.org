# Storefront

Astro static storefront with Cloudflare Pages Functions. Node 22.12+ is required.

## Local development

From this directory, install dependencies and run the site:

```sh
npm ci
npm run dev
```

The repository-root `.env.local` must contain `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`. The dev server, type check, and production build fetch published books and posts from Supabase before starting. The generated content file is temporary and ignored by Git.

## Content and media

Supabase stores the catalog, inventory, orders, covers, post images, and downloadable files. The public `media` bucket serves published media; the admin uploader stores new book covers and post images there. Article Markdown is sanitized before rendering.

Book and note saves stay in Supabase until an admin selects **Publicar cambios**. A shared database revision counter lets all admins see pending edits; one Cloudflare build syncs the combined catalog. Apply the batch-publishing migration in `../supabase/migrations/202612050004_batched_catalog_publishing.sql` before deploying the admin changes.

## Commands

```sh
npm run dev
npm run check
npm run build
npm test
```

## Deployment

Cloudflare Pages uses this directory as its root, runs `npm run build`, and publishes `dist/`. Pages Functions in `functions/api/` handle availability, admin operations, checkout, and Webpay callbacks. Required secrets are configured in the Cloudflare project, not in source control.
