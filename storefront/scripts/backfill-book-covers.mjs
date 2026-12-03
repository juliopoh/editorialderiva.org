import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
import slugify from 'slugify';

const root = new URL('../', import.meta.url);
const envFile = new URL('../../.env.local', import.meta.url);
const envText = await fs.readFile(envFile, 'utf8');
const env = Object.fromEntries(envText.split(/\r?\n/).map(line => {
  const match = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)\s*$/);
  return match ? [match[1], match[2].replace(/^['"]|['"]$/g, '')] : null;
}).filter(Boolean));
const url = env.SUPABASE_URL;
const key = env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required in the repository .env.local.');

const [content, media] = await Promise.all([
  fs.readFile(new URL('src/data/content.json', root), 'utf8').then(JSON.parse),
  fs.readFile(new URL('src/data/media.json', root), 'utf8').then(JSON.parse),
]);
const headers = { apikey: key, Authorization: `Bearer ${key}`, 'content-type': 'application/json' };
const response = await fetch(`${url}/rest/v1/rpc/admin_list_books`, { method: 'POST', headers, body: '{}' });
if (!response.ok) throw new Error(`Unable to read books: ${response.status} ${(await response.text()).slice(0, 300)}`);
const books = await response.json();
let backfilled = 0;
const missing = [];

for (const book of books) {
  const existingCover = book.source_fields?.cover_url || '';
  if (existingCover.startsWith(`${url}/storage/v1/object/public/media/`)) continue;
  const legacy = content.books.find(item => slugify(item.title, { lower: true }) === book.slug)
    || content.books.find(item => item.id === book.contentful_id)
    || content.books.find(item => item.title === book.title);
  const source = legacy?.image?.startsWith('//') ? `https:${legacy.image}` : legacy?.image;
  const asset = media.find(item => item.source === source);
  const localPath = asset?.displayPath || asset?.path;
  if (!localPath) { missing.push(book.slug); continue; }
  const file = new URL(`public${localPath}`, root);
  const bytes = await fs.readFile(file).catch(() => null);
  if (!bytes) { missing.push(book.slug); continue; }

  const extension = localPath.endsWith('.webp') ? 'webp' : 'jpg';
  const digest = createHash('sha256').update(bytes).digest('hex').slice(0, 16);
  const objectPath = `catalog/books/${slugify(book.slug, { lower: true })}-${digest}.${extension}`;
  const upload = await fetch(`${url}/storage/v1/object/media/${objectPath}`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'content-type': extension === 'webp' ? 'image/webp' : 'image/jpeg', 'x-upsert': 'true' },
    body: bytes,
  });
  if (!upload.ok) throw new Error(`Cover upload failed for ${book.slug}: ${upload.status} ${(await upload.text()).slice(0, 300)}`);

  const coverUrl = `${url}/storage/v1/object/public/media/${objectPath}`;
  const update = await fetch(`${url}/rest/v1/rpc/admin_set_book_cover`, {
    method: 'POST', headers, body: JSON.stringify({ p_id: book.id, p_cover_url: coverUrl }),
  });
  if (!update.ok) throw new Error(`Cover record update failed for ${book.slug}: ${update.status} ${(await update.text()).slice(0, 300)}`);
  backfilled++;
  console.log(`Migrated cover: ${book.slug}`);
}

if (missing.length) throw new Error(`No matching local cover found for: ${missing.join(', ')}`);
console.log(`Cover migration complete: ${backfilled} books moved to Supabase media; existing Supabase covers preserved.`);
