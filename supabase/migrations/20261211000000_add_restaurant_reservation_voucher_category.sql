-- Allow restaurant reservation confirmations as a separate voucher category.
alter table public.vouchers
  drop constraint if exists vouchers_category_check;

alter table public.vouchers
  add constraint vouchers_category_check
  check (category in ('flight', 'hotel', 'ticket', 'restaurant', 'transport', 'other'));
