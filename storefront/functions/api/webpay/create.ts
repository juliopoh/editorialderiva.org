interface Env {
  WEBPAY_COMMERCE_CODE: string;
  WEBPAY_API_KEY: string;
}

type PagesContext = { request: Request; env: Env };

const endpoint = "https://webpay3gint.transbank.cl/rswebpaytransaction/api/webpay/v1.2/transactions";
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

export const onRequestPost = async ({ request, env }: PagesContext) => {
  let body: { buyOrder?: string; sessionId?: string; amount?: number; returnUrl?: string };
  try { body = await request.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
  const amount = body.amount;
  if (!body.buyOrder || !body.sessionId || typeof amount !== "number" || !Number.isSafeInteger(amount) || amount < 1 || !body.returnUrl)
    return json({ error: "Invalid transaction" }, 400);

  const result = await fetch(endpoint, {
    method: "POST",
    headers: { "Tbk-Api-Key-Id": env.WEBPAY_COMMERCE_CODE, "Tbk-Api-Key-Secret": env.WEBPAY_API_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ buy_order: body.buyOrder, session_id: body.sessionId, amount, return_url: body.returnUrl }),
  });
  const data = await result.json().catch(() => ({}));
  if (!result.ok) return json({ error: "Webpay transaction could not be created" }, 502);
  return json(data, 201);
};
