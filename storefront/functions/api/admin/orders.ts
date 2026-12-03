interface Env { SUPABASE_URL:string; SUPABASE_SECRET_KEY:string }
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json','cache-control':'no-store'}});
export const onRequestGet=async({env}:{request:Request;env:Env})=>{
 const headers={apikey:env.SUPABASE_SECRET_KEY,Authorization:`Bearer ${env.SUPABASE_SECRET_KEY}`};
 const ordersResponse=await fetch(`${env.SUPABASE_URL}/rest/v1/orders?select=id,status,amount_clp,name,email,phone,address,webpay_status,created_at&order=created_at.desc&limit=100`,{headers});
 if(!ordersResponse.ok)return json({error:'Orders unavailable'},503);
 const orders=await ordersResponse.json() as Array<Record<string,any>>;
 if(!orders.length)return json([]);
 const ids=orders.map(o=>o.id).join(',');
 const itemsResult=await fetch(`${env.SUPABASE_URL}/rest/v1/order_items?select=order_id,quantity,unit_price_clp,book_id&order_id=in.(${ids})`,{headers});
 if(!itemsResult.ok)return json({error:'Order items unavailable'},503);
 const items=await itemsResult.json() as Array<{order_id:string;book_id:string;quantity:number;unit_price_clp:number}>;
 const bookIds=[...new Set(items.map(i=>i.book_id))];
 const booksResult=bookIds.length?await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/admin_order_books`,{method:'POST',headers:{...headers,'content-type':'application/json'},body:JSON.stringify({p_ids:bookIds})}):null;
 const books=booksResult?.ok?await booksResult.json() as Array<{id:string;title:string}>:[];
 const titles=new Map(books.map(b=>[b.id,b.title]));
 return json(orders.map(o=>({...o,items:items.filter(i=>i.order_id===o.id).map(i=>({title:titles.get(i.book_id)||'Libro retirado del catálogo',quantity:i.quantity,unit_price_clp:i.unit_price_clp}))})));
};
