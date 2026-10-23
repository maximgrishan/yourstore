create table public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  title text not null,
  sort integer not null default 0
);

create table public.products (
  id text primary key,
  title text not null,
  gender text not null check (gender in ('men', 'women', 'unisex')),
  category_id uuid not null references public.categories (id),
  price integer not null check (price >= 0),
  sizes text[] not null default '{}',
  in_stock boolean not null default true,
  tryon boolean not null default true,
  image_path text not null,
  created_at timestamptz not null default now()
);

alter table public.categories enable row level security;
alter table public.products enable row level security;

create policy "read categories"
  on public.categories
  for select
  to anon, authenticated
  using (true);

create policy "read live products"
  on public.products
  for select
  to anon, authenticated
  using (in_stock and tryon);

insert into storage.buckets (id, name, public)
values ('garments', 'garments', true)
on conflict (id) do nothing;

create policy "garments public read"
  on storage.objects
  for select
  to anon, authenticated
  using (bucket_id = 'garments');

insert into public.categories (slug, title, sort)
values
  ('top', 'Верх', 1),
  ('bottom', 'Низ', 2),
  ('dress', 'Платья', 3),
  ('outerwear', 'Верхняя одежда', 4);
