import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import slugify from 'slugify';

const root = path.dirname(fileURLToPath(import.meta.url));
const content = JSON.parse(await fs.readFile(path.join(root, '../src/data/generated-content.json'), 'utf8'));
const outputRoot = path.join(root, '../public/share-previews');

async function readImage(source) {
  if (/^https?:\/\//i.test(source)) {
    const response = await fetch(source);
    if (!response.ok) throw new Error(`Image request returned ${response.status}: ${source}`);
    return Buffer.from(await response.arrayBuffer());
  }
  return fs.readFile(path.join(root, '../public', source.replace(/^\/+/, '')));
}

async function generate(items, section, fit) {
  const destination = path.join(outputRoot, section);
  await fs.mkdir(destination, { recursive: true });
  for (const item of items) {
    const filename = `${item.slug}.jpg`;
    try {
      const input = await readImage(item.image || '/logo.svg');
      await sharp(input)
        .rotate()
        .resize(1200, 630, { fit, position: 'attention', background: '#f2f2f2' })
        .flatten({ background: '#f2f2f2' })
        .jpeg({ quality: 86, mozjpeg: true })
        .toFile(path.join(destination, filename));
    } catch (error) {
      console.warn(`Could not create ${section}/${filename}: ${error.message}`);
    }
  }
}

await Promise.all([
  generate(content.books.map(book => ({ ...book, slug: book.slug || slugify(book.title.toLowerCase()) })), 'books', 'contain'),
  generate(content.posts.map(post => ({ ...post, slug: slugify(post.title, { lower: true }) })), 'notes', 'cover'),
]);
console.log(`Created share previews for ${content.books.length} books and ${content.posts.length} notes.`);
