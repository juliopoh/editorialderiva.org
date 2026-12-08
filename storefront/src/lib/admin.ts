import Editor from '@toast-ui/editor';
import '@toast-ui/editor/dist/toastui-editor.css';
import '@toast-ui/editor/dist/i18n/es-es';
const $ = <T=HTMLElement>(id:string)=>document.getElementById(id) as unknown as T;
const form=$<HTMLFormElement>('content-form');
const field=(name:string)=>form.elements.namedItem(name) as HTMLInputElement;
let section='books', records:any[]=[], selected:any=null, dirty=false, busy=false, publishing=false, pendingChanges=0, retryAvailable=false, canPublish=true, cover='', manualSlug=false, loadVersion=0;
const editor=new Editor({el:$('content-editor'),height:'420px',initialEditType:'wysiwyg',previewStyle:'tab',usageStatistics:false,language:'es-ES',autofocus:false});
editor.on('change',()=>{dirty=true;updatePublishButton()});
form.addEventListener('input',()=>{dirty=true;updatePublishButton()});
const escape=(s:unknown)=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const safeImage=(s:string)=>s && (s.startsWith('https://')||s.startsWith('/'))?s:'';
const coverOf=(record:any)=>record?.cover_url||record?.source_fields?.cover_url||'';
const money=(n:number)=>new Intl.NumberFormat('es-CL',{style:'currency',currency:'CLP',maximumFractionDigits:0}).format(n);
const leave=()=>!busy&&(!dirty||confirm('Tienes cambios sin guardar. ¿Quieres descartarlos?'));
async function api(path:string,options?:RequestInit):Promise<any>{const r=await fetch(path,options);const data:any=await r.json().catch(()=>({error:'Respuesta no válida. Vuelve a iniciar sesión.'}));if(!r.ok)throw Error(data.error||'No se pudo completar la operación. Inténtalo nuevamente.');return data}
let publishInProgress=false;
function updatePublishButton(){const button=$<HTMLButtonElement>('publish-content');button.textContent=retryAvailable&&pendingChanges===0?'Reintentar publicación':'Publicar cambios';button.disabled=!canPublish||(pendingChanges===0&&!retryAvailable)||dirty||busy||publishing||publishInProgress;$('publish-bar').dataset.pending=String(pendingChanges>0);$('publish-bar').dataset.publishing=String(publishInProgress)}
function renderPublishChanges(changes:any[]){
 const list=$<HTMLUListElement>('publish-change-list');
 if(!changes.length){list.hidden=true;list.replaceChildren();return}
 const visible=changes.slice(0,5).map(change=>`${change.content_type==='book'?'Libro':'Nota'} · ${change.title}${change.action==='created'?' (nuevo)':change.action==='deleted'?' (eliminado)':''}`);
 if(changes.length>visible.length)visible.push(`y ${changes.length-visible.length} más`);
 list.innerHTML=visible.map(item=>`<li>${escape(item)}</li>`).join('');list.hidden=false;
}
async function refreshPublishState(){
 try{
  const state=await api('/api/admin/publish');pendingChanges=Number(state.pending)||0;publishInProgress=!!state.publishing;retryAvailable=!!state.retry_available;canPublish=state.can_publish!==false;
  const changes=pendingChanges>0?(state.changes||[]):(state.last_changes||[]);renderPublishChanges(changes);
  const types=new Set(changes.map((change:any)=>change.content_type));
  const summary=changes.length?`${changes.length} ${changes.length===1?'cambio':'cambios'}${types.size?`: ${[...types].map(type=>{const count=changes.filter((change:any)=>change.content_type===type).length;return `${count} ${type==='book'?(count===1?'libro':'libros'):(count===1?'nota':'notas')}`}).join(', ')}`:''}.`:pendingChanges?`${pendingChanges} cambios guardados.`:'';
  const mainLink=$<HTMLAnchorElement>('publish-production-link');mainLink.hidden=canPublish;
  $('publish-state').removeAttribute('data-error');
  $('publish-state').textContent=!canPublish?'Esta vista previa no puede confirmar la publicación. Usa el administrador principal.':state.publishing?'Preparando la publicación…':state.build_pending?'Build en curso. Esta página confirmará cuando el sitio esté actualizado.':state.retry_available?'No se confirmó el build. Revisa Cloudflare o vuelve a intentarlo.':pendingChanges?`${summary} Publica cuando termines tus cambios.`:state.requested_revision>0&&state.build_revision>=state.requested_revision?`Sitio actualizado${summary?` · última publicación: ${summary}`:'.'}`:'No hay cambios pendientes de publicación.';
 }
 catch(e){pendingChanges=0;publishInProgress=false;retryAvailable=false;$('publish-state').textContent=(e as Error).message;$('publish-state').setAttribute('data-error','true')}
 updatePublishButton()
}
function render(){
 const q=$<HTMLInputElement>('content-search').value.toLocaleLowerCase();
 const filter=$<HTMLSelectElement>('content-filter').value;
 const shown=records.filter(r=>[r.title,r.name,r.email,r.id,...(r.authors||[])].filter(Boolean).join(' ').toLocaleLowerCase().includes(q)&&(section==='orders'||!filter||r.published===(filter==='published')));
 $('result-count').textContent=`${shown.length} de ${records.length} ${section==='books'?'libros':section==='posts'?'notas':'pedidos'}`;
 if(!shown.length){$('content-list').innerHTML='<div class="console-empty"><h3>'+(q||filter?'No hay coincidencias':section==='orders'?'Aún no hay pedidos':section==='books'?'Tu catálogo empieza aquí':'Tu primera nota')+'</h3><p>'+(q||filter?'Prueba otro título, autor o estado.':section==='orders'?'Los pedidos aparecerán aquí cuando se inicie una compra.':section==='books'?'Selecciona Nuevo libro para añadir una publicación.':'Selecciona Nueva nota para empezar a escribir.')+'</p></div>';return}
 if(section==='orders'){
 $('content-list').innerHTML=shown.map(r=>'<article class="order-card"><header><div><h3>'+escape(r.name||'Sin nombre')+'</h3><small>'+escape(r.id)+'</small></div><span class="order-status order-status-'+escape(r.status)+'">'+escape(({paid:'Pagado',pending:'Pendiente',released:'Cancelado',error:'Error'} as any)[r.status]||r.status)+'</span></header><section><h4>Compra</h4><ul class="order-items">'+(r.items||[]).map((item:any)=>'<li><span>'+escape(item.title)+'</span><small>'+escape(item.quantity)+' × '+money(item.unit_price_clp)+'</small></li>').join('')+'</ul></section><section><h4>Contacto y envío</h4><p>'+escape(r.email||'Sin correo')+'<br>'+escape(r.phone||'Sin teléfono')+'<br>'+escape(r.address||'Sin dirección')+'</p></section><footer><time>'+escape(new Date(r.created_at).toLocaleDateString('es-CL'))+'</time><strong>'+money(r.amount_clp)+'</strong></footer></article>').join('');return}
 $('content-list').innerHTML='<table class="content-record-table" role="table"><thead role="rowgroup"><tr role="row"><th role="columnheader">Publicación</th><th role="columnheader">Estado</th><th role="columnheader">'+(section==='books'?'Disponibles / precio':'Fecha')+'</th><th role="columnheader">Acción</th></tr></thead><tbody role="rowgroup">'+shown.map((r,i)=>{const image=safeImage(coverOf(r));const status=r.published?'Publicado':'Borrador';const detail=section==='books'?escape(r.available_quantity??'—')+' disponibles · '+money(r.price_clp):escape(new Date(r.published_at).toLocaleDateString('es-CL'));return '<tr role="row"><td role="cell" data-label="Publicación">'+(image?'<img class="admin-cover-thumb" src="'+escape(image)+'" alt="Portada de '+escape(r.title)+'" loading="lazy">':'<span class="admin-cover-placeholder" aria-hidden="true">Sin portada</span>')+'<span class="record-title">'+escape(r.title)+'</span><small class="record-author">'+escape((r.authors||[]).join(', '))+'</small></td><td role="cell" data-label="Estado"><span class="record-status '+(r.published?'is-published':'is-draft')+'">'+status+'</span></td><td role="cell" data-label="'+(section==='books'?'Disponibles / precio':'Fecha')+'">'+detail+'</td><td role="cell" data-label="Acción"><button data-edit="'+i+'" aria-label="Editar '+escape(r.title)+'">Editar</button></td></tr>'}).join('')+'</tbody></table>';
 $('content-list').querySelectorAll<HTMLButtonElement>('[data-edit]').forEach(b=>b.onclick=()=>open(shown[Number(b.dataset.edit)]));
}
async function load(){
 const version=++loadVersion, requestedSection=section;
 records=[];$('result-count').textContent='';$('content-list').setAttribute('aria-busy','true');
 $('content-list').innerHTML='<div class="console-empty"><p>Cargando '+(section==='books'?'libros':section==='posts'?'notas':'pedidos')+'…</p></div>';
 try{const result=await api('/api/admin/'+requestedSection);if(version!==loadVersion)return;records=result;render()}
 catch(e){if(version!==loadVersion)return;$('content-list').innerHTML='<div class="console-empty"><h3>No pudimos cargar esta sección</h3><p>'+escape((e as Error).message)+'</p><button type="button" id="retry-content">Volver a intentar</button></div>';$('retry-content').onclick=load}
 finally{if(version===loadVersion)$('content-list').removeAttribute('aria-busy')}
}
function open(record:any=null){
 selected=record;form.reset();cover=coverOf(record);manualSlug=!!record;
 for(const name of ['title','slug','price_clp'])field(name).value=record?.[name]??'';
 field('book_published_at').value=record?.published_at?.slice(0,10)||new Intl.DateTimeFormat('fr-CA',{timeZone:'America/Santiago',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 field('authors').value=(record?.authors||[]).join(', ');
 field('published').checked=record?.published||false;
 field('published_at').value=(record?.published_at||new Date().toISOString()).slice(0,10);
 field('summary').value=record?.description||'';
 field('stock_on_hand').value='0';
 field('price_clp').required=section==='books';
 field('published_at').required=section==='posts';
 document.querySelectorAll<HTMLElement>('[data-book]').forEach(e=>e.hidden=section!=='books');
 document.querySelectorAll<HTMLElement>('[data-post]').forEach(e=>e.hidden=section!=='posts');
 $('initial-stock').hidden=section!=='books'||!!record;
 $('stock-info').hidden=section!=='books'||!record;
 $('stock-info').textContent=record?'Disponibles: '+record.available_quantity+' · Reservados: '+record.stock_reserved:'';
 $('editor-title').textContent=section==='books'?(record?'Editar libro':'Nuevo libro'):(record?'Editar nota':'Nueva nota');
 $('body-label').textContent=section==='books'?'Descripción':'Contenido de la nota';
 editor.setMarkdown(record?.[section==='books'?'description':'body_markdown']||'');
 const img=$<HTMLImageElement>('content-preview');img.hidden=!safeImage(cover);img.src=safeImage(cover);
 $('list-view').hidden=true;$('edit-view').hidden=false;$('save-message').textContent='';dirty=false;field('title').focus();
}
function close(){if(!leave())return;dirty=false;$('edit-view').hidden=true;$('list-view').hidden=false;$('create-content').focus()}
document.querySelectorAll<HTMLButtonElement>('[data-section]').forEach(b=>b.onclick=()=>{
 if(!leave())return;dirty=false;section=b.dataset.section!;selected=null;$('edit-view').hidden=true;$('list-view').hidden=false;
 document.querySelectorAll('[data-section]').forEach(x=>x.removeAttribute('aria-current'));b.setAttribute('aria-current','page');
 $('list-title').textContent=section==='books'?'Libros':section==='posts'?'Notas':'Pedidos';
 $('create-content').hidden=section==='orders';$('create-content').textContent=section==='books'?'Nuevo libro':'Nueva nota';
 $<HTMLInputElement>('content-search').value='';$<HTMLInputElement>('content-search').placeholder=section==='orders'?'Nombre, correo o número de pedido':'Título o autor';$<HTMLSelectElement>('content-filter').value='';$('content-filter').parentElement!.hidden=section==='orders';load();
});
$('create-content').onclick=()=>open();$('back-list').onclick=close;$('cancel-content').onclick=close;
$('reload-content').onclick=()=>load();$('content-search').oninput=render;$('content-filter').onchange=render;
field('slug').oninput=()=>{manualSlug=true};
field('title').oninput=()=>{if(!selected&&!manualSlug)field('slug').value=field('title').value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')};
$('content-cover').onchange=async()=>{
 const file=$<HTMLInputElement>('content-cover').files?.[0];if(!file)return;
 if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>10*1024*1024){$('save-message').textContent='Elige JPG, PNG o WebP de hasta 10 MB.';return}
 busy=true;$<HTMLButtonElement>('save-content').disabled=true;$('save-message').textContent='Subiendo portada…';
 try{const data=new FormData();data.append('file',file);cover=(await api('/api/admin/upload',{method:'POST',body:data})).url;const img=$<HTMLImageElement>('content-preview');img.src=cover;img.hidden=false;dirty=true;$('save-message').textContent='Portada lista. Guarda para aplicar el cambio.'}
 catch(e){$('save-message').textContent=(e as Error).message}finally{busy=false;$<HTMLButtonElement>('save-content').disabled=false;updatePublishButton()}
};
$('publish-content').addEventListener('click',async()=>{
 if(publishing||dirty||busy||(pendingChanges===0&&!retryAvailable))return;
 if(retryAvailable&&pendingChanges===0){
  publishing=true;updatePublishButton();
  try{await api('/api/admin/publish',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({retry:true})});await refreshPublishState();$('admin-message').textContent='Reintento solicitado. El estado se actualizará cuando termine el build.'}
  catch(e){$('publish-state').textContent=(e as Error).message;$('publish-state').setAttribute('data-error','true')}
  finally{publishing=false;updatePublishButton()}
  return;
 }
 publishing=true;updatePublishButton();$('publish-state').textContent='Solicitando publicación a Cloudflare…';
 try{const result=await api('/api/admin/publish',{method:'POST'});await refreshPublishState();$('admin-message').textContent=result.unchanged?'No había cambios pendientes.':result.publishing?'Ya hay una publicación en curso.':'Solicitud enviada a Cloudflare.'}
 catch(e){$('publish-state').textContent=(e as Error).message;$('admin-message').textContent='No se pudo iniciar la publicación. Los cambios siguen guardados.'}
 finally{publishing=false;updatePublishButton()}
});
form.onsubmit=async e=>{
 e.preventDefault();if(busy)return;
 const body=editor.getMarkdown();if(!body.trim()){$('save-message').textContent='Escribe el contenido antes de guardar.';return}
 const payload:any={id:selected?.id,title:field('title').value.trim(),slug:field('slug').value.trim(),authors:field('authors').value.split(',').map(x=>x.trim()).filter(Boolean),published:field('published').checked,cover_url:cover||coverOf(selected)};
 if(section==='books')Object.assign(payload,{price_clp:Number(field('price_clp').value),published_at:field('book_published_at').value,stock_on_hand:Number(field('stock_on_hand').value),description:body});
 else Object.assign(payload,{description:field('summary').value,body_markdown:body,published_at:new Date(field('published_at').value+'T12:00:00Z').toISOString()});
 busy=true;$<HTMLButtonElement>('save-content').disabled=true;$('save-message').textContent='Guardando…';
 try{await api('/api/admin/'+section,{method:selected?'PATCH':'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload)});dirty=false;$('edit-view').hidden=true;$('list-view').hidden=false;$('admin-message').textContent='Guardado en Supabase. El sitio público no cambia hasta publicar el lote.';await Promise.all([load(),refreshPublishState()])}
 catch(e){$('save-message').textContent=(e as Error).message}finally{busy=false;$<HTMLButtonElement>('save-content').disabled=false;updatePublishButton()}
};
window.addEventListener('beforeunload',e=>{if(dirty||busy){e.preventDefault();e.returnValue=''}});
load();
refreshPublishState();window.setInterval(()=>{if(document.visibilityState==='visible')refreshPublishState()},15000);
