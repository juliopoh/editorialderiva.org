-- Additive inventory subsystem. Only trusted server code may invoke mutations.
create schema inventory;
revoke all on schema inventory from public;

create table inventory.books (
  id uuid primary key default gen_random_uuid(),
  legacy_contentful_id text unique,
  title text not null,
  stock_on_hand integer not null default 0 check (stock_on_hand >= 0),
  stock_reserved integer not null default 0 check (stock_reserved >= 0),
  available_quantity integer generated always as (stock_on_hand - stock_reserved) stored,
  check (stock_reserved <= stock_on_hand)
);
create table inventory.reservations (
  id uuid primary key,
  status text not null default 'pending' check (status in ('pending', 'paid', 'released')),
  created_at timestamptz not null default now(),
  reconcile_after timestamptz not null default (now() + interval '30 minutes'),
  resolved_at timestamptz
);
create table inventory.reservation_items (
  reservation_id uuid not null references inventory.reservations(id),
  book_id uuid not null references inventory.books(id),
  quantity integer not null check (quantity > 0),
  primary key (reservation_id, book_id)
);
create table inventory.movements (
  id bigint generated always as identity primary key,
  book_id uuid not null references inventory.books(id),
  reservation_id uuid references inventory.reservations(id),
  on_hand_delta integer not null,
  reserved_delta integer not null,
  reason text not null check (length(trim(reason)) > 0),
  created_at timestamptz not null default now()
);
create index pending_inventory_reconciliation on inventory.reservations(reconcile_after) where status = 'pending';
alter table inventory.books enable row level security;
alter table inventory.reservations enable row level security;
alter table inventory.reservation_items enable row level security;
alter table inventory.movements enable row level security;

-- JSON object maps book UUIDs to positive integer quantities. The caller retains
-- the reservation UUID across retries. Ordered row locks prevent overselling.
create function public.reserve_inventory(p_id uuid, p_items jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare v_item record; v_existing jsonb;
begin
  if p_id is null or p_items is null or jsonb_typeof(p_items) <> 'object' or p_items = '{}'::jsonb then
    raise exception 'A reservation ID and nonempty quantity map are required';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_id::text, 0));
  select jsonb_object_agg(book_id::text, quantity) into v_existing
    from inventory.reservation_items where reservation_id = p_id;
  if v_existing is not null then
    if v_existing <> p_items then raise exception 'Reservation retry has different items'; end if;
    return;
  end if;
  insert into inventory.reservations(id) values (p_id);
  for v_item in select key, value from jsonb_each_text(p_items) order by key loop
    if v_item.value is null or v_item.value !~ '^[1-9][0-9]*$' then
      raise exception 'Quantity must be a positive integer';
    end if;
    update inventory.books set stock_reserved = stock_reserved + v_item.value::integer
      where id = v_item.key::uuid and available_quantity >= v_item.value::integer;
    if not found then raise exception 'Unknown book or insufficient stock: %', v_item.key; end if;
    insert into inventory.reservation_items values (p_id, v_item.key::uuid, v_item.value::integer);
    insert into inventory.movements(book_id, reservation_id, on_hand_delta, reserved_delta, reason)
      values(v_item.key::uuid, p_id, 0, v_item.value::integer, 'checkout reservation');
  end loop;
end;
$$;

-- Invoke only after server-side provider verification. A timer alone is not
-- proof of failure: an expired pending payment must first be reconciled.
create function public.resolve_inventory(p_id uuid, p_outcome text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_status text; v_item record; v_delta integer;
begin
  if p_outcome is null or p_outcome not in ('paid', 'released') then raise exception 'Invalid outcome'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_id::text, 0));
  select status into v_status from inventory.reservations where id = p_id for update;
  if not found then raise exception 'Unknown reservation'; end if;
  if v_status = p_outcome then return; end if;
  if v_status <> 'pending' then raise exception 'Reservation already resolved as %', v_status; end if;
  for v_item in select * from inventory.reservation_items where reservation_id = p_id order by book_id loop
    v_delta := case when p_outcome = 'paid' then -v_item.quantity else 0 end;
    update inventory.books set stock_on_hand = stock_on_hand + v_delta,
      stock_reserved = stock_reserved - v_item.quantity where id = v_item.book_id;
    insert into inventory.movements(book_id, reservation_id, on_hand_delta, reserved_delta, reason)
      values(v_item.book_id, p_id, v_delta, -v_item.quantity, p_outcome);
  end loop;
  update inventory.reservations set status = p_outcome, resolved_at = now() where id = p_id;
end;
$$;

create function public.adjust_inventory(p_book_id uuid, p_delta integer, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_delta is null or p_delta = 0 or p_reason is null or length(trim(p_reason)) = 0 then
    raise exception 'Nonzero adjustment and reason required';
  end if;
  update inventory.books set stock_on_hand = stock_on_hand + p_delta where id = p_book_id;
  if not found then raise exception 'Unknown book'; end if;
  insert into inventory.movements(book_id, on_hand_delta, reserved_delta, reason)
    values(p_book_id, p_delta, 0, p_reason);
end;
$$;
revoke all on function public.reserve_inventory(uuid,jsonb) from public, anon, authenticated;
revoke all on function public.resolve_inventory(uuid,text) from public, anon, authenticated;
revoke all on function public.adjust_inventory(uuid,integer,text) from public, anon, authenticated;
grant execute on function public.reserve_inventory(uuid,jsonb) to service_role;
grant execute on function public.resolve_inventory(uuid,text) to service_role;
grant execute on function public.adjust_inventory(uuid,integer,text) to service_role;
