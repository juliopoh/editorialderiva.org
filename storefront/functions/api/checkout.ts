interface Env {
  SUPABASE_URL: string;
  SUPABASE_SECRET_KEY: string;
}
type PagesContext = { request: Request; env: Env };

type Item = { bookId: string; quantity: number };

const response = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

export const onRequestPost = async ({ request, env }: PagesContext) => {
  let body: { items?: Item[] };
  try { body = await request.json(); } catch { return response({ error: "Invalid JSON" }, 400); }
  if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > 50)
    return response({ error: "Cart is empty or too large" }, 400);

  const items = body.items.map((item) => ({ bookId: String(item.bookId), quantity: Number(item.quantity) }));
  if (items.some((item) => !/^[0-9a-f-]{36}$/i.test(item.bookId) || !Number.isSafeInteger(item.quantity) || item.quantity < 1 || item.quantity > 99))
    return response({ error: "Invalid cart item" }, 400);

  const quantities: Record<string, number> = {};
  for (const item of items) quantities[item.bookId] = (quantities[item.bookId] || 0) + item.quantity;
  const reservationId = crypto.randomUUID();
  const result = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/reserve_inventory`, {
    method: "POST",
    headers: { apikey: env.SUPABASE_SECRET_KEY, Authorization: `Bearer ${env.SUPABASE_SECRET_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ p_id: reservationId, p_items: quantities }),
  });
  if (!result.ok) return response({ error: "Some books are unavailable" }, 409);
  return response({ reservationId, status: "reserved", next: "webpay" }, 201);
};
