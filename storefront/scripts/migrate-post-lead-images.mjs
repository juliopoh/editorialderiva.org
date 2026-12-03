import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
import slugify from 'slugify';

const root = new URL('../', import.meta.url);
const envText = await fs.readFile(new URL('../../.env.local', import.meta.url), 'utf8');
const env = Object.fromEntries(envText.split(/\r?\n/).map(line => {
  const match = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)\s*$/);
  return match ? [match[1], match[2].replace(/^['"]|['"]$/g, '')] : null;
}).filter(Boolean));
const { SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key } = env;
if (!url || !key) throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required in the repository .env.local.');

const media = JSON.parse(await fs.readFile(new URL('src/data/media.json', root), 'utf8'));
const headers = { apikey: key, Authorization: `Bearer ${key}`, 'content-type': 'application/json' };
const response = await fetch(`${url}/rest/v1/rpc/admin_list_posts`, { method: 'POST', headers, body: '{}' });
if (!response.ok) throw new Error(`Unable to read posts: ${response.status} ${(await response.text()).slice(0, 300)}`);
const posts = await response.json();
let migrated = 0;
const missing = [];
const plan = [];

for (const post of posts) {
  const body = String(post.body_markdown || '');
  const match = /!\[([^\]]*)\]\(([^)]+)\)/.exec(body);
  if (!match) { missing.push(`${post.slug}: no Markdown image`); continue; }
  const imageArgument = match[2].trim();
  const imageUrl = imageArgument.match(/^<?([^\s>]+)/)?.[1];
  const source = imageUrl?.startsWith('//') ? `https:${imageUrl}` : imageUrl;
  const asset = media.find(item => item.source === source);
  const localPath = asset?.displayPath || asset?.path;
  if (!asset || !localPath) { missing.push(`${post.slug}: image missing from media map`); continue; }

  const file = new URL(`public${localPath}`, root);
  const bytes = await fs.readFile(file).catch(() => null);
  if (!bytes) { missing.push(`${post.slug}: cached image file not found`); continue; }

  const extension = localPath.endsWith('.webp') ? 'webp' : 'jpg';
  const digest = createHash('sha256').update(bytes).digest('hex').slice(0, 16);
  const objectPath = `posts/${slugify(post.slug, { lower: true })}-${digest}.${extension}`;
  const existingCover = post.source_fields?.cover_url || '';
  const coverUrl = existingCover.startsWith(`${url}/storage/v1/object/public/media/`)
    ? existingCover
    : `${url}/storage/v1/object/public/media/${objectPath}`;

  const imageStart = match.index;
  const imageEnd = imageStart + match[0].length;
  const lineStart = body.lastIndexOf('\n', imageStart - 1) + 1;
  const lineEndAt = body.indexOf('\n', imageEnd);
  const lineEnd = lineEndAt === -1 ? body.length : lineEndAt;
  const standalone = !body.slice(lineStart, imageStart).trim() && !body.slice(imageEnd, lineEnd).trim();
  const removeStart = standalone ? lineStart : imageStart;
  const removeEnd = standalone ? (lineEndAt === -1 ? imageEnd : lineEndAt + 1) : imageEnd;
  const nextBody = body.slice(0, removeStart) + body.slice(removeEnd);
  const cleanedBody = removeStart === 0 ? nextBody.trimStart() : nextBody;
  if (!cleanedBody.trim()) { missing.push(`${post.slug}: removing the image would leave an empty body`); continue; }
  plan.push({ post, body, bytes, extension, objectPath, existingCover, coverUrl, cleanedBody });
}

if (missing.length) throw new Error(`Some posts need manual review:\n${missing.join('\n')}`);

for (const { post, bytes, extension, objectPath, existingCover, coverUrl, cleanedBody } of plan) {

  if (!existingCover.startsWith(`${url}/storage/v1/object/public/media/`)) {
    const upload = await fetch(`${url}/storage/v1/object/media/${objectPath}`, {
      method: 'POST',
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'content-type': extension === 'webp' ? 'image/webp' : 'image/jpeg', 'x-upsert': 'true' },
      body: bytes,
    });
    if (!upload.ok) throw new Error(`Cover upload failed for ${post.slug}: ${upload.status} ${(await upload.text()).slice(0, 300)}`);
  }

  const save = await fetch(`${url}/rest/v1/rpc/admin_save_post`, {
    method: 'POST', headers,
    body: JSON.stringify({ p_id: post.contentful_id, p_data: {
      slug: post.slug, title: post.title, authors: post.authors || [], published_at: post.published_at,
      description: post.description || '', body_markdown: cleanedBody, published: post.published,
      cover_url: coverUrl,
    } }),
  });
  if (!save.ok) throw new Error(`Post update failed for ${post.slug}: ${save.status} ${(await save.text()).slice(0, 300)}`);
  migrated++;
  console.log(`Moved lead image to cover: ${post.slug}`);
}

if (missing.length) throw new Error(`Some posts need manual review:\n${missing.join('\n')}`);
console.log(`Post cover migration complete: ${migrated} posts updated.`);
