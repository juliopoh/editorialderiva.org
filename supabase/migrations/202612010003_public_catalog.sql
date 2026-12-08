-- Public read model. Internal catalog and inventory tables remain private.
create view public.catalog_books as
select b.id, b.slug, b.title, b.description, b.authors, b.collections, b.categories,
       b.price_clp, b.isbn, b.pages, b.height_cm, b.width_cm, b.publication_year,
       b.cover_id, i.available_quantity
from catalog.books b join inventory.books i on i.id = b.id where b.published = true;
create view public.catalog_posts as
select p.contentful_id as id, p.slug, p.title, p.authors, p.published_at,
       p.description, p.body_markdown, p.image_id
from catalog.posts p where p.published = true;
grant usage on schema public to anon, authenticated;
grant select on public.catalog_books, public.catalog_posts to anon, authenticated;
grant select on public.catalog_books, public.catalog_posts to service_role;
comment on view public.catalog_books is 'Published catalog with server-calculated availability';
