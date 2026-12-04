interface Env {
  SUPABASE_URL: string;
  SUPABASE_SECRET_KEY: string;
  WEBPAY_COMMERCE_CODE: string;
  WEBPAY_API_KEY: string;
}

type PagesContext = { request: Request; env: Env };
type Order = { id: string; amount_clp: number; webpay_buy_order: string | null };
type Payment = { session_id?: string; buy_order?: string; amount?: number; response_code?: number; status?: string };
const endpoint = "https://webpay3gint.transbank.cl/rswebpaytransaction/api/webpay/v1.2/transactions";
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const commit = async ({ request, env }: PagesContext) => {
  const url = new URL(request.url);
  const params = new URLSearchParams(url.search);
  if (request.method === "POST") {
    const form = await request.formData();
    for (const [key, value] of form) if (typeof value === "string") params.set(key, value);
  }

  const token = params.get("token_ws");
  const cancelledToken = params.get("TBK_TOKEN");
  const orderId = params.get("TBK_ID_SESION") || params.get("TBK_ID_SESSION");
  const buyOrder = params.get("TBK_ORDEN_COMPRA");

  // A normal completion returns token_ws. An abort/decline returns TBK_TOKEN,
  // while an expired integration session can return only the order identifiers.
  if (!token) {
    if (!orderId || !buyOrder) return new Response("Missing Webpay callback data", { status: 400 });
    const order = await getOrder(env, orderId);
    if (!order || order.webpay_buy_order !== buyOrder) return new Response("Webpay callback does not match an order", { status: 409 });
    let providerStatus = cancelledToken ? "CANCELLED" : "TIMED_OUT";
    if (cancelledToken) {
      const statusResponse = await fetch(`${endpoint}/${encodeURIComponent(cancelledToken)}`, {
        headers: { "Tbk-Api-Key-Id": env.WEBPAY_COMMERCE_CODE, "Tbk-Api-Key-Secret": env.WEBPAY_API_KEY, "Content-Type": "application/json" },
      });
      if (!statusResponse.ok) return new Response("Could not verify the Webpay result", { status: 502 });
      const payment = await statusResponse.json() as Payment;
      if (payment.session_id !== orderId || payment.buy_order !== buyOrder || payment.amount !== order.amount_clp) return new Response("Webpay callback does not match the order", { status: 409 });
      if (payment.status === "AUTHORIZED") {
        const commitResponse = await fetch(`${endpoint}/${encodeURIComponent(cancelledToken)}`, {
          method: "PUT",
          headers: { "Tbk-Api-Key-Id": env.WEBPAY_COMMERCE_CODE, "Tbk-Api-Key-Secret": env.WEBPAY_API_KEY, "Content-Type": "application/json" },
        });
        if (!commitResponse.ok) return new Response("Could not confirm the Webpay result", { status: 502 });
        const committed = await commitResponse.json() as Payment;
        if (committed.session_id !== orderId || committed.buy_order !== buyOrder || committed.amount !== order.amount_clp) return new Response("Webpay result does not match the order", { status: 409 });
        return await finishOrder(request, env, orderId, committed, committed.response_code === 0 && committed.status === "AUTHORIZED" ? "paid" : "released");
      }
      providerStatus = payment.status || providerStatus;
    }
    return await finishOrder(request, env, orderId, { session_id: orderId, buy_order: buyOrder, status: providerStatus }, "released");
  }

  if (!token) return new Response("Missing Webpay token", { status: 400 });
  const result = await fetch(`${endpoint}/${encodeURIComponent(token)}`, {
    method: "PUT",
    headers: { "Tbk-Api-Key-Id": env.WEBPAY_COMMERCE_CODE, "Tbk-Api-Key-Secret": env.WEBPAY_API_KEY, "Content-Type": "application/json" },
  });
  const payment = await result.json().catch(() => ({})) as Payment;
  if (!result.ok) return json({ error: "Webpay transaction could not be confirmed" }, 502);
  if (!payment.session_id || !payment.buy_order) return json({ error: "Webpay response is missing order details" }, 502);
  const order = await getOrder(env, payment.session_id);
  if (!order || order.webpay_buy_order !== payment.buy_order || order.amount_clp !== payment.amount) return json({ error: "Webpay result does not match an order" }, 409);
  const outcome = payment.response_code === 0 && payment.status === "AUTHORIZED" ? "paid" : "released";
  return await finishOrder(request, env, payment.session_id, payment, outcome);
};

async function getOrder(env: Env, id: string): Promise<Order | null> {
  const result = await fetch(`${env.SUPABASE_URL}/rest/v1/orders?id=eq.${encodeURIComponent(id)}&select=id,amount_clp,webpay_buy_order`, {
    headers: { apikey: env.SUPABASE_SECRET_KEY, Authorization: `Bearer ${env.SUPABASE_SECRET_KEY}` },
  });
  if (!result.ok) return null;
  const rows = await result.json() as Order[];
  return rows[0] || null;
}

async function finishOrder(request: Request, env: Env, id: string, payment: Payment, outcome: "paid" | "released") {
  const headers = { apikey: env.SUPABASE_SECRET_KEY, Authorization: `Bearer ${env.SUPABASE_SECRET_KEY}`, "content-type": "application/json" };
  const inventory = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/resolve_inventory`, {
    method: "POST", headers, body: JSON.stringify({ p_id: id, p_outcome: outcome }),
  });
  if (!inventory.ok) return new Response("Could not update reserved inventory", { status: 503 });
  const update = await fetch(`${env.SUPABASE_URL}/rest/v1/orders?id=eq.${encodeURIComponent(id)}`, {
    method: "PATCH", headers: { ...headers, Prefer: "return=minimal" },
    body: JSON.stringify({ status: outcome, webpay_buy_order: payment.buy_order ?? null, webpay_response_code: payment.response_code ?? null, webpay_status: payment.status ?? null, updated_at: new Date().toISOString() }),
  });
  if (!update.ok) return new Response("Could not update the order", { status: 503 });
  const result = new URL("/pago-exitoso/", request.url);
  if (outcome === "released") result.searchParams.set("status", "failed");
  return Response.redirect(result, 303);
}

export const onRequestPost = ({ request, env }: PagesContext) => commit({ request, env });
export const onRequestGet = ({ request, env }: PagesContext) => commit({ request, env });
