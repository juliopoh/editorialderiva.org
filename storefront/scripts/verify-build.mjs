import { readdir,readFile,stat } from 'node:fs/promises';
import path from 'node:path';
const root=path.resolve('dist');
const files=[];
async function walk(dir){for(const name of await readdir(dir)){const target=path.join(dir,name);if((await stat(target)).isDirectory())await walk(target);else if(name.endsWith('.html'))files.push(target);}}
await walk(root);
let links=0;
for(const file of files){const html=await readFile(file,'utf8');if(!html.includes('lang="es-CL"'))throw new Error(`Missing language: ${file}`);
for(const match of html.matchAll(/(?:href|src)="([^"]+)"/g)){
 const value=match[1].replaceAll('&quot;','"').replaceAll('&amp;','&');
 if(/^(?:https?:)?\/\/(?:images|assets|downloads)\.ctfassets\.net/.test(value))throw new Error(`Remote Contentful asset: ${file}`);
 if(!value.startsWith('/')||value.startsWith('//'))continue;
 const pathname=decodeURIComponent(new URL(value,'https://editorialderiva.org').pathname);
 let target=path.join(root,pathname);try{if((await stat(target)).isDirectory())target=path.join(target,'index.html');await stat(target)}catch{throw new Error(`Broken local link ${value} in ${file}`)}links++;
}}
const routes=JSON.parse(await readFile('src/data/route-compatibility.json','utf8'));
for(const route of routes)await stat(path.join(root,route.replace(/^\//,''),'index.html'));
console.log(`PASS: ${files.length} HTML pages, ${links} local links/assets, ${routes.length} preserved public paths; no remote Contentful media.`);
