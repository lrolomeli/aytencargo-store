begin;

alter table businesses
  add column if not exists pickup_address text not null default '',
  add column if not exists contact_phone text not null default '';

create table store_products (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  catalog_product_id uuid not null,
  is_active boolean not null default true,
  price_cents integer not null check (price_cents >= 0),
  compare_at_price_cents integer
    check (compare_at_price_cents is null or compare_at_price_cents >= 0),
  track_stock boolean not null default false,
  stock integer not null default 0 check (stock >= 0),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, catalog_product_id)
);

create index store_products_business_idx
  on store_products (business_id, sort_order, created_at);

alter table order_items
  add column if not exists store_product_id uuid,
  add column if not exists tracked_stock boolean not null default false;

create table courier_profiles (
  user_id uuid primary key references platform_profiles(id) on delete cascade,
  phone text not null default '',
  vehicle text not null default '',
  fee_cents integer not null default 0 check (fee_cents >= 0),
  is_available boolean not null default false,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'suspended')),
  admin_notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  approved_at timestamptz
);

create table delivery_jobs (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  business_id uuid not null references businesses(id) on delete cascade,
  courier_user_id uuid not null references platform_profiles(id) on delete restrict,
  pickup_address text not null,
  pickup_phone text not null default '',
  customer_name text not null,
  customer_phone text not null,
  delivery_address text not null,
  delivery_notes text,
  items_summary jsonb not null default '[]'::jsonb,
  fee_cents integer not null check (fee_cents >= 0),
  status text not null default 'assigned'
    check (status in ('assigned', 'picked_up', 'delivered', 'canceled')),
  assigned_at timestamptz not null default now(),
  picked_up_at timestamptz,
  delivered_at timestamptz,
  canceled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index delivery_jobs_active_order_uq
  on delivery_jobs (order_id)
  where status in ('assigned', 'picked_up', 'delivered');

create index delivery_jobs_courier_idx
  on delivery_jobs (courier_user_id, status);

commit;
