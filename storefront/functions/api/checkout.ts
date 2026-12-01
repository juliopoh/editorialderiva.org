interface Env {
  SUPABASE_URL: string;
  SUPABASE_SECRET_KEY: string;
  WEBPAY_COMMERCE_CODE: string;
  WEBPAY_API_KEY: string;
}
type PagesContext = { request: Request; env: Env };

type Item = { slug: string; quantity: number };

const response = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

export const onRequestPost = async ({ request, env }: PagesContext) => {
  let body: { items?: Item[]; phone?: string; name?: string; address?: string; email?: string };
  try { body = await request.json(); } catch { return response({ error: "Invalid JSON" }, 400); }
  if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > 50)
    return response({ error: "Cart is empty or too large" }, 400);
  const phone = String(body.phone || '').trim();
  if (!/^\+?[0-9 ()-]{8,20}$/.test(phone)) return response({ error: "Ingresa un teléfono válido" }, 400);
  const name = String(body.name || '').trim();
  const address = String(body.address || '').trim();
  const email = String(body.email || '').trim();
  if (name.length < 2 || name.length > 120 || address.length < 5 || address.length > 240 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return response({ error: "Completa nombre, dirección y correo electrónico" }, 400);

  const items = body.items.map((item) => ({ slug: String(item.slug), quantity: Number(item.quantity) }));
  if (items.some((item) => !/^[a-z0-9][a-z0-9-]{1,120}$/.test(item.slug) || !Number.isSafeInteger(item.quantity) || item.quantity < 1 || item.quantity > 99))
    return response({ error: "Invalid cart item" }, 400);

  const quantities: Record<string, number> = {};
  for (const item of items) quantities[item.slug] = (quantities[item.slug] || 0) + item.quantity;
  const slugs = Object.keys(quantities);
  const catalog = await fetch(`${env.SUPABASE_URL}/rest/v1/catalog_books?slug=in.(${slugs.map(encodeURIComponent).join(",")})&select=id,slug,price_clp,available_quantity`, { headers: { apikey: env.SUPABASE_SECRET_KEY, Authorization: `Bearer ${env.SUPABASE_SECRET_KEY}` } });
  if (!catalog.ok) return response({ error: "Catalog unavailable" }, 503);
  const books = await catalog.json() as Array<{ id: string; slug: string; price_clp: number; available_quantity: number }>;
  if (books.length !== slugs.length || books.some((book) => quantities[book.slug] > book.available_quantity)) return response({ error: "Some books are unavailable" }, 409);
  const amount = books.reduce((total, book) => total + book.price_clp * quantities[book.slug], 0);
  const bookQuantities: Record<string, number> = Object.fromEntries(books.map((book) => [book.id, quantities[book.slug]]));
  const reservationId = crypto.randomUUID();
  const result = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/reserve_inventory`, {
    method: "POST",
    headers: { apikey: env.SUPABASE_SECRET_KEY, Authorization: `Bearer ${env.SUPABASE_SECRET_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ p_id: reservationId, p_items: bookQuantities }),
  });
  if (!result.ok) return response({ error: "Some books are unavailable" }, 409);
  const origin = new URL(request.url).origin;
  const payment = await fetch("https://webpay3gint.transbank.cl/rswebpaytransaction/api/webpay/v1.2/transactions", {
    method: "POST",
    headers: { "Tbk-Api-Key-Id": env.WEBPAY_COMMERCE_CODE, "Tbk-Api-Key-Secret": env.WEBPAY_API_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ buy_order: `ED-${reservationId.replaceAll("-", "").slice(0, 20)}`, session_id: reservationId, amount, return_url: `${origin}/api/webpay/commit` }),
  });
  const paymentData = await payment.json().catch(() => ({})) as { token?: string; url?: string };
  if (!payment.ok || !paymentData.token || !paymentData.url) return response({ error: "Payment unavailable" }, 502);
  const order = await fetch(`${env.SUPABASE_URL}/rest/v1/orders`, {
    method: "POST",
    headers: { apikey: env.SUPABASE_SECRET_KEY, Authorization: `Bearer ${env.SUPABASE_SECRET_KEY}`, "content-type": "application/json", Prefer: "return=minimal" },
    body: JSON.stringify({
      id: reservationId,
      phone,
      name,
      address,
      email,
      amount_clp: amount,
      webpay_token: paymentData.token,
      webpay_buy_order: `ED-${reservationId.replaceAll("-", "").slice(0, 20)}`,
    }),
  });
  if (!order.ok) {
    await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/resolve_inventory`, { method: "POST", headers: { apikey: env.SUPABASE_SECRET_KEY, Authorization: `Bearer ${env.SUPABASE_SECRET_KEY}`, "content-type": "application/json" }, body: JSON.stringify({ p_id: reservationId, p_outcome: "released" }) });
    return response({ error: "Could not save order" }, 503);
  }
  const orderItems = await fetch(`${env.SUPABASE_URL}/rest/v1/order_items`, {
    method: "POST",
    headers: { apikey: env.SUPABASE_SECRET_KEY, Authorization: `Bearer ${env.SUPABASE_SECRET_KEY}`, "content-type": "application/json", Prefer: "return=minimal" },
    body: JSON.stringify(books.map((book) => ({ order_id: reservationId, book_id: book.id, quantity: quantities[book.slug], unit_price_clp: book.price_clp }))),
  });
  if (!orderItems.ok) {
    await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/resolve_inventory`, { method: "POST", headers: { apikey: env.SUPABASE_SECRET_KEY, Authorization: `Bearer ${env.SUPABASE_SECRET_KEY}`, "content-type": "application/json" }, body: JSON.stringify({ p_id: reservationId, p_outcome: "released" }) });
    return response({ error: "Could not save order" }, 503);
  }
  return response({ reservationId, status: "reserved", amount, token: paymentData.token, url: paymentData.url }, 201);
};
