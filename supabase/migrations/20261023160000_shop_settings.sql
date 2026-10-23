create table public.shop_settings (
  key text primary key,
  value text not null
);

alter table public.shop_settings enable row level security;

create policy "read shop settings"
  on public.shop_settings
  for select
  to anon, authenticated
  using (true);

insert into public.shop_settings (key, value)
values ('currency', '₽');
