interface Env { SUPABASE_URL: string; SUPABASE_SECRET_KEY: string; }
export const onRequestGet = async ({ request, env }: { request: Request; env: Env }) => {
  const slug = new URL(request.url).searchParams.get('slug') || '';
  if (!/^[a-z0-9][a-z0-9-]{1,120}$/.test(slug)) return new Response(JSON.stringify({error:'Invalid book'}), {status:400, headers:{'content-type':'application/json'}});
  const response = await fetch(`${env.SUPABASE_URL}/rest/v1/catalog_books?slug=eq.${encodeURIComponent(slug)}&select=available_quantity&limit=1`, {headers:{apikey:env.SUPABASE_SECRET_KEY,Authorization:`Bearer ${env.SUPABASE_SECRET_KEY}`} });
  if (!response.ok) return new Response(JSON.stringify({error:'Catalog unavailable'}), {status:503, headers:{'content-type':'application/json'}});
  const rows = await response.json() as Array<{available_quantity:number}>;
  if (!rows.length) return new Response(JSON.stringify({error:'Book not found'}), {status:404, headers:{'content-type':'application/json'}});
  return new Response(JSON.stringify({availableQuantity: rows[0].available_quantity}), {headers:{'content-type':'application/json','cache-control':'no-store'}});
};
