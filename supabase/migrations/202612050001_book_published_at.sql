-- Replace year-only book publication metadata with an exact, admin-editable date.
-- Legacy year-only records use January 1 as a placeholder while the public UI
-- continues to display only the year. Admins can enter the exact day later.
begin;

drop view if exists public.catalog_books;

alter table catalog.books add column published_at date;
update catalog.books
set published_at=make_date(publication_year,1,1)
where publication_year between 1400 and 2100;
alter table catalog.books drop column publication_year;

create view public.catalog_books as
select b.id,b.slug,b.title,b.description,b.authors,b.collections,b.categories,
       b.price_clp,b.isbn,b.pages,b.height_cm,b.width_cm,b.published_at,
       b.cover_id,i.available_quantity
from catalog.books b join inventory.books i on i.id=b.id
where b.published=true;
grant select on public.catalog_books to anon, authenticated, service_role;
comment on view public.catalog_books is 'Published catalog with server-calculated availability';

drop function if exists public.admin_list_books();
create function public.admin_list_books()
returns table(
  id uuid,slug text,title text,description text,authors text[],collections text[],categories text[],
  price_clp integer,isbn text,pages integer,height_cm numeric,width_cm numeric,published_at date,
  published boolean,source_fields jsonb,stock_on_hand integer,stock_reserved integer,available_quantity integer
)
language sql security definer set search_path = public, catalog, inventory as $$
  select b.id,b.slug,b.title,b.description,b.authors,b.collections,b.categories,
    b.price_clp,b.isbn,b.pages,b.height_cm,b.width_cm,b.published_at,
    b.published,b.source_fields,i.stock_on_hand,i.stock_reserved,i.available_quantity
  from catalog.books b join inventory.books i on i.id=b.id
  order by b.published_at desc nulls last,b.title;
$$;
revoke all on function public.admin_list_books() from public, anon, authenticated;
grant execute on function public.admin_list_books() to service_role;

drop function if exists public.admin_create_book(uuid,text,text,text,text[],integer,boolean,integer,text);
drop function if exists public.admin_create_book(uuid,text,text,text,text[],integer,integer,boolean,integer,text);
drop function if exists public.admin_create_book(uuid,text,text,text,text[],integer,date,boolean,integer,text);
create function public.admin_create_book(
  p_id uuid,p_title text,p_slug text,p_description text,p_authors text[],p_price integer,
  p_published_at date,p_published boolean,p_stock integer,p_cover_url text default null
)
returns void language plpgsql security definer set search_path = public, catalog, inventory as $$
begin
  insert into inventory.books(id,title,stock_on_hand)
  values(p_id,p_title,greatest(coalesce(p_stock,0),0));
  insert into catalog.books(id,contentful_id,slug,title,description,authors,price_clp,published_at,published,source_fields)
  values(p_id,'admin-'||p_id,p_slug,p_title,p_description,coalesce(p_authors,'{}'),p_price,p_published_at,coalesce(p_published,false),jsonb_build_object('cover_url',coalesce(p_cover_url,'')));
end;
$$;

drop function if exists public.admin_update_book(uuid,text,text,text,text[],integer,boolean,text);
drop function if exists public.admin_update_book(uuid,text,text,text,text[],integer,integer,boolean,text);
drop function if exists public.admin_update_book(uuid,text,text,text,text[],integer,date,boolean,text);
create function public.admin_update_book(
  p_id uuid,p_title text,p_slug text,p_description text,p_authors text[],p_price integer,
  p_published_at date,p_published boolean,p_cover_url text default null
)
returns void language sql security definer set search_path = public, catalog as $$
  update catalog.books
  set title=p_title,slug=p_slug,description=p_description,authors=coalesce(p_authors,'{}'),
      price_clp=p_price,published_at=p_published_at,published=coalesce(p_published,false),
      source_fields=case when p_cover_url is null then source_fields
        else source_fields || jsonb_build_object('cover_url',p_cover_url) end
  where id=p_id;
$$;

revoke all on function public.admin_create_book(uuid,text,text,text,text[],integer,date,boolean,integer,text) from public, anon, authenticated;
revoke all on function public.admin_update_book(uuid,text,text,text,text[],integer,date,boolean,text) from public, anon, authenticated;
grant execute on function public.admin_create_book(uuid,text,text,text,text[],integer,date,boolean,integer,text) to service_role;
grant execute on function public.admin_update_book(uuid,text,text,text,text[],integer,date,boolean,text) to service_role;

commit;
