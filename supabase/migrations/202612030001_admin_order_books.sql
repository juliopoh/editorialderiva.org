create or replace function public.admin_order_books(p_ids uuid[])
returns table(id uuid,title text)
language sql security definer set search_path = public, catalog as $$
  select b.id,b.title from catalog.books b where b.id=any(p_ids);
$$;
revoke all on function public.admin_order_books(uuid[]) from public, anon, authenticated;
grant execute on function public.admin_order_books(uuid[]) to service_role;
