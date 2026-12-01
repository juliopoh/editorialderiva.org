# Contentful migration

Requires Node 22. Credentials stay in ignored `.env.local`: `CONTENTFUL_SPACE_ID`, `CONTENTFUL_ACCESS_TOKEN`, and optionally `CONTENTFUL_ENVIRONMENT` (defaults to `master`). The exporter sends the token only in the Authorization header to Contentful's delivery API, follows cursor pagination and retries throttled/transient responses.

Run `node scripts/contentful/export.mjs` to snapshot published entries and asset metadata into ignored `migration-data/contentful.json`. This is not a full Contentful backup: it excludes unpublished drafts and does not download original asset files. Avoid editing/publishing during the final export because pages are not a transactional snapshot.

Run `node scripts/contentful/prepare.mjs` to validate references, prices and slug collisions, then generate `migration-data/import.sql` and `migration-data/report.json`. These local artifacts contain content, not credentials. Review the report before importing. All original localized fields are retained in JSON alongside the typed fields. The current space uses `en-US` for Spanish content; the first importer explicitly maps that locale.

Apply both migrations, in filename order, to a disposable PostgreSQL/Supabase database, then run `psql "$TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f migration-data/import.sql`. The import is transactional and can be repeated without resetting stock, changing established slugs, clearing migrated storage paths, or changing publication decisions. Source metadata and content are updated; do not reimport over newer editorial edits without reviewing the diff. Missing entries are not automatically deleted or unpublished.

The schema uses book author/category/collection arrays initially, reflecting the existing Contentful model. Separate author and collection entities can be introduced when their biographies, pages and editorial workflow are designed. ISBNs are stored as text. Books share their UUID with the inventory record. New records remain unpublished and inventory starts at zero; no stock counts are inferred.

Slug candidates are deliberately marked unverified: the old Gatsby route generator and slugify links may differ. Compare actual deployed URLs before cutover and create redirects where necessary. Embedded Markdown image URLs still point to Contentful; copy all needed originals to Supabase Storage and rewrite body URLs before retiring Contentful. Do not execute imported MDX as trusted code.

Both schemas are private with RLS and no anonymous policies. The storefront's published catalog access and admin authorization are separate upcoming work. No production import is performed by these scripts.

Validation: `node --test scripts/contentful/prepare.test.mjs`. Also validate SQL against a disposable database and repeat the import after a stock adjustment to ensure stock preservation.
