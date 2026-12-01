import { readFile, writeFile } from 'node:fs/promises';
import sharp from '../../storefront/node_modules/sharp/lib/index.js';
const manifest=JSON.parse(await readFile('storefront/src/data/media.json','utf8'));
let total=0;
for(const item of manifest){
 if(!/\.(jpe?g|png|webp)$/i.test(item.path))continue;
 const target=item.path.replace(/\.[^.]+$/,'.display.webp');
 const info=await sharp(`storefront/public${item.path}`).rotate().resize({width:1280,withoutEnlargement:true}).webp({quality:82}).toFile(`storefront/public${target}`);
 item.displayPath=target;item.displayBytes=info.size;total+=info.size;
}
await writeFile('storefront/src/data/media.json',JSON.stringify(manifest,null,2));
console.log(`Optimized display images: ${(total/1024/1024).toFixed(1)} MB; originals preserved.`);
