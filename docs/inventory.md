# Inventory foundation

This additive migration prepares the rebuild; the legacy Gatsby checkout does not yet call it. Do not enable stock-controlled sales until checkout integration and provider reconciliation are implemented. Nothing has been deployed to Supabase.

## Model

`inventory.books` is an inventory catalog, linked to legacy Contentful entries through `legacy_contentful_id`. It will need to be connected to the final product/content model. New books default to zero stock. Receive initial stock through `adjust_inventory`, with a reason, to preserve history.

Available quantity is generated from on-hand minus reserved stock. Reservations contain immutable quantities; movements record reserves, sales, releases, receipts and corrections. Reservations use a server-generated UUID retained across retries. Reusing a UUID with different items fails. Repeating a reservation after it has been resolved is a no-op: callers must track the payment lifecycle and must not create another payment for that UUID.

## Server integration contract

1. Validate product IDs, positive integer quantities, authoritative prices and customer fields on the server. Never accept prices from the browser.
2. Persist an order/payment attempt and its reservation UUID. Call `reserve_inventory(uuid, quantity_map)` before creating Webpay payment. The map is `{ "book-uuid": 2 }`. Insufficient stock rolls back the whole reservation.
3. Create the provider transaction and retain its token against the attempt. Ambiguous network failures require reconciliation; do not assume a failed HTTP response means no payment exists.
4. Verify the provider's order, amount and authorization server-side, then call `resolve_inventory(uuid, 'paid')`. This deducts sold copies once. Retry safely after temporary failures. Fulfillment must wait until both payment and inventory are reconciled.
5. Only confirmed cancellation/failure calls `resolve_inventory(uuid, 'released')`. `reconcile_after` is a work-queue deadline, not an automatic release timer. Verify provider expiry before releasing abandoned holds. Conflicting terminal states fail for manual investigation.
6. Queue notifications separately. A Telegram failure must not undo a confirmed purchase or prevent its result page.

`adjust_inventory(book_uuid, signed_delta, reason)` receives stock or corrects it. Negative adjustments cannot consume reserved copies. The trusted admin endpoint must authenticate and authorize the editor before invoking this service-role-only RPC. Unlike payment resolution, adjustments are not retry-idempotent: do not automatically retry an uncertain adjustment; an idempotency key is required before exposing it to the admin UI. Refunds do not automatically restock inventory.

All inventory tables use RLS with no public policies. Mutation RPCs are executable only by `service_role` (and the database owner). Never expose that credential in a browser. A future public catalog API should expose only availability, not reservations or order information. The internal schema is deliberately not exposed through PostgREST.

## Validation

Run the migration against a disposable Postgres database with Supabase roles `anon`, `authenticated`, and `service_role`, then execute `psql "$TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/inventory.sql`. The test transaction rolls back its fixtures. Do not run against production.

Still required: product/content migration, authenticated admin, live availability API, checkout integration, reconciliation worker, low-stock thresholds, adjustment actor/idempotency tracking, and end-to-end Webpay testing.
