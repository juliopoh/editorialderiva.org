interface Env {
  WEBPAY_COMMERCE_CODE: string;
  WEBPAY_API_KEY: string;
}

type PagesContext = { request: Request; env: Env };
const endpoint = "https://webpay3gint.transbank.cl/rswebpaytransaction/api/webpay/v1.2/transactions";

export const onRequestPost = async ({ request, env }: PagesContext) => {
  const form = await request.formData();
  const token = String(form.get("token_ws") || "");
  if (!token) return new Response("Missing Webpay token", { status: 400 });
  const result = await fetch(`${endpoint}/${encodeURIComponent(token)}`, {
    method: "PUT",
    headers: { "Tbk-Api-Key-Id": env.WEBPAY_COMMERCE_CODE, "Tbk-Api-Key-Secret": env.WEBPAY_API_KEY, "Content-Type": "application/json" },
  });
  const data = await result.json().catch(() => ({}));
  if (!result.ok) return new Response(JSON.stringify({ error: "Webpay transaction could not be confirmed" }), { status: 502, headers: { "content-type": "application/json" } });
  return new Response(JSON.stringify(data), { headers: { "content-type": "application/json" } });
};
