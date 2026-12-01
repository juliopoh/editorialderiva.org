import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
export function slug(title) {
  return title.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
}
const quote = value => value == null ? 'NULL' : "'" + String(value).replaceAll("'", "''") + "'";
const json = value => quote(JSON.stringify(value)) + '::jsonb';
const array = value => 'ARRAY[' + value.map(quote).join(',') + ']::text[]';
function field(entry, name, fallback) { return entry.fields[name]?.['en-US'] ?? fallback; }
function strings(value) {
  if (value == null) return [];
  const result = typeof value === 'string' ? [value] : value;
  if (!Array.isArray(result) || result.some(v=>typeof v !== 'string')) throw new Error('Expected string or string array');
  return result;
}
function required(value, label) { if (typeof value !== 'string' || !value.trim()) throw new Error(`Missing ${label}`); return value; }
function positive(value, label) { if(value != null && (typeof value !== 'number' || !Number.isFinite(value) || value <= 0)) throw new Error(`Invalid ${label}`); return value; }
function upsert(table, columns, values, conflict, preserve=[]) {
  const updates=columns.filter(c=>c!==conflict && !preserve.includes(c)).map(c=>`${c}=excluded.${c}`).join(',');
  return `insert into ${table} (${columns.join(',')}) values (${values.join(',')}) on conflict (${conflict}) do update set ${updates};`;
}
export function prepare(snapshot) {
  const statements=['begin;', 'set local standard_conforming_strings = on;'];
  const assets=new Set(); const routes=[]; const seen=new Set();
  for(const a of snapshot.assets) {
    if(assets.has(a.sys.id)) throw new Error('Duplicate asset ID');
    assets.add(a.sys.id);
    const f=field(a,'file');
    if(!f?.url || !f.contentType || !f.fileName) throw new Error(`Missing asset file: ${a.sys.id}`);
    const url=new URL(f.url.startsWith('//')?'https:'+f.url:f.url);
    if(url.protocol!=='https:') throw new Error('Asset requires HTTPS');
    statements.push(upsert('catalog.assets', ['contentful_id','title','description','source_url','content_type','original_filename','details','source_fields'], [quote(a.sys.id),quote(field(a,'title','')),quote(field(a,'description')),quote(url.href),quote(f.contentType),quote(f.fileName),json(f.details||{}),json(a.fields)],'contentful_id'));
  }
  const counts={books:0,posts:0,assets:assets.size};
  for(const e of snapshot.entries) {
    const type=e.sys.contentType.sys.id;
    if(!['book','blogPost'].includes(type)) throw new Error(`Unmapped content type: ${type}`);
    const title=required(field(e,'title'),'title');
    const candidate=slug(title);
    const path=`/${type==='book'?'catalogo':'blog'}/${candidate}`;
    if(!candidate || seen.has(path)) throw new Error(`Empty or duplicate slug: ${path}`);
    seen.add(path);
    routes.push({contentfulId:e.sys.id,proposedPath:path,legacyPathVerified:false});
    const image=field(e,'image')?.sys?.id;
    if(image && !assets.has(image)) throw new Error(`Missing referenced asset: ${image}`);
    if(type==='book') {
      const price=field(e,'price');
      if(!Number.isSafeInteger(price)||price<0||price>2147483647) throw new Error(`Invalid CLP price: ${e.sys.id}`);
      const pages=positive(field(e,'pages'),'pages');
      if(pages!=null&&!Number.isInteger(pages)) throw new Error('Pages must be an integer');
      statements.push(upsert('inventory.books',['legacy_contentful_id','title'],[quote(e.sys.id),quote(title)],'legacy_contentful_id'));
      statements.push(upsert('catalog.books', ['id','contentful_id','slug','title','description','authors','collections','categories','price_clp','isbn','pages','height_cm','width_cm','publication_year','cover_id','source_fields'], [
        `(select id from inventory.books where legacy_contentful_id=${quote(e.sys.id)})`,quote(e.sys.id),quote(candidate),quote(title),quote(field(e,'description','')),array(strings(field(e,'authors'))),array(strings(field(e,'collections'))),array(strings(field(e,'categories'))),String(price),quote(field(e,'isbn')),quote(pages),quote(positive(field(e,'height'),'height')),quote(positive(field(e,'width'),'width')),quote(field(e,'year')),quote(image),json(e.fields)
      ],'contentful_id',['id','slug']));
      counts.books++;
    } else {
      const date=field(e,'date');
      if(typeof date!=='string'||Number.isNaN(Date.parse(date))) throw new Error('Invalid post date');
      statements.push(upsert('catalog.posts',['contentful_id','slug','title','authors','published_at','description','body_markdown','image_id','source_fields'],[quote(e.sys.id),quote(candidate),quote(title),array(strings(field(e,'author'))),quote(date),quote(field(e,'description','')),quote(field(e,'content','')),quote(image),json(e.fields)],'contentful_id',['slug']));
      counts.posts++;
    }
  }
  statements.push('commit;');
  return {sql:statements.join('\n')+'\n',report:{...counts,routes,notes:['Imports are unpublished until reviewed.','Slug candidates require comparison with deployed URLs.','Stock is untouched on reimport; new books start at zero.','Asset metadata only: originals must still be copied to Storage.','Source locale en-US contains Spanish content.']}};
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const output=prepare(JSON.parse(await readFile('migration-data/contentful.json','utf8')));
  await writeFile('migration-data/import.sql',output.sql);
  await writeFile('migration-data/report.json',JSON.stringify(output.report,null,2));
  console.log(`Prepared ${output.report.books} books, ${output.report.posts} posts, ${output.report.assets} assets. No database changed.`);
}
