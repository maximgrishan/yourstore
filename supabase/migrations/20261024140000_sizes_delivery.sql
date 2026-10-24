alter table public.categories add column if not exists fit_hint text not null default '';

alter table public.products add column sizes_json jsonb;

update public.products
set sizes_json = (
  select coalesce(jsonb_agg(jsonb_build_object('label', trim(s), 'caption', '')), '[]'::jsonb)
  from unnest(sizes) as s
  where trim(s) <> ''
);

alter table public.products drop column sizes;
alter table public.products rename column sizes_json to sizes;
alter table public.products alter column sizes set default '[]'::jsonb;
alter table public.products alter column sizes set not null;

insert into public.shop_settings (key, value)
values ('delivery', '')
on conflict (key) do nothing;
