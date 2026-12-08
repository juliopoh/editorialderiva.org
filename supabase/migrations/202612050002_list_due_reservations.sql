-- Keep inventory unexposed to PostgREST while allowing the service-role
-- reconciler to list only reservations whose grace period has elapsed.
create or replace function public.list_due_reservations(p_now timestamptz, p_limit integer default 50)
returns table(id uuid)
language sql
security definer
set search_path = ''
as $$
  select r.id
  from inventory.reservations as r
  where r.status = 'pending'
    and r.reconcile_after <= p_now
  order by r.reconcile_after asc
  limit least(greatest(coalesce(p_limit, 50), 1), 100)
$$;

revoke all on function public.list_due_reservations(timestamptz, integer) from public, anon, authenticated;
grant execute on function public.list_due_reservations(timestamptz, integer) to service_role;
