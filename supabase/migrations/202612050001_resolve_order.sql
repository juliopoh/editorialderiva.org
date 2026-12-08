-- Resolve order and reserved stock in one transaction. This makes the Webpay
-- callback and scheduled reconciler safe to run concurrently or retry.
create or replace function public.resolve_order(
  p_id uuid,
  p_outcome text,
  p_webpay_status text,
  p_webpay_response_code integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order_status text;
  v_reservation_status text;
begin
  if p_outcome is null or p_outcome not in ('paid', 'released') then
    raise exception 'Invalid order outcome';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_id::text, 0));

  select status into v_order_status
  from public.orders
  where id = p_id
  for update;
  if not found then raise exception 'Unknown order'; end if;

  select status into v_reservation_status
  from inventory.reservations
  where id = p_id
  for update;
  if not found then raise exception 'Unknown reservation'; end if;

  if v_order_status not in ('pending', p_outcome) then
    raise exception 'Order already resolved as %', v_order_status;
  end if;
  if v_reservation_status not in ('pending', p_outcome) then
    raise exception 'Reservation already resolved as %', v_reservation_status;
  end if;

  if v_reservation_status = 'pending' then
    perform public.resolve_inventory(p_id, p_outcome);
  end if;

  update public.orders
  set status = p_outcome,
      webpay_status = coalesce(p_webpay_status, webpay_status),
      webpay_response_code = coalesce(p_webpay_response_code, webpay_response_code),
      updated_at = now()
  where id = p_id;
end;
$$;

revoke all on function public.resolve_order(uuid, text, text, integer) from public, anon, authenticated;
grant execute on function public.resolve_order(uuid, text, text, integer) to service_role;
