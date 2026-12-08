-- Internal catalog, intentionally not yet exposed to anonymous clients.
create schema catalog;
revoke all on schema catalog from public;
create table catalog.assets (
  contentful_id text primary key,
  title text not null,
  description text,
  source_url text not null check (source_url like 'https://%'),
  storage_path text,
  content_type text not null,
  original_filename text not null,
  details jsonb not null default '{}',
  source_fields jsonb not null
);
create table catalog.books (
  id uuid primary key references inventory.books(id),
  contentful_id text not null unique,
  slug text not null unique,
  title text not null,
  description text not null,
  authors text[] not null,
  collections text[] not null default '{}',
  categories text[] not null default '{}',
  price_clp integer not null check (price_clp >= 0),
  isbn text,
  pages integer check (pages > 0),
  height_cm numeric check (height_cm > 0),
  width_cm numeric check (width_cm > 0),
  publication_year integer,
  cover_id text references catalog.assets(contentful_id),
  published boolean not null default false,
  source_fields jsonb not null
);
create table catalog.posts (
  contentful_id text primary key,
  slug text not null unique,
  title text not null,
  authors text[] not null,
  published_at timestamptz not null,
  description text not null,
  body_markdown text not null,
  image_id text references catalog.assets(contentful_id),
  published boolean not null default false,
  source_fields jsonb not null
);
alter table catalog.assets enable row level security;
alter table catalog.books enable row level security;
alter table catalog.posts enable row level security;
