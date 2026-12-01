# Editorial Deriva storefront

Astro 6 static rebuild. The legacy Gatsby application at the repository root is unchanged. Node 22.12+ is required; the current machine runs 22.23.2. Astro 7 requires a newer Node patch, so this build uses 6.4.8.

```sh
cd storefront
npm ci
npm run dev
npm run check
npm run build
node scripts/verify-build.mjs
```

The build uses committed, published content and local media. It does not require Contentful credentials at build time. It contains 28 books, 15 articles, home, about, catalog, blog index, a selection page, 404, and sitemap. Original paths were compared with the live catalog/blog indexes and recorded in `src/data/legacy-routes.json`.

From the repository root, refresh content and images with:

```sh
node scripts/contentful/export.mjs
node scripts/contentful/storefront.mjs
node scripts/contentful/media.mjs
node scripts/contentful/optimize-media.mjs
```

Media provenance, original hashes and optimized paths are in `src/data/media.json`. 54 files were downloaded: 52 asset records plus two additional embedded URLs. Original files are preserved; WebP display copies total approximately 3 MB. Article Markdown is sanitized rather than executed as MDX. The display merges the duplicate `Poesia`/`Poesía` category labels; source data is preserved.

The selection uses a new localStorage key and never imports old cart prices. Quantity, subtotal, removal and persistence work locally. Contact links open a draft in the visitor's email client; the site sends nothing itself. Selection is not a stock reservation or a paid order. Hosted Supabase, Webpay, inventory enforcement, the authenticated admin and Cloudflare deployment remain separate integration work; do not replace the production shop yet.

Backend handoff: apply Supabase migrations `202612010001` through `202612010003` in order. Set `published = true` only for reviewed records and enter real stock through `adjust_inventory`; the public catalog view exposes calculated availability. Cloudflare Pages Functions under `functions/` own checkout and Webpay callbacks; set `SUPABASE_SECRET_KEY` as a Cloudflare secret. The current public callback origin is `https://editorialderiva.org`. Supabase CLI remains repository tooling for migrations, not runtime hosting.

For Cloudflare Pages, use root directory `storefront`, build command `npm run build`, output directory `dist`, and Node 22.23.2 or a compatible newer runtime. No Cloudflare project or deployment was created. Verify special-character blog paths on the chosen hosting platform before domain cutover.

Validation: Astro type diagnostics (zero errors/warnings), production build (49 HTML pages), 1,286 local link/asset checks, all 43 legacy book/article paths, and no remote Contentful media in generated HTML. Browser checks covered search/no-results, adding a book, quantity change, reload persistence and removal. Homepage visually inspected at 390px and 1440px with no horizontal overflow. Further browser checks were interrupted by debugger synchronization timeouts. Independent review could not run due to the agent quota; the builder reviewed the available screenshots directly.
