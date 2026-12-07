import { supabase } from './supabase';
import type { SupportedCurrency } from './exchange-rates';

export type ShoppingItem = {
  id: string;
  trip_id: string;
  name: string;
  currency: SupportedCurrency;
  price: number | null;
  quantity: number;
  is_checked: boolean;
  is_favorite: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
};

export type ShoppingItemInput = Pick<ShoppingItem, 'trip_id' | 'name' | 'currency' | 'price' | 'quantity' | 'created_by'> & { id?: string };
export type ShoppingItemChanges = Partial<Pick<ShoppingItem, 'name' | 'currency' | 'price' | 'quantity' | 'is_checked' | 'is_favorite'>>;

function normalize(row: Record<string, unknown>): ShoppingItem {
  return {
    ...(row as unknown as ShoppingItem),
    price: row.price === null || row.price === undefined ? null : Number(row.price),
    quantity: Math.max(1, Math.trunc(Number(row.quantity) || 1)),
    is_checked: Boolean(row.is_checked),
    is_favorite: Boolean(row.is_favorite),
  };
}

export async function listShoppingItems(tripId: string): Promise<ShoppingItem[]> {
  const { data, error } = await supabase.from('shopping_items').select('*').eq('trip_id', tripId).order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []).map((row) => normalize(row as Record<string, unknown>));
}

export async function saveShoppingItem(input: ShoppingItemInput): Promise<ShoppingItem> {
  const name = input.name.trim();
  if (!name) throw new Error('請輸入商品名稱。');
  if (!Number.isInteger(input.quantity) || input.quantity < 1 || input.quantity > 999) throw new Error('數量需介於 1 到 999。');
  if (input.price !== null && (!Number.isFinite(input.price) || input.price < 0)) throw new Error('價格格式不正確。');
  const payload = { trip_id: input.trip_id, name, currency: input.currency, price: input.price, quantity: input.quantity, created_by: input.created_by };
  const query = input.id
    ? supabase.from('shopping_items').update(payload).eq('id', input.id).select().single()
    : supabase.from('shopping_items').insert(payload).select().single();
  const { data, error } = await query;
  if (error) throw error;
  return normalize(data as Record<string, unknown>);
}

export async function updateShoppingItem(id: string, changes: ShoppingItemChanges): Promise<ShoppingItem> {
  const { data, error } = await supabase.from('shopping_items').update(changes).eq('id', id).select().single();
  if (error) throw error;
  return normalize(data as Record<string, unknown>);
}

export async function deleteShoppingItem(id: string): Promise<void> {
  const { error } = await supabase.from('shopping_items').delete().eq('id', id);
  if (error) throw error;
}
