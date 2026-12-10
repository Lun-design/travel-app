import { supabase } from './supabase';
import { buildDocumentPath } from './documents';
import { normalizeVoucherFileType, resolveVoucherUploadMimeType, validateVoucherUploadSize, type Voucher, type VoucherCategory } from './vouchers';

export type UploadVoucherInput = {
  tripId: string;
  userId: string;
  itemId?: string | null;
  title: string;
  fileName: string;
  fileType: string;
  data: ArrayBuffer;
  reservationNumber?: string | null;
  usageAt?: string | null;
  notes?: string | null;
  category?: VoucherCategory | null;
  groupId?: string | null;
};

export type VoucherUpdateInput = {
  item_id?: string | null;
  reservation_number?: string | null;
  usage_at?: string | null;
  notes?: string | null;
  category?: VoucherCategory | null;
};

export async function listVouchers(tripId: string): Promise<Voucher[]> {
  const { data, error } = await supabase
    .from('vouchers')
    .select('*')
    .eq('trip_id', tripId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as Voucher[];
}

export async function uploadVoucher(input: UploadVoucherInput): Promise<Voucher> {
  const mimeType = resolveVoucherUploadMimeType(input.fileName, input.fileType);
  validateVoucherUploadSize(input.data.byteLength);
  const fileType = normalizeVoucherFileType(mimeType);

  const path = buildDocumentPath(input.tripId, input.userId, input.fileName);
  const stored = await supabase.storage.from('travel-documents').upload(path, input.data, {
    contentType: mimeType,
    upsert: false,
  });
  if (stored.error) throw stored.error;

  const { data, error } = await supabase.from('vouchers').insert({
    trip_id: input.tripId,
    item_id: input.itemId || null,
    title: input.title.trim() || input.fileName,
    file_url: null,
    file_type: fileType,
    file_path: path,
    uploaded_by: input.userId,
    reservation_number: input.reservationNumber?.trim() || null,
    usage_at: input.usageAt?.trim() || null,
    notes: input.notes?.trim() || null,
    ...(input.category === undefined ? {} : { category: input.category ?? 'other' }),
    ...(input.groupId === undefined ? {} : { group_id: input.groupId }),
  }).select().single();
  if (error) {
    await supabase.storage.from('travel-documents').remove([path]);
    throw error;
  }
  return data as Voucher;
}

export async function getVoucherPreviewUrl(voucher: Pick<Voucher, 'file_path'>, expiresIn = 900): Promise<string> {
  const { data, error } = await supabase.storage.from('travel-documents').createSignedUrl(voucher.file_path, expiresIn);
  if (error) throw error;
  return data.signedUrl;
}

export async function updateVoucher(id: string, input: VoucherUpdateInput): Promise<Voucher> {
  const payload = {
    ...(input.item_id === undefined ? {} : { item_id: input.item_id }),
    ...(input.reservation_number === undefined ? {} : { reservation_number: input.reservation_number?.trim() || null }),
    ...(input.usage_at === undefined ? {} : { usage_at: input.usage_at?.trim() || null }),
    ...(input.notes === undefined ? {} : { notes: input.notes?.trim() || null }),
    ...(input.category === undefined ? {} : { category: input.category ?? 'other' }),
  };
  const { data, error } = await supabase.from('vouchers').update(payload).eq('id', id).select().single();
  if (error) throw error;
  return data as Voucher;
}

export async function deleteVoucher(voucher: Pick<Voucher, 'id' | 'file_path'>): Promise<void> {
  const removed = await supabase.storage.from('travel-documents').remove([voucher.file_path]);
  if (removed.error) throw removed.error;
  const { error } = await supabase.from('vouchers').delete().eq('id', voucher.id);
  if (error) throw error;
}

export async function updateVouchers(ids: string[], input: VoucherUpdateInput): Promise<Voucher[]> {
  if (!ids.length) return [];
  const payload = {
    ...(input.item_id === undefined ? {} : { item_id: input.item_id }),
    ...(input.reservation_number === undefined ? {} : { reservation_number: input.reservation_number?.trim() || null }),
    ...(input.usage_at === undefined ? {} : { usage_at: input.usage_at?.trim() || null }),
    ...(input.notes === undefined ? {} : { notes: input.notes?.trim() || null }),
    ...(input.category === undefined ? {} : { category: input.category ?? 'other' }),
  };
  const { data, error } = await supabase.from('vouchers').update(payload).in('id', ids).select();
  if (error) throw error;
  return (data ?? []) as Voucher[];
}

export async function deleteVouchers(vouchers: Array<Pick<Voucher, 'id' | 'file_path'>>): Promise<void> {
  if (!vouchers.length) return;
  const removed = await supabase.storage.from('travel-documents').remove(vouchers.map((voucher) => voucher.file_path));
  if (removed.error) throw removed.error;
  const { error } = await supabase.from('vouchers').delete().in('id', vouchers.map((voucher) => voucher.id));
  if (error) throw error;
}
