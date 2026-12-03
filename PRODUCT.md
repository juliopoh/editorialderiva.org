# Editorial Deriva

<!-- impeccable:product-schema 1 -->
## Platform
web
## Stack
Astro static storefront, Supabase catalog/inventory/orders/media, Cloudflare Pages Functions, and Transbank Webpay.
## Product Purpose
Independent publisher in Villa Alegre, Maule. Readers discover books and editorial notes, check availability, and purchase books. Editors manage publications, orders, and stock in the protected admin.
## Current State
28 published books, 15 published posts. Catalog content is synced from Supabase at build time. Covers, inline article images, and the downloadable PDF are stored in Supabase Storage. Cloudflare Pages preview is live; custom domain cutover remains pending.
## Capabilities and Constraints
Stock availability is calculated from on-hand and reserved inventory. Checkout and Webpay callbacks run in Cloudflare Pages Functions. Admin access is protected with Cloudflare Access. Credentials remain in Cloudflare secrets or local environment files and never ship to the browser.
