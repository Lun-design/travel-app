import type { Voucher } from './vouchers';

export type VoucherGroup = {
  key: string;
  vouchers: Voucher[];
  primary: Voucher;
};

/** Legacy rows without a batch id remain standalone cards. */
export function groupVouchersForDisplay(vouchers: Voucher[]): VoucherGroup[] {
  const groups = new Map<string, VoucherGroup>();
  for (const voucher of vouchers) {
    const key = voucher.group_id || voucher.id;
    const existing = groups.get(key);
    if (existing) existing.vouchers.push(voucher);
    else groups.set(key, { key, vouchers: [voucher], primary: voucher });
  }
  return [...groups.values()];
}
