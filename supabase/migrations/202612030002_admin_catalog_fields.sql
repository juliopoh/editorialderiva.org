drop function if exists public.admin_list_books();
create function public.admin_list_books()
returns table(
  id uuid,
  slug text,
  title text,
  description text,
  authors text[],
  collections text[],
  categories text[],
  price_clp integer,
  isbn text,
  pages integer,
  height_cm numeric,
  width_cm numeric,
  publication_year integer,
  published boolean,
  source_fields jsonb,
  stock_on_hand integer,
  stock_reserved integer,
  available_quantity integer
)
language sql security definer set search_path = public, catalog, inventory as $$
  select b.id,b.slug,b.title,b.description,b.authors,b.collections,b.categories,
    b.price_clp,b.isbn,b.pages,b.height_cm,b.width_cm,b.publication_year,
    b.published,b.source_fields,i.stock_on_hand,i.stock_reserved,i.available_quantity
  from catalog.books b join inventory.books i on i.id=b.id
  order by b.title;
$$;
revoke all on function public.admin_list_books() from public, anon, authenticated;
grant execute on function public.admin_list_books() to service_role;

create or replace function public.admin_set_book_cover(p_id uuid,p_cover_url text)
returns void language sql security definer set search_path = public, catalog as $$
  update catalog.books
  set source_fields = source_fields || jsonb_build_object('cover_url',p_cover_url)
  where id=p_id
    and p_cover_url like 'https://%.supabase.co/storage/v1/object/public/media/%'
    and source_fields->>'cover_url' is distinct from p_cover_url;
$$;
revoke all on function public.admin_set_book_cover(uuid,text) from public, anon, authenticated;
grant execute on function public.admin_set_book_cover(uuid,text) to service_role;

create or replace function public.admin_update_book(
  p_id uuid,p_title text,p_slug text,p_description text,p_authors text[],
  p_price integer,p_published boolean,p_cover_url text default null
)
returns void language sql security definer set search_path = public, catalog as $$
  update catalog.books
  set title=p_title,slug=p_slug,description=p_description,authors=coalesce(p_authors,'{}'),
      price_clp=p_price,published=coalesce(p_published,false),
      source_fields=case when p_cover_url is null then source_fields
        else source_fields || jsonb_build_object('cover_url',p_cover_url) end
  where id=p_id;
$$;
revoke all on function public.admin_update_book(uuid,text,text,text,text[],integer,boolean,text) from public, anon, authenticated;
grant execute on function public.admin_update_book(uuid,text,text,text,text[],integer,boolean,text) to service_role;
