-- Group files selected together so the app can show them as one voucher card.
alter table public.vouchers
  add column if not exists group_id uuid;

create index if not exists vouchers_trip_group_idx
  on public.vouchers (trip_id, group_id)
  where group_id is not null;
