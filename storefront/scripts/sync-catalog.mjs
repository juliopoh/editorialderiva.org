import fs from 'node:fs/promises';
import slugify from 'slugify';
const file=new URL('../src/data/content.json',import.meta.url);
const url=process.env.SUPABASE_URL;
const key=process.env.SUPABASE_SECRET_KEY;
if(!url||!key){console.log('Catalog sync skipped (Supabase build variables not configured).');process.exit(0)}
const current=JSON.parse(await fs.readFile(file,'utf8'));
const response=await fetch(`${url}/rest/v1/catalog_books?select=id,slug,title,description,authors,price_clp,isbn,pages,height_cm,width_cm,publication_year,cover_id,collections,categories,source_fields&order=title.asc`,{headers:{apikey:key,Authorization:`Bearer ${key}`}});
if(!response.ok) throw new Error(`Catalog sync failed: ${response.status}`);
const remote=await response.json();
const byId=new Map(current.books.map(b=>[String(b.id),b]));
const books=remote.map(b=>{
 const old=byId.get(String(b.id))||current.books.find(x=>slugify(x.title,{lower:true})===b.slug)||current.books.find(x=>x.title===b.title);
 const image=b.source_fields?.cover_url||old?.image||'/logo.svg';
 return {id:b.id,slug:b.slug,title:b.title,description:b.description,authors:b.authors||[],price:b.price_clp,year:b.publication_year||old?.year||null,pages:b.pages||old?.pages||null,height:b.height_cm||old?.height||null,width:b.width_cm||old?.width||null,isbn:b.isbn||old?.isbn||null,categories:b.categories||[],collections:b.collections||[],image};
});
const postsResponse=await fetch(`${url}/rest/v1/rpc/admin_list_posts`,{method:'POST',headers:{apikey:key,Authorization:`Bearer ${key}`,'content-type':'application/json'},body:'{}'});
if(!postsResponse.ok)throw new Error('Posts sync failed. Apply the admin posts migration before deploying.');
const posts=(await postsResponse.json()).filter(p=>p.published).map(p=>{
 const old=current.posts.find(x=>x.id===p.contentful_id||x.title===p.title);
 return {id:p.contentful_id,slug:p.slug,title:p.title,authors:p.authors,date:p.published_at,description:p.description,body:p.body_markdown,image:p.source_fields?.cover_url||old?.image||'/logo.svg'};
});
await fs.writeFile(file,JSON.stringify({...current,books,posts},null,2)+'\n');
console.log(`Catalog synced: ${books.length} books`);
