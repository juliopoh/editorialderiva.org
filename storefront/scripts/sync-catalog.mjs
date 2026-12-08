import fs from 'node:fs/promises';
const file=new URL('../src/data/generated-content.json',import.meta.url);
const localEnvUrl=new URL('../../.env.local',import.meta.url);
const localEnv=await fs.readFile(localEnvUrl,'utf8').catch(()=> '');
const local=Object.fromEntries(localEnv.split(/\r?\n/).flatMap(line=>{
 const match=line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*?)\s*$/);
 return match&&match[1]&&!match[0].trimStart().startsWith('#')?[[match[1],match[2].replace(/^(['"])(.*)\1$/,'$2')]]:[];
}));
const url=process.env.SUPABASE_URL||local.SUPABASE_URL;
const key=process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY||local.SUPABASE_SECRET_KEY||local.SUPABASE_SERVICE_ROLE_KEY;
if(!url||!key)throw new Error('Catalog sync requires SUPABASE_URL and SUPABASE_SECRET_KEY (or SUPABASE_SERVICE_ROLE_KEY) in the environment or repository .env.local.');
const response=await fetch(`${url}/rest/v1/rpc/admin_list_books`,{method:'POST',headers:{apikey:key,Authorization:`Bearer ${key}`,'content-type':'application/json'},body:'{}'});
if(!response.ok) throw new Error(`Catalog sync failed: ${response.status}`);
const remote=(await response.json()).filter(b=>b.published);
const books=remote.map(b=>({
 id:b.id,slug:b.slug,title:b.title,description:b.description,authors:b.authors||[],
 price:b.price_clp,publishedAt:b.published_at??null,year:b.published_at?.slice(0,4)??null,pages:b.pages??null,height:b.height_cm??null,
 width:b.width_cm??null,isbn:b.isbn??null,categories:b.categories||[],
 collections:b.collections||[],image:b.source_fields?.cover_url||'/logo.svg',
}));
const postsResponse=await fetch(`${url}/rest/v1/rpc/admin_list_posts`,{method:'POST',headers:{apikey:key,Authorization:`Bearer ${key}`,'content-type':'application/json'},body:'{}'});
if(!postsResponse.ok)throw new Error('Posts sync failed. Apply the admin posts migration before deploying.');
const posts=(await postsResponse.json()).filter(p=>p.published).map(p=>{
 return {id:p.contentful_id,slug:p.slug,title:p.title,authors:p.authors,date:p.published_at,description:p.description,body:p.body_markdown,image:p.source_fields?.cover_url||'/logo.svg'};
});
const publishStateResponse=await fetch(`${url}/rest/v1/rpc/admin_publish_state`,{method:'POST',headers:{apikey:key,Authorization:`Bearer ${key}`,'content-type':'application/json'},body:'{}'});
if(!publishStateResponse.ok) throw new Error('Publish status sync failed. Apply the batch publishing migration before deploying.');
const publishState=(await publishStateResponse.json())[0];
await fs.writeFile(file,JSON.stringify({books,posts,publishRevision:Number(publishState?.revision)||0},null,2)+'\n');
console.log(`Catalog synced from Supabase: ${books.length} books, ${posts.length} posts`);
