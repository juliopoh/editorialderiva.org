# Inventory operations

Supabase is the source of truth for stock. Available quantity is on-hand stock minus reserved stock; the storefront reads availability through a Cloudflare Pages Function.

Use `adjust_inventory(book_uuid, signed_delta, reason)` for receipts and corrections. Do not edit inventory tables directly. Checkout reserves stock before creating a Webpay transaction. The Webpay callback resolves a reservation as paid or released; repeated resolution is safe, and a sale is deducted once.

The RPCs and table policies are defined in `supabase/migrations/`. Admin inventory/order endpoints are in `storefront/functions/api/admin/`; they require Cloudflare Access and use the server-only Supabase secret. Never expose that secret to browser code.

The SQL inventory check is `supabase/tests/inventory.sql`. Run it only against a disposable database, not the live project.
