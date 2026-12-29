-- VELOUR — Supabase schema (Postgres, Auth, Storage).
-- Apply in the Supabase SQL Editor (from backend/supabase/schema.sql) on a fresh project.
-- The script is re-runnable: tables use IF NOT EXISTS, and policies, functions
-- and triggers are replaced.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

-- Public catalogue. Read by anon + authenticated clients; written only from
-- the dashboard / service role.
create table if not exists public.products (
  id text primary key,
  name text not null,
  category text not null check (category in ('women', 'men')),
  subcategory text not null default '',
  price numeric(10, 2) not null check (price >= 0),
  compare_at_price numeric(10, 2) check (compare_at_price is null or compare_at_price >= 0),
  description text not null default '',
  sizes text[] not null default '{}'::text[],
  images jsonb not null default '{}'::jsonb,
  featured boolean not null default false,
  is_new boolean not null default false,
  trending boolean not null default false,
  created_at timestamptz not null default now()
);

-- One row per authenticated user's saved cart line.
create table if not exists public.carts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  product_id text not null references public.products (id) on delete cascade,
  size text not null,
  quantity integer not null check (quantity > 0),
  updated_at timestamptz not null default now(),
  constraint carts_user_product_size_key unique (user_id, product_id, size)
);

create index if not exists carts_user_id_idx on public.carts (user_id);

-- Orders are created and payment-confirmed only by server-side code using the
-- service-role key. End users may read their own orders and cancel eligible
-- ones via RLS + the guard trigger below.
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id),
  items jsonb not null default '[]'::jsonb,
  subtotal numeric(10, 2) not null default 0 check (subtotal >= 0),
  shipping numeric(10, 2) not null default 0 check (shipping >= 0),
  total numeric(10, 2) not null default 0 check (total >= 0),
  status text not null default 'pending'
    check (status in ('pending', 'paid', 'confirmed', 'shipped', 'delivered', 'cancelled')),
  payment_status text not null default 'unpaid'
    check (payment_status in ('unpaid', 'paid')),
  payment_method text not null default 'paypal',
  payment_receipt_url text,
  contact jsonb not null default '{}'::jsonb,
  shipping_address jsonb,
  cancellation_reason text,
  canceled_at timestamptz,
  canceled_from_status text,
  paypal_order_id text,
  paypal_capture_id text,
  payment_verified_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists orders_user_id_created_at_idx
  on public.orders (user_id, created_at desc);

-- Transactional-email audit / idempotency log. Written only by server code
-- (service-role key); no user-facing policies.
create table if not exists public.email_logs (
  id uuid primary key default gen_random_uuid(),
  email_type text not null,
  reference_id text not null,
  recipient text not null,
  subject text not null,
  status text not null default 'queued',
  error_message text,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  constraint email_logs_type_ref_key unique (email_type, reference_id)
);

