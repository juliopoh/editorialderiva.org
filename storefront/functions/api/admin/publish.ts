interface Env { SUPABASE_URL:string; SUPABASE_SECRET_KEY:string; CATALOG_DEPLOY_HOOK_URL?:string }
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json','cache-control':'no-store'}});
const headers=(e:Env)=>({apikey:e.SUPABASE_SECRET_KEY,Authorization:`Bearer ${e.SUPABASE_SECRET_KEY}`,'content-type':'application/json'});
const state=async(e:Env)=>{
 const r=await fetch(`${e.SUPABASE_URL}/rest/v1/rpc/admin_publish_state`,{method:'POST',headers:headers(e),body:'{}'});
 if(!r.ok)throw new Error('No se pudo consultar el estado de publicación. Aplica la migración de publicación por lotes.');
 const row=(await r.json() as Array<{revision:number|string;requested_revision:number|string;publishing_revision:number|string|null}>)[0];
 return row?{revision:Number(row.revision),requested_revision:Number(row.requested_revision),publishing_revision:row.publishing_revision===null?null:Number(row.publishing_revision)}:{revision:0,requested_revision:0,publishing_revision:null};
};
export const onRequestGet=async({env}:{env:Env})=>{
 try{const s=await state(env);return json({...s,pending:Math.max(0,s.revision-s.requested_revision),publishing:s.publishing_revision!==null})}
 catch(e){return json({error:(e as Error).message},503)}
};
export const onRequestPost=async({env}:{env:Env})=>{
 try{
  const claim=await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/admin_claim_content_publish`,{method:'POST',headers:headers(env),body:'{}'});
  if(!claim.ok)throw new Error('No se pudo reservar la publicación. Comprueba la migración de publicación por lotes.');
  const claimed=(await claim.json() as Array<{claimed_revision:number|string}>)[0];
  if(!claimed){const s=await state(env);return json({ok:s.revision<=s.requested_revision,pending:Math.max(0,s.revision-s.requested_revision),publishing:s.publishing_revision!==null,unchanged:s.revision<=s.requested_revision})}
  const revision=Number(claimed.claimed_revision);
  if(!env.CATALOG_DEPLOY_HOOK_URL){await release(env,revision);return json({error:'Falta configurar la publicación de Cloudflare.'},503)}
  const deploy=await fetch(env.CATALOG_DEPLOY_HOOK_URL,{method:'POST'}).catch(()=>null);
  if(!deploy?.ok){await release(env,revision);return json({error:'Cloudflare no aceptó la publicación. Los cambios siguen pendientes.'},502)}
  const marked=await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/admin_mark_publish_requested`,{method:'POST',headers:headers(env),body:JSON.stringify({p_revision:revision})});
  if(!marked.ok){await release(env,revision);return json({error:'Cloudflare recibió la publicación, pero no se pudo actualizar el estado. Actualiza el panel.'},503)}
  const latest=await state(env);
  return json({ok:true,pending:Math.max(0,latest.revision-latest.requested_revision),requestedRevision:revision});
 }catch(e){return json({error:(e as Error).message||'No se pudo iniciar la publicación.'},503)}
};
const release=async(e:Env,revision:number)=>fetch(`${e.SUPABASE_URL}/rest/v1/rpc/admin_release_content_publish`,{method:'POST',headers:headers(e),body:JSON.stringify({p_revision:revision})}).catch(()=>{});
