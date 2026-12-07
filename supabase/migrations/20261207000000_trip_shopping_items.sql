-- Shared shopping list scoped to a trip.
create table if not exists public.shopping_items (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  currency text not null default 'JPY' check (currency in ('TWD', 'JPY', 'KRW', 'USD', 'EUR')),
  price numeric(14, 2) check (price is null or price >= 0),
  quantity integer not null default 1 check (quantity between 1 and 999),
  is_checked boolean not null default false,
  is_favorite boolean not null default false,
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists shopping_items_trip_created_idx
  on public.shopping_items(trip_id, created_at desc);

alter table public.shopping_items enable row level security;
grant select, insert, update, delete on public.shopping_items to authenticated;

drop policy if exists shopping_items_select_member on public.shopping_items;
create policy shopping_items_select_member on public.shopping_items
  for select to authenticated
  using (private.is_trip_member(trip_id));

drop policy if exists shopping_items_insert_member on public.shopping_items;
create policy shopping_items_insert_member on public.shopping_items
  for insert to authenticated
  with check (private.is_trip_member(trip_id) and created_by = auth.uid());

drop policy if exists shopping_items_update_member on public.shopping_items;
create policy shopping_items_update_member on public.shopping_items
  for update to authenticated
  using (private.is_trip_member(trip_id))
  with check (private.is_trip_member(trip_id));

drop policy if exists shopping_items_delete_member on public.shopping_items;
create policy shopping_items_delete_member on public.shopping_items
  for delete to authenticated
  using (private.is_trip_member(trip_id));
