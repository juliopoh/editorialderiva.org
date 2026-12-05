# Inventory operations

Supabase is the source of truth for stock. Available quantity is on-hand stock minus reserved stock; the storefront reads availability through a Cloudflare Pages Function.

Use `adjust_inventory(book_uuid, signed_delta, reason)` for receipts and corrections. Do not edit inventory tables directly. Checkout reserves stock before creating a Webpay transaction. The Webpay callback resolves a reservation as paid or released; repeated resolution is safe, and a sale is deducted once.

The RPCs and table policies are defined in `supabase/migrations/`. Admin inventory/order endpoints are in `storefront/functions/api/admin/`; they require Cloudflare Access and use the server-only Supabase secret. Never expose that secret to browser code.

Overdue reservations are reconciled by a separate Cloudflare Worker in `storefront/reconcile-worker/`, scheduled every 30 minutes. Its Pages Function checks the stored Webpay token and verifies the session, buy order, and saved order total before committing an authorized payment or releasing a confirmed non-payment. It also releases expired reservations with no order row and repairs order/reservation state mismatches. Unknown provider states and errors remain pending for a later retry. The endpoint requires the same `RECONCILE_SECRET` in the Pages project and the scheduled Worker. Inventory and order state resolve together through `public.resolve_order`; orphan cleanup is guarded by `public.resolve_orphan_reservation`.

The SQL inventory check is `supabase/tests/inventory.sql`. Run it only against a disposable database, not the live project.
