interface Env {
  RECONCILE_URL: string;
  RECONCILE_SECRET: string;
}

async function runReconciliation(env: Env): Promise<Response> {
  const response = await fetch(env.RECONCILE_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RECONCILE_SECRET}`,
      "Content-Type": "application/json",
    },
    body: "{}",
  });
  const body = await response.text();
  console.log(`Order reconciliation returned ${response.status}: ${body}`);
  return new Response(body, {
    status: response.status,
    headers: { "content-type": response.headers.get("content-type") ?? "application/json" },
  });
}

export default {
  async scheduled(_event: ScheduledController, env: Env): Promise<void> {
    const response = await runReconciliation(env);
    if (!response.ok) throw new Error(`Order reconciliation failed: ${response.status}`);
  },

  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
    if (!env.RECONCILE_SECRET || request.headers.get("authorization") !== `Bearer ${env.RECONCILE_SECRET}`) {
      return new Response("Unauthorized", { status: 401 });
    }
    return runReconciliation(env);
  },
};
