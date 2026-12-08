drop function if exists public.admin_list_books();
create function public.admin_list_books()
returns table(id uuid,slug text,title text,description text,authors text[],price_clp integer,published boolean,source_fields jsonb,stock_on_hand integer,stock_reserved integer,available_quantity integer)
language sql security definer set search_path = public, catalog, inventory as $$
  select b.id,b.slug,b.title,b.description,b.authors,b.price_clp,b.published,b.source_fields,
    i.stock_on_hand,i.stock_reserved,i.available_quantity
  from catalog.books b join inventory.books i on i.id=b.id order by b.title;
$$;
revoke all on function public.admin_list_books() from public, anon, authenticated;
grant execute on function public.admin_list_books() to service_role;
