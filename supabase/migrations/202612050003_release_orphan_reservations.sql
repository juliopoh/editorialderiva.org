-- A checkout cannot reach Webpay until its order row exists. After the
-- reservation grace period, safely release stock for reservations with no order.
create or replace function public.resolve_orphan_reservation(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_id::text, 0));

  select status into v_status
  from inventory.reservations
  where id = p_id
  for update;
  if not found then raise exception 'Unknown reservation'; end if;

  if exists (select 1 from public.orders where id = p_id) then
    raise exception 'Reservation has an order';
  end if;

  if v_status = 'pending' then
    perform public.resolve_inventory(p_id, 'released');
  elsif v_status <> 'released' then
    raise exception 'Orphan reservation already resolved as %', v_status;
  end if;
end;
$$;

revoke all on function public.resolve_orphan_reservation(uuid) from public, anon, authenticated;
grant execute on function public.resolve_orphan_reservation(uuid) to service_role;
