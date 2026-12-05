interface Env {
  SUPABASE_URL: string;
  SUPABASE_SECRET_KEY: string;
  WEBPAY_COMMERCE_CODE: string;
  WEBPAY_API_KEY: string;
  RECONCILE_SECRET: string;
}

type Order = {
  id: string;
  amount_clp: number;
  webpay_token: string | null;
  webpay_buy_order: string | null;
};
type Payment = {
  session_id?: string;
  buy_order?: string;
  amount?: number;
  response_code?: number;
  status?: string;
};

const endpoint = "https://webpay3gint.transbank.cl/rswebpaytransaction/api/webpay/v1.2/transactions";
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "content-type": "application/json", "cache-control": "no-store" },
});

export const onRequestPost = async ({ request, env }: { request: Request; env: Env }) => {
  if (!env.RECONCILE_SECRET || request.headers.get("authorization") !== `Bearer ${env.RECONCILE_SECRET}`) {
    return json({ error: "Unauthorized" }, 401);
  }

  const headers = { apikey: env.SUPABASE_SECRET_KEY, Authorization: `Bearer ${env.SUPABASE_SECRET_KEY}` };
  const now = new Date().toISOString();
  const reservationsUrl = new URL(`${env.SUPABASE_URL}/rest/v1/reservations`);
  reservationsUrl.search = new URLSearchParams({
    status: "eq.pending",
    reconcile_after: `lte.${now}`,
    select: "id",
    order: "reconcile_after.asc",
    limit: "50",
  }).toString();
  const reservationsResponse = await fetch(reservationsUrl, { headers: { ...headers, "Accept-Profile": "inventory" } });
  if (!reservationsResponse.ok) return json({ error: "Could not load due reservations" }, 503);
  const reservations = await reservationsResponse.json() as Array<{ id: string }>;
  if (!reservations.length) return json({ checked: 0, paid: 0, released: 0, deferred: 0 });

  const ids = reservations.map(({ id }) => id);
  const ordersUrl = new URL(`${env.SUPABASE_URL}/rest/v1/orders`);
  ordersUrl.search = new URLSearchParams({
    id: `in.(${ids.join(",")})`,
    status: "eq.pending",
    select: "id,amount_clp,webpay_token,webpay_buy_order",
  }).toString();
  const ordersResponse = await fetch(ordersUrl, { headers });
  if (!ordersResponse.ok) return json({ error: "Could not load pending orders" }, 503);
  const orders = await ordersResponse.json() as Order[];

  let paid = 0;
  let released = 0;
  let deferred = ids.length - orders.length;
  for (const order of orders) {
    if (!order.webpay_token || !order.webpay_buy_order) {
      deferred += 1;
      continue;
    }

    try {
      const statusResponse = await fetch(`${endpoint}/${encodeURIComponent(order.webpay_token)}`, {
        headers: { "Tbk-Api-Key-Id": env.WEBPAY_COMMERCE_CODE, "Tbk-Api-Key-Secret": env.WEBPAY_API_KEY, "Content-Type": "application/json" },
      });
      if (!statusResponse.ok) throw new Error(`Webpay status returned ${statusResponse.status}`);
      const payment = await statusResponse.json() as Payment;
      if (payment.session_id !== order.id || payment.buy_order !== order.webpay_buy_order || payment.amount !== order.amount_clp) {
        throw new Error("Webpay status does not match the order");
      }

      if (payment.status === "AUTHORIZED" && payment.response_code === 0) {
        const commitResponse = await fetch(`${endpoint}/${encodeURIComponent(order.webpay_token)}`, {
          method: "PUT",
          headers: { "Tbk-Api-Key-Id": env.WEBPAY_COMMERCE_CODE, "Tbk-Api-Key-Secret": env.WEBPAY_API_KEY, "Content-Type": "application/json" },
        });
        if (!commitResponse.ok) throw new Error(`Webpay commit returned ${commitResponse.status}`);
        const committed = await commitResponse.json() as Payment;
        if (committed.session_id !== order.id || committed.buy_order !== order.webpay_buy_order || committed.amount !== order.amount_clp || committed.status !== "AUTHORIZED" || committed.response_code !== 0) {
          throw new Error("Webpay commit does not match the order");
        }
        await resolveOrder(env, order.id, "paid", committed);
        paid += 1;
        continue;
      }

      if (payment.status === "INITIALIZED" || payment.status === "FAILED" || payment.status === "REVERSED" || payment.status === "NULLIFIED") {
        await resolveOrder(env, order.id, "released", payment);
        released += 1;
        continue;
      }

      // Unknown or partial states stay reserved for a later/manual review.
      deferred += 1;
    } catch (error) {
      console.error("Order reconciliation deferred", order.id, error instanceof Error ? error.message : "Unknown error");
      deferred += 1;
    }
  }

  return json({ checked: orders.length, paid, released, deferred });
};

async function resolveOrder(env: Env, id: string, outcome: "paid" | "released", payment: Payment) {
  const response = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/resolve_order`, {
    method: "POST",
    headers: { apikey: env.SUPABASE_SECRET_KEY, Authorization: `Bearer ${env.SUPABASE_SECRET_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ p_id: id, p_outcome: outcome, p_webpay_status: payment.status ?? null, p_webpay_response_code: payment.response_code ?? null }),
  });
  if (!response.ok) throw new Error(`Order resolution returned ${response.status}`);
}
