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

Published books and posts are fetched from Supabase before `dev`, `check`, and `build`. Set `SUPABASE_URL` and `SUPABASE_SECRET_KEY` in the environment, or add `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to the repository-root `.env.local`. The sync writes an ignored, temporary `src/data/generated-content.json` consumed by Astro; catalog content is not checked into the repository. Cloudflare Pages supplies the build variables for production deployments.

From the repository root, refresh content and images with:

```sh
node scripts/contentful/export.mjs
node scripts/contentful/storefront.mjs
node scripts/contentful/media.mjs
node scripts/contentful/optimize-media.mjs
```

Media provenance, original hashes and optimized paths are in `src/data/media.json`. 54 files were downloaded: 52 asset records plus two additional embedded URLs. Original files are preserved; WebP display copies total approximately 3 MB. Article Markdown is sanitized rather than executed as MDX. The display merges the duplicate `Poesia`/`Poesía` category labels; source data is preserved.

The selection cart persists locally. Stock availability and catalog records come from Supabase; Cloudflare Pages Functions handle checkout and Webpay callbacks. Product inquiries open WhatsApp.

Supabase stores the catalog and inventory. Cloudflare Pages Functions under `functions/` own checkout and Webpay callbacks; set `SUPABASE_SECRET_KEY` as a Cloudflare secret. The current public callback origin is `https://editorialderiva.org`. Supabase CLI remains repository tooling for migrations, not runtime hosting.

Cloudflare Pages is connected to this repository. Use root directory `storefront`, build command `npm run build`, output directory `dist`, and Node 22.23.2 or a compatible newer runtime. Pushes to `main` deploy to the Pages preview domain; the custom domain remains disconnected until launch.

Validation: Astro type diagnostics (zero errors/warnings), production build (49 HTML pages), 1,286 local link/asset checks, all 43 legacy book/article paths, and no remote Contentful media in generated HTML. Browser checks covered search/no-results, adding a book, quantity change, reload persistence and removal. Homepage visually inspected at 390px and 1440px with no horizontal overflow. Further browser checks were interrupted by debugger synchronization timeouts. Independent review could not run due to the agent quota; the builder reviewed the available screenshots directly.
