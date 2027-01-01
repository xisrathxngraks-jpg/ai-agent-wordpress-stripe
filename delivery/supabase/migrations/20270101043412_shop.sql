-- Orders and downloads of the shop. Only the "shop" function uses these tables.

create table public.shop_orders (
  session_id     text primary key,          -- Stripe Checkout Session. One row per order.
  product        text not null,
  status         text not null check (status in ('paid', 'refunded', 'disputed')),
  amount         integer not null,          -- in the smallest unit, 2900 = $29.00
  currency       text not null,
  livemode       boolean not null,
  payment_intent text unique,
  paid_at        timestamptz not null,
  created_at     timestamptz not null default now()
);

create table public.shop_downloads (
  id         bigint generated always as identity primary key,
  session_id text not null references public.shop_orders on delete cascade,
  created_at timestamptz not null default now()
);
create index shop_downloads_session_id on public.shop_downloads (session_id);

alter table public.shop_orders enable row level security;
alter table public.shop_downloads enable row level security;
revoke all on public.shop_orders, public.shop_downloads from anon, authenticated;
grant select, insert, update on public.shop_orders to service_role;
grant select, insert on public.shop_downloads to service_role;

-- The files for sale. Private: without a policy, only the shop function can read them.
insert into storage.buckets (id, name, public) values ('products', 'products', false);
