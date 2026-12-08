begin;
create function public.admin_list_posts() returns setof catalog.posts
language sql security definer set search_path = '' as $$
select * from catalog.posts order by published_at desc;
$$;
create function public.admin_save_post(p_id text, p_data jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare v_id text := coalesce(p_id, 'admin-' || gen_random_uuid()::text);
begin
if nullif(trim(p_data->>'title'),'') is null or nullif(trim(p_data->>'slug'),'') is null
or nullif(trim(p_data->>'body_markdown'),'') is null then raise exception 'Title, slug and body required'; end if;
if p_id is not null and not exists(select 1 from catalog.posts where contentful_id=p_id) then raise exception 'Unknown post'; end if;
insert into catalog.posts(contentful_id,slug,title,authors,published_at,description,body_markdown,published,source_fields)
values(v_id,p_data->>'slug',p_data->>'title',array(select jsonb_array_elements_text(p_data->'authors')),
(p_data->>'published_at')::timestamptz,coalesce(p_data->>'description',''),p_data->>'body_markdown',
coalesce((p_data->>'published')::boolean,false),jsonb_build_object('cover_url',coalesce(p_data->>'cover_url','')))
on conflict(contentful_id) do update set slug=excluded.slug,title=excluded.title,authors=excluded.authors,
published_at=excluded.published_at,description=excluded.description,body_markdown=excluded.body_markdown,
published=excluded.published,source_fields=catalog.posts.source_fields || excluded.source_fields;
return v_id;
end;
$$;
revoke all on function public.admin_list_posts(), public.admin_save_post(text,jsonb) from public, anon, authenticated;
grant execute on function public.admin_list_posts(), public.admin_save_post(text,jsonb) to service_role;
commit;
