interface Env { SUPABASE_URL:string; SUPABASE_SECRET_KEY:string; CATALOG_DEPLOY_HOOK_URL?:string }
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json','cache-control':'no-store'}});
const headers=(e:Env)=>({apikey:e.SUPABASE_SECRET_KEY,Authorization:`Bearer ${e.SUPABASE_SECRET_KEY}`,'content-type':'application/json'});
export const onRequestGet=async({env}:{env:Env})=>{
 const r=await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/admin_list_posts`,{method:'POST',headers:headers(env),body:'{}'});
 if(!r.ok)return json({error:'No se pudieron cargar las notas. Verifica la migración de notas.'},503);
 const posts=await r.json() as Array<Record<string,unknown>>;
 return json(posts.map(({contentful_id,...post})=>({...post,id:contentful_id})));
};
async function save({request,env}:{request:Request;env:Env}){
 const b=await request.json().catch(()=>null) as any;
 if(!b || typeof b.title!=='string'||!b.title.trim()||typeof b.body_markdown!=='string'||!b.body_markdown.trim()||typeof b.slug!=='string'||!b.slug.trim()||!Array.isArray(b.authors)||!Number.isFinite(Date.parse(b.published_at)))return json({error:'Revisa título, dirección, fecha y contenido.'},400);
 const r=await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/admin_save_post`,{method:'POST',headers:headers(env),body:JSON.stringify({p_id:b.id||null,p_data:b})});
 if(!r.ok)return json({error:'No se pudo guardar. Comprueba que la dirección no esté repetida.'},400);
 const id=await r.json();
 const deployed=env.CATALOG_DEPLOY_HOOK_URL?await fetch(env.CATALOG_DEPLOY_HOOK_URL,{method:'POST'}).then(r=>r.ok).catch(()=>false):false;
 return json({ok:true,id,rebuild:deployed});
}
export const onRequestPost=save;
export const onRequestPatch=save;
