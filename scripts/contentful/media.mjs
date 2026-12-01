import {readFile, writeFile, mkdir, access} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
const data=JSON.parse(await readFile('migration-data/contentful.json','utf8'));
const origins=new Set(['images.ctfassets.net','assets.ctfassets.net','downloads.ctfassets.net']);
const urls=new Set();
for(const asset of data.assets) { const file=asset.fields.file?.['en-US']; if(file?.url) urls.add(file.url.startsWith('//')?'https:'+file.url:file.url); }
for(const entry of data.entries) for(const localized of Object.values(entry.fields)) for(const value of Object.values(localized)) if(typeof value==='string') {
  for(const match of value.matchAll(/(?:https?:)?\/\/(?:images|assets|downloads)\.ctfassets\.net\/[^\s)"<>]+/g)) urls.add(match[0].startsWith('//')?'https:'+match[0]:match[0]);
}
await mkdir('storefront/public/media',{recursive:true});
const manifest=[];
for(const source of urls) {
 const url=new URL(source);
 if(url.protocol!=='https:'||!origins.has(url.hostname)) throw new Error('Unexpected media origin');
 const ext=path.extname(url.pathname).toLowerCase().replace(/[^.a-z0-9]/g,'') || '.bin';
 const filename=createHash('sha256').update(source).digest('hex').slice(0,24)+ext;
 const target=`storefront/public/media/${filename}`;
 let bytes;
 try {await access(target);bytes=await readFile(target);} catch {
  const response=await fetch(url,{signal:AbortSignal.timeout(45000),redirect:'error'});
  if(!response.ok) throw new Error(`Media download failed: HTTP ${response.status}`);
  bytes=Buffer.from(await response.arrayBuffer()); await writeFile(target,bytes);
 }
 manifest.push({source,path:`/media/${filename}`,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});
}
await writeFile('storefront/src/data/media.json',JSON.stringify(manifest,null,2));
console.log(`Saved ${manifest.length} original media files; provenance recorded in media.json.`);
