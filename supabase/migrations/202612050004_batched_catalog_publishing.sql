begin;

create table if not exists catalog.content_publish_state (
  singleton boolean primary key default true check (singleton),
  revision bigint not null default 0,
  requested_revision bigint not null default 0,
  publishing_revision bigint,
  publishing_started_at timestamptz,
  updated_at timestamptz not null default now()
);

insert into catalog.content_publish_state(singleton) values (true)
on conflict (singleton) do nothing;

alter table catalog.content_publish_state enable row level security;
revoke all on catalog.content_publish_state from public, anon, authenticated;

create or replace function catalog.bump_content_revision()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update catalog.content_publish_state
  set revision = revision + 1, updated_at = now()
  where singleton = true;
  return new;
end;
$$;
revoke all on function catalog.bump_content_revision() from public, anon, authenticated;

drop trigger if exists books_bump_content_revision on catalog.books;
create trigger books_bump_content_revision
after insert or update on catalog.books
for each row execute function catalog.bump_content_revision();

drop trigger if exists posts_bump_content_revision on catalog.posts;
create trigger posts_bump_content_revision
after insert or update on catalog.posts
for each row execute function catalog.bump_content_revision();

create or replace function public.admin_publish_state()
returns table(revision bigint, requested_revision bigint, publishing_revision bigint)
language sql security definer set search_path = '' as $$
  select s.revision, s.requested_revision, s.publishing_revision
  from catalog.content_publish_state s where s.singleton = true;
$$;

create or replace function public.admin_claim_content_publish()
returns table(claimed_revision bigint)
language plpgsql security definer set search_path = '' as $$
begin
  return query
  update catalog.content_publish_state s
  set publishing_revision = s.revision, publishing_started_at = now()
  where s.singleton = true and s.revision > s.requested_revision
    and (s.publishing_revision is null or s.publishing_started_at is null
      or s.publishing_started_at < now() - interval '30 minutes')
  returning s.revision;
end;
$$;

create or replace function public.admin_mark_publish_requested(p_revision bigint)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update catalog.content_publish_state
  set requested_revision = greatest(requested_revision, least(p_revision, revision)),
      publishing_revision = null, publishing_started_at = null, updated_at = now()
  where singleton = true and publishing_revision = p_revision;
end;
$$;

create or replace function public.admin_release_content_publish(p_revision bigint)
returns void language sql security definer set search_path = '' as $$
  update catalog.content_publish_state
  set publishing_revision = null, publishing_started_at = null
  where singleton = true and publishing_revision = p_revision;
$$;

revoke all on function public.admin_publish_state() from public, anon, authenticated;
revoke all on function public.admin_claim_content_publish() from public, anon, authenticated;
revoke all on function public.admin_mark_publish_requested(bigint) from public, anon, authenticated;
revoke all on function public.admin_release_content_publish(bigint) from public, anon, authenticated;
grant execute on function public.admin_publish_state() to service_role;
grant execute on function public.admin_claim_content_publish() to service_role;
grant execute on function public.admin_mark_publish_requested(bigint) to service_role;
grant execute on function public.admin_release_content_publish(bigint) to service_role;

commit;
