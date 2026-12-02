interface Env { SUPABASE_URL:string; SUPABASE_SECRET_KEY:string }
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json','cache-control':'no-store'}});
export const onRequestGet=async({env}:{request:Request;env:Env})=>{const r=await fetch(`${env.SUPABASE_URL}/rest/v1/catalog_books?select=slug,title,price_clp,available_quantity&order=title.asc`,{headers:{apikey:env.SUPABASE_SECRET_KEY,Authorization:`Bearer ${env.SUPABASE_SECRET_KEY}`}});return r.ok?json(await r.json()):json({error:'Inventory unavailable'},503)};
