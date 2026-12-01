import { mkdir, writeFile } from 'node:fs/promises';
import { loadEnvFile } from 'node:process';
try { loadEnvFile('.env.local'); } catch (e) { if (e.code !== 'ENOENT') throw e; }
const space = process.env.CONTENTFUL_SPACE_ID;
const token = process.env.CONTENTFUL_ACCESS_TOKEN;
const environment = process.env.CONTENTFUL_ENVIRONMENT || 'master';
if (!space || !token) throw new Error('CONTENTFUL_SPACE_ID and CONTENTFUL_ACCESS_TOKEN are required');
const base = `https://cdn.contentful.com/spaces/${encodeURIComponent(space)}/environments/${encodeURIComponent(environment)}/`;
async function collect(resource) {
  let url = new URL(`${resource}?cursor=true&limit=100&locale=*`, base);
  const items = [];
  const seen = new Set();
  while (url) {
    if (url.origin !== 'https://cdn.contentful.com' || !url.pathname.startsWith(new URL(base).pathname)) throw new Error('Unexpected pagination URL');
    if (seen.has(url.href)) throw new Error('Repeated pagination cursor');
    seen.add(url.href);
    let response;
    for (let attempt=0; attempt<4; attempt++) {
      response = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(30000) });
      if (response.status !== 429 && response.status < 500) break;
      await new Promise(r => setTimeout(r, Math.min(5000, 1000 * (attempt + 1))));
    }
    if (!response.ok) throw new Error(`Contentful ${resource}: HTTP ${response.status}`);
    const data = await response.json();
    items.push(...data.items);
    url = data.pages?.next ? new URL(data.pages.next, url) : null;
  }
  return items;
}
try {
  const entries = await collect('entries');
  const assets = await collect('assets');
  const output = { exportedAt: new Date().toISOString(), environment, scope: 'published-only', entries, assets };
  await mkdir('migration-data', {recursive:true});
  await writeFile('migration-data/contentful.json', JSON.stringify(output, null, 2));
  const types = {};
  for (const e of entries) {
    const type = e.sys.contentType.sys.id;
    types[type] ||= {count:0, fields: new Set()};
    types[type].count++;
    Object.keys(e.fields).forEach(f => types[type].fields.add(f));
  }
  console.log(JSON.stringify({ entries: entries.length, assets: assets.length, types: Object.fromEntries(Object.entries(types).map(([k,v])=>[k,{count:v.count,fields:[...v.fields]}])) },null,2));
} catch (e) { console.error(e.message.includes('HTTP') ? e.message : 'Content export failed; check connectivity and environment configuration.'); process.exitCode=1; }
