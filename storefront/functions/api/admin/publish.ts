import generatedContent from '../../../src/data/generated-content.json';

interface Env { SUPABASE_URL:string; SUPABASE_SECRET_KEY:string; CATALOG_DEPLOY_HOOK_URL?:string }
interface Change { content_type:'book'|'post';content_id:string;title:string;action:'created'|'updated'|'deleted';changed_at:string }
interface Snapshot { revision:number|string;requested_revision:number|string;publishing_revision:number|string|null;publishing_started_at:string|null;requested_at:string|null;changes:Change[];last_changes:Change[] }
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json','cache-control':'no-store'}});
const headers=(e:Env)=>({apikey:e.SUPABASE_SECRET_KEY,Authorization:`Bearer ${e.SUPABASE_SECRET_KEY}`,'content-type':'application/json'});
const buildRevision=Number(generatedContent.publishRevision)||0;
const productionHost='editorial-deriva.pages.dev';
const state=async(e:Env):Promise<Snapshot>=>{
 const r=await fetch(`${e.SUPABASE_URL}/rest/v1/rpc/admin_publish_snapshot`,{method:'POST',headers:headers(e),body:'{}'});
 if(!r.ok)throw new Error('No se pudo consultar el estado de publicación. Aplica la migración de revisión de publicación.');
 return await r.json() as Snapshot;
};
const status=(s:Snapshot,host:string)=>{
 const revision=Number(s.revision)||0;
 const requestedRevision=Number(s.requested_revision)||0;
 const requestedAt=s.requested_at?Date.parse(s.requested_at):0;
 const claimStartedAt=s.publishing_started_at?Date.parse(s.publishing_started_at):0;
 const waitingForBuild=requestedRevision>buildRevision;
 const expired=waitingForBuild&&requestedAt>0&&Date.now()-requestedAt>=30*60*1000;
 const staleClaim=s.publishing_revision!==null&&claimStartedAt>0&&Date.now()-claimStartedAt>=30*60*1000;
 const inFlight=waitingForBuild&&!expired;
 return {
  ...s,
  revision,
  requested_revision:requestedRevision,
  build_revision:buildRevision,
  pending:Math.max(0,revision-requestedRevision),
  changes:Array.isArray(s.changes)?s.changes:[],
  last_changes:Array.isArray(s.last_changes)?s.last_changes:[],
  publishing:(s.publishing_revision!==null&&!staleClaim)||inFlight,
  build_pending:inFlight,
  retry_available:expired||staleClaim,
  can_publish:host===productionHost,
 };
};
export const onRequestGet=async({request,env}:{request:Request;env:Env})=>{
 try{return json(status(await state(env),new URL(request.url).hostname))}
 catch(e){return json({error:(e as Error).message},503)}
};
export const onRequestPost=async({request,env}:{request:Request;env:Env})=>{
 try{
  if(new URL(request.url).hostname!==productionHost)return json({error:'Publica desde el sitio principal para confirmar cuándo termine el build.'},409);
  const body=await request.json().catch(()=>({})) as {retry?:boolean};
  const current=status(await state(env),productionHost);
  if(current.build_pending||current.publishing)return json({ok:true,publishing:true,pending:current.pending});
  const retry=!!body.retry&&current.retry_available&&current.pending===0;
  if(current.pending===0&&!retry)return json({ok:true,unchanged:true,pending:0});

  const claimPath=retry?'admin_claim_publish_retry':'admin_claim_content_publish';
  const claimBody=retry?{p_revision:current.requested_revision}:{};
  const claim=await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${claimPath}`,{method:'POST',headers:headers(env),body:JSON.stringify(claimBody)});
  if(!claim.ok)throw new Error('No se pudo reservar la publicación. Comprueba la migración de publicación por lotes.');
  const claimed=(await claim.json() as Array<{claimed_revision:number|string}>)[0];
  if(!claimed){const latest=status(await state(env),productionHost);return json({ok:latest.pending===0,pending:latest.pending,publishing:latest.publishing,unchanged:latest.pending===0})}
  const revision=Number(claimed.claimed_revision);
  if(!env.CATALOG_DEPLOY_HOOK_URL){await release(env,revision);return json({error:'Falta configurar la publicación de Cloudflare.'},503)}
  const deploy=await fetch(env.CATALOG_DEPLOY_HOOK_URL,{method:'POST'}).catch(()=>null);
  if(!deploy?.ok){await release(env,revision);return json({error:'Cloudflare no aceptó la publicación. Los cambios siguen pendientes.'},502)}
  const marked=await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/admin_mark_publish_requested`,{method:'POST',headers:headers(env),body:JSON.stringify({p_revision:revision})});
  if(!marked.ok){await release(env,revision);return json({error:'Cloudflare recibió la publicación, pero no se pudo actualizar el estado. Actualiza el panel.'},503)}
  const latest=status(await state(env),productionHost);
  return json({ok:true,pending:latest.pending,build_pending:true,requested_revision:revision});
 }catch(e){return json({error:(e as Error).message||'No se pudo iniciar la publicación.'},503)}
};
const release=async(e:Env,revision:number)=>fetch(`${e.SUPABASE_URL}/rest/v1/rpc/admin_release_content_publish`,{method:'POST',headers:headers(e),body:JSON.stringify({p_revision:revision})}).catch(()=>{});