-- Abandoned-cart reminder state per user. Written only by the cron route
-- (service-role key); no user-facing policies.
create table if not exists public.cart_abandonments (
  user_id uuid primary key references auth.users (id) on delete cascade,
  cycle_id uuid not null default gen_random_uuid(),
  cart_snapshot jsonb not null default '[]'::jsonb,
  cart_subtotal numeric not null default 0,
  last_activity_at timestamptz not null default now(),
  abandonment_started_at timestamptz not null default now(),
  reminder_1_sent_at timestamptz,
  reminder_2_sent_at timestamptz,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Order cancellation guard (BEFORE UPDATE)
--
-- End-user writes carry a JWT (auth.uid() is not null): they may only cancel
-- pending|paid|confirmed orders and never touch money, items, contact or
-- payment fields. Service-role writes run without a JWT and are intentionally
-- exempt; app code constrains those with WHERE status='pending' AND
-- payment_status='unpaid'.
-- ---------------------------------------------------------------------------
create or replace function public.guard_order_cancellation()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is not null then
    if new.status is distinct from old.status then
      if not (new.status = 'cancelled' and old.status in ('pending', 'paid', 'confirmed')) then
        raise exception 'illegal order status transition: % -> %', old.status, new.status;
      end if;
    end if;

    if new.payment_status is distinct from old.payment_status then
      raise exception 'illegal payment status transition: % -> %', old.payment_status, new.payment_status;
    end if;

    if new.user_id is distinct from old.user_id
       or new.items is distinct from old.items
       or new.subtotal is distinct from old.subtotal
       or new.shipping is distinct from old.shipping
       or new.total is distinct from old.total
       or new.contact is distinct from old.contact
       or new.shipping_address is distinct from old.shipping_address
       or new.payment_receipt_url is distinct from old.payment_receipt_url
       or new.payment_method is distinct from old.payment_method
       or new.paypal_order_id is distinct from old.paypal_order_id
       or new.paypal_capture_id is distinct from old.paypal_capture_id
       or new.payment_verified_at is distinct from old.payment_verified_at
       or new.created_at is distinct from old.created_at then
      raise exception 'order fields are immutable';
    end if;

    if new.status <> 'cancelled'
       and (new.cancellation_reason is distinct from old.cancellation_reason
            or new.canceled_at is distinct from old.canceled_at
            or new.canceled_from_status is distinct from old.canceled_from_status) then
      raise exception 'cancellation fields may only be set while cancelling an order';
    end if;
  end if;

  if new.status = 'cancelled' then
    new.canceled_at := coalesce(new.canceled_at, now());
    new.canceled_from_status := old.status;
  else
    new.canceled_at := null;
    new.canceled_from_status := null;
  end if;

  return new;
end;
$$;

drop trigger if exists guard_order_cancellation on public.orders;
create trigger guard_order_cancellation
  before update on public.orders
  for each row execute function public.guard_order_cancellation();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.products enable row level security;
alter table public.carts enable row level security;
alter table public.orders enable row level security;
alter table public.email_logs enable row level security;
alter table public.cart_abandonments enable row level security;

-- products: everyone can read; no client writes.
drop policy if exists products_public_read on public.products;
create policy products_public_read
  on public.products for select
  to anon, authenticated
  using (true);

-- carts: owners only.
drop policy if exists carts_select_own on public.carts;
create policy carts_select_own
  on public.carts for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists carts_insert_own on public.carts;
create policy carts_insert_own
  on public.carts for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists carts_update_own on public.carts;
create policy carts_update_own
  on public.carts for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists carts_delete_own on public.carts;
create policy carts_delete_own
  on public.carts for delete
  to authenticated
  using (auth.uid() = user_id);

-- orders: owners can read; the only client update is cancellation (the
-- trigger enforces transitions and immutability). No client insert/delete.
drop policy if exists orders_select_own on public.orders;
create policy orders_select_own
  on public.orders for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists orders_update_own_cancel on public.orders;
create policy orders_update_own_cancel
  on public.orders for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id and status = 'cancelled');

-- email_logs and cart_abandonments intentionally have no policies: RLS denies
-- all anon/authenticated access. The service role bypasses RLS.

-- ---------------------------------------------------------------------------
-- Table privileges
-- ---------------------------------------------------------------------------
revoke all on table public.products from anon, authenticated;
grant select on table public.products to anon, authenticated;

revoke all on table public.carts from anon;
revoke all on table public.carts from authenticated;
grant select, insert, update, delete on table public.carts to authenticated;

revoke all on table public.orders from anon;
revoke all on table public.orders from authenticated;
grant select, update on table public.orders to authenticated;

revoke all on table public.email_logs from anon, authenticated;
revoke all on table public.cart_abandonments from anon, authenticated;

-- The service role bypasses RLS but still needs explicit SQL privileges.
grant usage on schema public to service_role;
grant all on table public.products to service_role;
grant all on table public.carts to service_role;
grant all on table public.orders to service_role;
grant all on table public.email_logs to service_role;
grant all on table public.cart_abandonments to service_role;

-- ---------------------------------------------------------------------------
-- Storage: public-read bucket for product imagery
--
-- Upload images from the Supabase dashboard or with the service-role key.
-- Object URLs look like:
--   https://<project-ref>.supabase.co/storage/v1/object/public/product-images/<path>
-- No anon/authenticated write access is granted on storage.objects.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'product-images',
  'product-images',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/avif']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;
