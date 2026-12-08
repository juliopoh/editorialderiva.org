begin;

alter table catalog.content_publish_state
  add column if not exists publish_requested_at timestamptz,
  add column if not exists last_requested_changes jsonb not null default '[]'::jsonb;

create table if not exists catalog.content_publish_changes (
  change_id bigint generated always as identity primary key,
  content_type text not null check (content_type in ('book', 'post')),
  content_id text not null,
  title text not null,
  action text not null check (action in ('created', 'updated', 'deleted')),
  revision bigint not null,
  changed_at timestamptz not null default now()
);

create index if not exists content_publish_changes_revision_idx
  on catalog.content_publish_changes (revision);

alter table catalog.content_publish_changes enable row level security;
revoke all on catalog.content_publish_changes from public, anon, authenticated;

create or replace function catalog.bump_content_revision()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_revision bigint;
  v_type text;
  v_id text;
  v_title text;
  v_action text := case TG_OP when 'INSERT' then 'created' when 'UPDATE' then 'updated' else 'deleted' end;
begin
  if TG_TABLE_NAME = 'books' then
    v_type := 'book';
    v_id := case when TG_OP = 'DELETE' then OLD.id::text else NEW.id::text end;
    v_title := case when TG_OP = 'DELETE' then OLD.title else NEW.title end;
  else
    v_type := 'post';
    v_id := case when TG_OP = 'DELETE' then OLD.contentful_id else NEW.contentful_id end;
    v_title := case when TG_OP = 'DELETE' then OLD.title else NEW.title end;
  end if;

  update catalog.content_publish_state
  set revision = revision + 1, updated_at = now()
  where singleton = true
  returning revision into v_revision;

  insert into catalog.content_publish_changes(content_type, content_id, title, action, revision)
  values (v_type, v_id, v_title, v_action, v_revision);

  if TG_OP = 'DELETE' then return OLD; end if;
  return NEW;
end;
$$;
revoke all on function catalog.bump_content_revision() from public, anon, authenticated;

drop trigger if exists books_bump_content_revision on catalog.books;
create trigger books_bump_content_revision
after insert or update or delete on catalog.books
for each row execute function catalog.bump_content_revision();

drop trigger if exists posts_bump_content_revision on catalog.posts;
create trigger posts_bump_content_revision
after insert or update or delete on catalog.posts
for each row execute function catalog.bump_content_revision();

create or replace function public.admin_publish_snapshot()
returns jsonb language sql security definer set search_path = '' as $$
  select jsonb_build_object(
    'revision', s.revision,
    'requested_revision', s.requested_revision,
    'publishing_revision', s.publishing_revision,
    'publishing_started_at', s.publishing_started_at,
    'requested_at', s.publish_requested_at,
    'last_changes', s.last_requested_changes,
    'changes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'content_type', pending.content_type,
        'content_id', pending.content_id,
        'title', pending.title,
        'action', pending.action,
        'changed_at', pending.changed_at
      ) order by pending.changed_at desc)
      from (
        select distinct on (c.content_type, c.content_id)
          c.content_type, c.content_id, c.title, c.action, c.changed_at
        from catalog.content_publish_changes c
        where c.revision > s.requested_revision
        order by c.content_type, c.content_id, c.revision desc
      ) pending
    ), '[]'::jsonb)
  )
  from catalog.content_publish_state s
  where s.singleton = true;
$$;

create or replace function public.admin_claim_publish_retry(p_revision bigint)
returns table(claimed_revision bigint)
language plpgsql security definer set search_path = '' as $$
begin
  return query
  update catalog.content_publish_state s
  set publishing_revision = p_revision, publishing_started_at = now()
  where s.singleton = true and s.requested_revision = p_revision
    and s.publish_requested_at < now() - interval '30 minutes'
    and (s.publishing_revision is null or s.publishing_started_at is null
      or s.publishing_started_at < now() - interval '30 minutes')
  returning s.requested_revision;
end;
$$;

create or replace function public.admin_mark_publish_requested(p_revision bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_changes jsonb;
  v_requested_revision bigint;
begin
  select coalesce(jsonb_agg(jsonb_build_object(
    'content_type', pending.content_type,
    'content_id', pending.content_id,
    'title', pending.title,
    'action', pending.action,
    'changed_at', pending.changed_at
  ) order by pending.changed_at desc), '[]'::jsonb)
  into v_changes
  from (
    select distinct on (c.content_type, c.content_id)
      c.content_type, c.content_id, c.title, c.action, c.changed_at
    from catalog.content_publish_changes c
    join catalog.content_publish_state s on s.singleton = true
    where c.revision > s.requested_revision and c.revision <= p_revision
    order by c.content_type, c.content_id, c.revision desc
  ) pending;

  update catalog.content_publish_state
  set requested_revision = greatest(requested_revision, least(p_revision, revision)),
      publish_requested_at = now(),
      last_requested_changes = case when jsonb_array_length(v_changes) > 0
        then v_changes else last_requested_changes end,
      publishing_revision = null,
      publishing_started_at = null,
      updated_at = now()
  where singleton = true and publishing_revision = p_revision
  returning requested_revision into v_requested_revision;

  if v_requested_revision is not null then
    delete from catalog.content_publish_changes where revision <= v_requested_revision;
  end if;
end;
$$;

revoke all on function public.admin_publish_snapshot() from public, anon, authenticated;
revoke all on function public.admin_claim_publish_retry(bigint) from public, anon, authenticated;
grant execute on function public.admin_publish_snapshot() to service_role;
grant execute on function public.admin_claim_publish_retry(bigint) to service_role;
grant execute on function public.admin_mark_publish_requested(bigint) to service_role;

commit;
