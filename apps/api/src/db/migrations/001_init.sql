begin;

create extension if not exists citext;

create table businesses (
  id uuid primary key default gen_random_uuid(),
  platform_business_id uuid unique,
  slug citext not null unique,
  name text not null,
  title text not null default '',
  description text not null default '',
  is_published boolean not null default false,
  published_at timestamptz,
  pickup_enabled boolean not null default true,
  delivery_enabled boolean not null default true,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table platform_profiles (
  id uuid primary key,
  email citext not null,
  display_name text not null,
  updated_at timestamptz not null default now()
);

create table customer_profiles (
  user_id uuid primary key,
  phone text not null default '',
  address text not null default '',
  updated_at timestamptz not null default now()
);

create table business_members (
  business_id uuid not null references businesses(id) on delete cascade,
  user_id uuid not null,
  role text not null check (role in ('owner', 'admin', 'staff')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (business_id, user_id)
);

create table user_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  token_hash bytea not null unique,
  csrf_token_hash bytea not null,
  expires_at timestamptz not null,
  ttl_days integer not null default 30,
  remember_me boolean not null default true,
  last_seen_at timestamptz,
  ip text,
  user_agent text,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create index user_sessions_user_idx on user_sessions (user_id, expires_at desc);

create table oidc_auth_states (
  id uuid primary key default gen_random_uuid(),
  state_hash text not null unique,
  code_verifier text not null,
  business_id uuid,
  slug citext,
  return_to text,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index oidc_auth_states_expires_idx on oidc_auth_states (expires_at);

create table orders (
  id uuid primary key,
  code text not null unique,
  business_id uuid not null references businesses(id) on delete restrict,
  customer_user_id uuid not null,
  customer_name text not null,
  customer_phone text not null,
  customer_email citext,
  fulfillment text not null check (fulfillment in ('pickup', 'delivery')),
  delivery_address text,
  delivery_notes text,
  status text not null default 'pending'
    check (status in ('pending', 'confirmed', 'preparing', 'ready', 'out_for_delivery', 'delivered', 'canceled')),
  subtotal_cents integer not null check (subtotal_cents >= 0),
  total_cents integer not null check (total_cents >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  confirmed_at timestamptz,
  canceled_at timestamptz
);

create index orders_business_created_idx on orders (business_id, created_at desc);
create index orders_customer_created_idx on orders (customer_user_id, created_at desc);

create table order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  product_id uuid not null,
  product_name text not null,
  product_sku text,
  unit_price_cents integer not null check (unit_price_cents >= 0),
  quantity integer not null check (quantity > 0),
  line_total_cents integer not null check (line_total_cents >= 0),
  image_url text,
  created_at timestamptz not null default now()
);

create index order_items_order_idx on order_items (order_id);

commit;
