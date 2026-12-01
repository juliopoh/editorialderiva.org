# Editorial Deriva

Editorial Deriva is a Chilean independent publishing project and online book catalogue.

The repository is being migrated from the legacy Gatsby + Contentful + Vercel stack to a smaller monorepo:

- `storefront/` — Astro static site, local catalogue data, cart UI, and Cloudflare Pages Functions.
- `supabase/` — PostgreSQL migrations and inventory tests for the hosted Supabase project.
- `scripts/` — Contentful export, media processing, and migration helpers.
- `docs/` — migration and inventory notes.

## Current deployment

- Site: [editorial-deriva.pages.dev](https://editorial-deriva.pages.dev)
- Cloudflare Pages project: `editorial-deriva`
- Supabase project: `lfidminyiqtdeodhmfbu`
- Production domain: `editorialderiva.org` (DNS cutover pending)

Cloudflare Pages serves the storefront and owns runtime checkout functions. Supabase stores the catalogue and enforces stock reservations. Supabase is not used as the application runtime.

## Local development

```bash
cd storefront
npm install
npm run dev
```

Build and verify the static site:

```bash
npm run check
npm run build
npm test
```

The root project also contains the Supabase CLI as a development dependency for migration work. Never commit `.env.local` or service-role/secret keys.

## Supabase

Apply migrations in numeric order:

```text
supabase/migrations/202612010001_inventory.sql
supabase/migrations/202612010002_catalog.sql
supabase/migrations/202612010003_public_catalog.sql
```

The public catalogue is exposed through read-only views. Inventory changes must go through the inventory RPCs, especially `adjust_inventory`, `reserve_inventory`, and `resolve_inventory`.

## Cloudflare deployment

From `storefront/`, after logging in with Wrangler:

```bash
npm run build
npx wrangler pages deploy dist --project-name editorial-deriva
```

The Pages secret `SUPABASE_SECRET_KEY` is required by `functions/api/checkout.ts`. Webpay integration is the next production step; payment credentials should be stored as Cloudflare secrets, never in source control.

## Migration status

The legacy Gatsby and Contentful files remain in this branch until the custom domain and payment flow are verified. After cutover, they can be removed in a separate cleanup pull request.
