-- Persist the payment attempt alongside the inventory reservation.
create table public.orders (
  id uuid primary key,
  status text not null default 'pending' check (status in ('pending', 'paid', 'released', 'error')),
  amount_clp integer not null check (amount_clp >= 0),
  webpay_token text unique,
  webpay_buy_order text,
  webpay_response_code integer,
  webpay_status text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.order_items (
  order_id uuid not null references public.orders(id) on delete cascade,
  book_id uuid not null references inventory.books(id),
  quantity integer not null check (quantity > 0),
  unit_price_clp integer not null check (unit_price_clp >= 0),
  primary key (order_id, book_id)
);

alter table public.orders enable row level security;
alter table public.order_items enable row level security;
revoke all on public.orders, public.order_items from public, anon, authenticated;
grant all on public.orders, public.order_items to service_role;
