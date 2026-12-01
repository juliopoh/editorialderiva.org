interface Env {
  SUPABASE_URL: string;
  SUPABASE_SECRET_KEY: string;
  WEBPAY_COMMERCE_CODE: string;
  WEBPAY_API_KEY: string;
}

type PagesContext = { request: Request; env: Env };
const endpoint = "https://webpay3gint.transbank.cl/rswebpaytransaction/api/webpay/v1.2/transactions";

const commit = async (request: Request, env: Env) => {
  const url = new URL(request.url);
  const form = request.method === "POST" ? await request.formData() : null;
  const token = String(form?.get("token_ws") || url.searchParams.get("token_ws") || "");
  if (!token) return new Response("Missing Webpay token", { status: 400 });
  const result = await fetch(`${endpoint}/${encodeURIComponent(token)}`, {
    method: "PUT",
    headers: { "Tbk-Api-Key-Id": env.WEBPAY_COMMERCE_CODE, "Tbk-Api-Key-Secret": env.WEBPAY_API_KEY, "Content-Type": "application/json" },
  });
  const data = await result.json().catch(() => ({}));
  if (!result.ok) return new Response(JSON.stringify({ error: "Webpay transaction could not be confirmed" }), { status: 502, headers: { "content-type": "application/json" } });
  const payment = data as { session_id?: string; response_code?: number; status?: string };
  const outcome = payment.response_code === 0 && payment.status === "AUTHORIZED" ? "paid" : "released";
  if (payment.session_id) await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/resolve_inventory`, { method: "POST", headers: { apikey: env.SUPABASE_SECRET_KEY, Authorization: `Bearer ${env.SUPABASE_SECRET_KEY}`, "content-type": "application/json" }, body: JSON.stringify({ p_id: payment.session_id, p_outcome: outcome }) });
  const success = payment.response_code === 0 && payment.status === "AUTHORIZED";
  return new Response(`<!doctype html><html lang="es"><meta charset="utf-8"><title>${success ? "Pago confirmado" : "Pago no confirmado"}</title><body><main><h1>${success ? "Pago confirmado" : "Pago no confirmado"}</h1><p>${success ? "Gracias por tu compra. Te contactaremos para coordinar el envío." : "No pudimos confirmar el pago."}</p><a href="/">Volver a Editorial Deriva</a></main></body></html>`, { headers: { "content-type": "text/html; charset=utf-8" } });
};

export const onRequestPost = ({ request, env }: PagesContext) => commit(request, env);
export const onRequestGet = ({ request, env }: PagesContext) => commit(request, env);
