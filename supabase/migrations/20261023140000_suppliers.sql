create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  title text not null,
  sort integer not null default 0
);

alter table public.suppliers enable row level security;

create policy "read suppliers"
  on public.suppliers
  for select
  to anon, authenticated
  using (true);

alter table public.products
  add column supplier_id uuid references public.suppliers (id);
