-- Keep catalog and inventory private; expose only narrowly scoped service-role RPCs.
create or replace function public.admin_list_books()
returns setof catalog.books language sql security definer set search_path = public, catalog, inventory as $$
  select b.* from catalog.books b order by b.title;
$$;
create or replace function public.admin_create_book(p_id uuid,p_title text,p_slug text,p_description text,p_authors text[],p_price integer,p_published boolean,p_stock integer,p_cover_url text default null)
returns void language plpgsql security definer set search_path = public, catalog, inventory as $$
begin
  insert into inventory.books(id,title,stock_on_hand) values(p_id,p_title,greatest(coalesce(p_stock,0),0));
  insert into catalog.books(id,contentful_id,slug,title,description,authors,price_clp,published,source_fields)
    values(p_id,'admin-'||p_id,p_slug,p_title,p_description,coalesce(p_authors,'{}'),p_price,coalesce(p_published,false),jsonb_build_object('cover_url',coalesce(p_cover_url,'')));
end; $$;
create or replace function public.admin_update_book(p_id uuid,p_title text,p_slug text,p_description text,p_authors text[],p_price integer,p_published boolean,p_cover_url text default null)
returns void language sql security definer set search_path = public, catalog as $$
  update catalog.books set title=p_title,slug=p_slug,description=p_description,authors=coalesce(p_authors,'{}'),price_clp=p_price,published=coalesce(p_published,false),source_fields=jsonb_build_object('cover_url',coalesce(p_cover_url,'')) where id=p_id;
$$;
revoke all on function public.admin_list_books() from public, anon, authenticated;
revoke all on function public.admin_create_book(uuid,text,text,text,text[],integer,boolean,integer,text) from public, anon, authenticated;
revoke all on function public.admin_update_book(uuid,text,text,text,text[],integer,boolean,text) from public, anon, authenticated;
grant execute on function public.admin_list_books() to service_role;
grant execute on function public.admin_create_book(uuid,text,text,text,text[],integer,boolean,integer,text) to service_role;
grant execute on function public.admin_update_book(uuid,text,text,text,text[],integer,boolean,text) to service_role;
