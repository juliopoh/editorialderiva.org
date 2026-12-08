interface Env {
  SUPABASE_URL: string;
  SUPABASE_SECRET_KEY: string;
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "content-type": "application/json", "cache-control": "no-store, private" },
});

export const onRequestGet = async ({ request, env }: { request: Request; env: Env }) => {
  const orderId = new URL(request.url).searchParams.get("order");
  if (!orderId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(orderId)) {
    return json({ error: "Invalid order reference" }, 400);
  }

  const response = await fetch(`${env.SUPABASE_URL}/rest/v1/orders?id=eq.${encodeURIComponent(orderId)}&select=status&limit=1`, {
    headers: { apikey: env.SUPABASE_SECRET_KEY, Authorization: `Bearer ${env.SUPABASE_SECRET_KEY}` },
  });
  if (!response.ok) return json({ error: "Order status unavailable" }, 503);
  const rows = await response.json() as Array<{ status: string }>;
  if (!rows.length) return json({ error: "Order not found" }, 404);

  const status = rows[0].status;
  if (status !== "pending" && status !== "paid" && status !== "released") return json({ error: "Unknown order status" }, 503);
  return json({ status });
};
