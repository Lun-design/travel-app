begin;

create table if not exists public.trip_travel_bookings (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  kind text not null check (kind in ('flight', 'hotel')),
  title text not null,
  reservation_number text,
  notes text,
  details jsonb not null default '{}'::jsonb,
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists trip_travel_bookings_trip_kind_idx
  on public.trip_travel_bookings(trip_id, kind, created_at);

alter table public.trip_travel_bookings enable row level security;
grant select, insert, update, delete on public.trip_travel_bookings to authenticated;

drop policy if exists trip_travel_bookings_select_member on public.trip_travel_bookings;
create policy trip_travel_bookings_select_member on public.trip_travel_bookings
  for select to authenticated using (private.is_trip_member(trip_id));

drop policy if exists trip_travel_bookings_insert_editor on public.trip_travel_bookings;
create policy trip_travel_bookings_insert_editor on public.trip_travel_bookings
  for insert to authenticated with check (private.can_edit_trip(trip_id) and created_by = auth.uid());

drop policy if exists trip_travel_bookings_update_editor on public.trip_travel_bookings;
create policy trip_travel_bookings_update_editor on public.trip_travel_bookings
  for update to authenticated using (private.can_edit_trip(trip_id))
  with check (private.can_edit_trip(trip_id));

drop policy if exists trip_travel_bookings_delete_editor on public.trip_travel_bookings;
create policy trip_travel_bookings_delete_editor on public.trip_travel_bookings
  for delete to authenticated using (private.can_edit_trip(trip_id));

alter table public.trip_travel_bookings replica identity full;
do $$ begin
  alter publication supabase_realtime add table public.trip_travel_bookings;
exception when duplicate_object then null;
end $$;

notify pgrst, 'reload schema';
commit;
