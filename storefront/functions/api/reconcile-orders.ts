interface Env {
  SUPABASE_URL: string;
  SUPABASE_SECRET_KEY: string;
  WEBPAY_COMMERCE_CODE: string;
  WEBPAY_API_KEY: string;
  RECONCILE_SECRET: string;
}

type Order = {
  id: string;
  status: string;
  amount_clp: number;
  webpay_token: string | null;
  webpay_buy_order: string | null;
  webpay_status: string | null;
  webpay_response_code: number | null;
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
  const reservationsResponse = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/list_due_reservations`, {
    method: "POST",
    headers: { ...headers, "content-type": "application/json" },
    body: JSON.stringify({ p_now: now, p_limit: 50 }),
  });
  if (!reservationsResponse.ok) return json({ error: "Could not load due reservations" }, 503);
  const reservations = await reservationsResponse.json() as Array<{ id: string }>;
  if (!reservations.length) return json({ checked: 0, paid: 0, released: 0, repaired: 0, deferred: 0 });

  const ids = reservations.map(({ id }) => id);
  const ordersUrl = new URL(`${env.SUPABASE_URL}/rest/v1/orders`);
  ordersUrl.search = new URLSearchParams({
    id: `in.(${ids.join(",")})`,
    select: "id,status,amount_clp,webpay_token,webpay_buy_order,webpay_status,webpay_response_code",
  }).toString();
  const ordersResponse = await fetch(ordersUrl, { headers });
  if (!ordersResponse.ok) return json({ error: "Could not load pending orders" }, 503);
  const orders = await ordersResponse.json() as Order[];

  const ordersById = new Map(orders.map((order) => [order.id, order]));
  let paid = 0;
  let released = 0;
  let repaired = 0;
  let deferred = 0;
  for (const id of ids) {
    const order = ordersById.get(id);
    if (!order) {
      try {
        await resolveOrphanReservation(env, id);
        released += 1;
      } catch (error) {
        console.error("Orphan reservation cleanup deferred", id, error instanceof Error ? error.message : "Unknown error");
        deferred += 1;
      }
      continue;
    }

    if (order.status === "paid" || order.status === "released") {
      try {
        await resolveOrder(env, order.id, order.status, {
          status: order.webpay_status ?? undefined,
          response_code: order.webpay_response_code ?? undefined,
        });
        repaired += 1;
      } catch (error) {
        console.error("Resolved order inventory repair deferred", order.id, error instanceof Error ? error.message : "Unknown error");
        deferred += 1;
      }
      continue;
    }

    if (order.status !== "pending") {
      deferred += 1;
      continue;
    }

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

  return json({ checked: ids.length, paid, released, repaired, deferred });
};

async function resolveOrder(env: Env, id: string, outcome: "paid" | "released", payment: Payment) {
  const response = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/resolve_order`, {
    method: "POST",
    headers: { apikey: env.SUPABASE_SECRET_KEY, Authorization: `Bearer ${env.SUPABASE_SECRET_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ p_id: id, p_outcome: outcome, p_webpay_status: payment.status ?? null, p_webpay_response_code: payment.response_code ?? null }),
  });
  if (!response.ok) throw new Error(`Order resolution returned ${response.status}`);
}

async function resolveOrphanReservation(env: Env, id: string) {
  const response = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/resolve_orphan_reservation`, {
    method: "POST",
    headers: { apikey: env.SUPABASE_SECRET_KEY, Authorization: `Bearer ${env.SUPABASE_SECRET_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ p_id: id }),
  });
  if (!response.ok) throw new Error(`Orphan reservation resolution returned ${response.status}`);
}
