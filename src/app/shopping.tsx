import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { TripModuleLayout, type TripModuleContext } from '@/components/TripModuleLayout';
import { EDITORIAL_COLORS } from '@/lib/theme';
import { convertToTwd, exchangeRateService, getDefaultExchangeRateSnapshot, SUPPORTED_CURRENCIES, type ExchangeRateSnapshot, type SupportedCurrency } from '@/lib/exchange-rates';
import { deleteShoppingItem, listShoppingItems, saveShoppingItem, updateShoppingItem, type ShoppingItem } from '@/lib/shopping-api';

type ItemFilter = '全部' | '未購買' | '已購買';
const CURRENCY_LABELS: Record<SupportedCurrency, string> = { TWD: '台幣 TWD', JPY: '日圓 JPY', KRW: '韓元 KRW', USD: '美元 USD', EUR: '歐元 EUR' };

function getShoppingLoadError(cause: unknown): string {
  if (cause && typeof cause === 'object') {
    const error = cause as Record<string, unknown>;
    if (error.code === '42P01' || error.code === 'PGRST205') return '找不到購物清單資料表，請先在 Supabase 套用購物清單 migration。';
    const message = [error.message, error.details, error.hint, error.code, error.status]
      .filter((value) => typeof value === 'string' || typeof value === 'number')
      .map(String).filter(Boolean).join(' · ');
    if (message) return `購物清單載入失敗：${message}`;
  }
  if (cause instanceof Error && cause.message) return cause.message;
  return '無法載入購物清單，請檢查網路後重試。';
}

function ShoppingPanel({ context }: { context: TripModuleContext }) {
  const [items, setItems] = useState<ShoppingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<ItemFilter>('全部');
  const [currency, setCurrency] = useState<SupportedCurrency>('JPY');
  const [snapshot, setSnapshot] = useState<ExchangeRateSnapshot>(() => getDefaultExchangeRateSnapshot());
  const [manualRate, setManualRate] = useState('');
  const [manualRateOpen, setManualRateOpen] = useState(false);
  const [exchangeOpen, setExchangeOpen] = useState(false);
  const [itemModalVisible, setItemModalVisible] = useState(false);
  const [editing, setEditing] = useState<ShoppingItem | null>(null);
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [formError, setFormError] = useState('');
  const loadRequestId = useRef(0);

  const load = useCallback(async () => {
    const requestId = ++loadRequestId.current;
    setLoading(true); setError('');
    try {
      const loaded = await listShoppingItems(context.tripId);
      if (requestId === loadRequestId.current) setItems(loaded);
    }
    catch (cause) {
      console.error('[shopping] failed to load items', cause);
      if (requestId === loadRequestId.current) setError(getShoppingLoadError(cause));
    }
    finally { if (requestId === loadRequestId.current) setLoading(false); }
  }, [context.tripId]);

  useEffect(() => {
    void load();
    if (typeof window === 'undefined') return () => { loadRequestId.current++; };
    const onOnline = () => { void load(); };
    window.addEventListener('online', onOnline);
    return () => { loadRequestId.current++; window.removeEventListener('online', onOnline); };
  }, [load]);
  useEffect(() => {
    let current = true;
    void exchangeRateService.getSnapshot().then((value) => { if (current) { setSnapshot(value); setManualRate(String(value.rates[currency])); } });
    return () => { current = false; };
  }, [currency]);

  const visibleItems = useMemo(() => items.filter((item) => {
    if (filter === '未購買' && item.is_checked) return false;
    if (filter === '已購買' && !item.is_checked) return false;
    return !query.trim() || item.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
  }), [filter, items, query]);
  const checkedCount = items.filter((item) => item.is_checked).length;
  const totalTwd = items.filter((item) => !item.is_checked && item.price !== null).reduce((sum, item) => sum + convertToTwd(item.price! * item.quantity, item.currency, snapshot.rates), 0);

  async function refreshAll() {
    setBusyId('refresh');
    try { const next = await exchangeRateService.getSnapshot(true); setSnapshot(next); await load(); }
    finally { setBusyId(null); }
  }

  function openAdd() { setEditing(null); setName(''); setPrice(''); setQuantity('1'); setFormError(''); setItemModalVisible(true); }
  function openEdit(item: ShoppingItem) { setEditing(item); setName(item.name); setPrice(item.price === null ? '' : String(item.price)); setQuantity(String(item.quantity)); setCurrency(item.currency); setFormError(''); setItemModalVisible(true); }

  async function saveItem() {
    const parsedPrice = price.trim() ? Number(price) : null;
    const parsedQuantity = Number(quantity);
    if (!name.trim()) { setFormError('請輸入商品名稱。'); return; }
    if (parsedPrice !== null && (!Number.isFinite(parsedPrice) || parsedPrice < 0)) { setFormError('價格需為 0 或正數。'); return; }
    if (!Number.isInteger(parsedQuantity) || parsedQuantity < 1 || parsedQuantity > 999) { setFormError('數量需介於 1 到 999。'); return; }
    setBusyId(editing?.id ?? 'save'); setFormError('');
    try {
      const saved = await saveShoppingItem({ id: editing?.id, trip_id: context.tripId, name, currency, price: parsedPrice, quantity: parsedQuantity, created_by: context.data.userId });
      setItems((current) => current.some((item) => item.id === saved.id) ? current.map((item) => item.id === saved.id ? saved : item) : [saved, ...current]);
      setItemModalVisible(false);
    } catch (cause) { setFormError(cause instanceof Error ? cause.message : '儲存失敗。'); }
    finally { setBusyId(null); }
  }

  async function updateItem(item: ShoppingItem, changes: Parameters<typeof updateShoppingItem>[1]) {
    setBusyId(item.id); setError('');
    const previous = item;
    setItems((current) => current.map((value) => value.id === item.id ? { ...value, ...changes } : value));
    try { const saved = await updateShoppingItem(item.id, changes); setItems((current) => current.map((value) => value.id === item.id ? saved : value)); }
    catch (cause) { setItems((current) => current.map((value) => value.id === item.id ? previous : value)); setError(cause instanceof Error ? cause.message : '更新失敗。'); }
    finally { setBusyId(null); }
  }

  async function removeItem(item: ShoppingItem) {
    setBusyId(item.id); setError('');
    try { await deleteShoppingItem(item.id); setItems((current) => current.filter((value) => value.id !== item.id)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : '刪除失敗。'); }
    finally { setBusyId(null); }
  }

  async function saveManualRate() {
    const value = Number(manualRate);
    if (!Number.isFinite(value) || value <= 0 || currency === 'TWD') { setError('匯率需為正數，台幣不需設定匯率。'); return; }
    setBusyId('rate'); setError('');
    try { setSnapshot(await exchangeRateService.setManualRate(currency, value)); setManualRateOpen(false); }
    catch (cause) { setError(cause instanceof Error ? cause.message : '匯率儲存失敗。'); }
    finally { setBusyId(null); }
  }

  return <View style={styles.content}>
    <View style={styles.toolbar}><Pressable style={styles.toolButton} onPress={() => void refreshAll()} disabled={busyId === 'refresh'}><Text style={styles.toolText}>{busyId === 'refresh' ? '更新中…' : '↻ 更新清單'}</Text></Pressable><Pressable accessibilityRole="button" accessibilityState={{ expanded: exchangeOpen }} style={styles.toolButton} onPress={() => setExchangeOpen((current) => !current)}><Text style={styles.toolText}>匯率工具　{exchangeOpen ? '⌃' : '⌄'}</Text></Pressable></View>
    {exchangeOpen ? <View style={styles.exchangeCard}><View style={styles.exchangeHeading}><Text style={styles.cardHeading}>旅行匯率</Text><Pressable onPress={() => setManualRateOpen((current) => !current)}><Text style={styles.link}>手動設定</Text></Pressable></View><View style={styles.exchangeRow}><Pressable style={styles.currencySelect} onPress={() => { const index = SUPPORTED_CURRENCIES.indexOf(currency); setCurrency(SUPPORTED_CURRENCIES[(index + 1) % SUPPORTED_CURRENCIES.length]); }}><Text style={styles.currencyText}>{CURRENCY_LABELS[currency]}　⌄</Text></Pressable><Text style={styles.arrow}>→</Text><View style={styles.rateValue}><Text style={styles.rateNumber}>{snapshot.rates[currency]?.toFixed(currency === 'JPY' ? 4 : 3) ?? '—'}</Text></View><Text style={styles.twd}>TWD</Text></View><Text style={styles.rateHint}>1 {currency} = NT${snapshot.rates[currency]?.toFixed(3) ?? '—'}　{snapshot.source === 'manual' ? '手動匯率' : snapshot.source === 'live' ? '即時匯率' : '參考匯率'}</Text>{manualRateOpen ? <View style={styles.manualRow}><Text style={styles.muted}>1 {currency} =</Text><TextInput value={manualRate} onChangeText={setManualRate} keyboardType="decimal-pad" style={styles.manualInput} placeholder="輸入台幣匯率" /><Text style={styles.muted}>TWD</Text><Pressable style={styles.saveRate} onPress={() => void saveManualRate()}><Text style={styles.saveRateText}>儲存</Text></Pressable></View> : null}</View> : null}
    <View style={styles.searchRow}><TextInput value={query} onChangeText={setQuery} style={styles.searchInput} placeholder="搜尋商品" /><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>{(['全部', '未購買', '已購買'] as ItemFilter[]).map((value) => <Pressable key={value} onPress={() => setFilter(value)} style={[styles.filter, filter === value && styles.filterActive]}><Text style={[styles.filterText, filter === value && styles.filterTextActive]}>{value}</Text></Pressable>)}</ScrollView></View>
    <View style={styles.listHeading}><Text style={styles.listTitle}>▢ 購物清單　{items.length} 項</Text><Pressable style={styles.addButton} onPress={openAdd}><Text style={styles.addButtonText}>＋ 新增商品</Text></Pressable></View>
    {error ? <View style={styles.errorRow}><Text accessibilityRole="alert" style={styles.error}>{error}</Text><Pressable accessibilityRole="button" onPress={() => void load()} style={styles.retryButton}><Text style={styles.retryText}>重試</Text></Pressable></View> : null}
    {loading ? <View style={styles.loading}><ActivityIndicator color={EDITORIAL_COLORS.terracotta} /><Text style={styles.muted}>正在整理購物清單…</Text></View> : null}
    {!loading && items.length ? <View style={styles.summary}><Text style={styles.summaryLabel}>已完成 {checkedCount} / {items.length}</Text><Text style={styles.summaryAmount}>預估尚需 NT${Math.round(totalTwd).toLocaleString()}</Text></View> : null}
    {!loading && visibleItems.map((item) => <View key={item.id} style={[styles.itemCard, item.is_checked && styles.itemChecked]}>
      <Pressable accessibilityRole="checkbox" accessibilityLabel={`標記${item.name}為${item.is_checked ? '未購買' : '已購買'}`} accessibilityState={{ checked: item.is_checked, disabled: busyId === item.id }} onPress={() => void updateItem(item, { is_checked: !item.is_checked })} style={styles.checkbox}><Text style={styles.checkboxText}>{item.is_checked ? '🐾' : ''}</Text></Pressable>
      <Pressable style={styles.productIcon} onPress={() => openEdit(item)}><Text style={styles.productIconText}>🛍️</Text></Pressable>
      <Pressable style={styles.itemCopy} onPress={() => openEdit(item)}><Text numberOfLines={2} style={[styles.itemName, item.is_checked && styles.done]}>{item.name}</Text><Text style={styles.itemPrice}>{item.price === null ? '尚未查價' : `${item.price} ${item.currency}　≈ NT$${convertToTwd(item.price * item.quantity, item.currency, snapshot.rates).toFixed(0)}`}</Text></Pressable>
      <View style={styles.stepper}><Pressable accessibilityLabel={`減少${item.name}數量`} style={styles.stepperButton} onPress={() => item.quantity <= 1 ? void removeItem(item) : void updateItem(item, { quantity: item.quantity - 1 })}><Text style={styles.stepperText}>{item.quantity <= 1 ? '×' : '−'}</Text></Pressable><Text style={styles.quantity}>{item.quantity}</Text><Pressable accessibilityLabel={`增加${item.name}數量`} style={styles.stepperButton} onPress={() => void updateItem(item, { quantity: item.quantity + 1 })}><Text style={styles.stepperText}>＋</Text></Pressable></View>
      <Pressable accessibilityRole="button" accessibilityLabel={`${item.is_favorite ? '取消' : '加入'}${item.name}收藏`} onPress={() => void updateItem(item, { is_favorite: !item.is_favorite })} style={styles.favorite}><Text style={styles.favoriteText}>{item.is_favorite ? '♥' : '♧'}</Text></Pressable>
    </View>)}
    {!loading && !visibleItems.length ? <View style={styles.empty}><Text style={styles.emptyTitle}>{items.length ? '沒有符合搜尋條件的商品' : '購物清單還是空的'}</Text><Text style={styles.muted}>{items.length ? '試試其他關鍵字或切換篩選。' : '把想買的伴手禮與旅行用品先記下來。'}</Text></View> : null}

    <Modal visible={itemModalVisible} transparent animationType="slide" onRequestClose={() => setItemModalVisible(false)}><View style={styles.modalBackdrop}><View style={styles.modal}>
      <Text style={styles.modalTitle}>{editing ? '編輯商品' : '新增商品'}</Text><TextInput value={name} onChangeText={setName} placeholder="商品名稱" style={styles.formInput} autoFocus />
      <View style={styles.row}><TextInput value={price} onChangeText={setPrice} placeholder="價格（可稍後補）" keyboardType="decimal-pad" style={[styles.formInput, styles.priceInput]} /><Pressable style={styles.currencySelect} onPress={() => { const index = SUPPORTED_CURRENCIES.indexOf(currency); setCurrency(SUPPORTED_CURRENCIES[(index + 1) % SUPPORTED_CURRENCIES.length]); }}><Text style={styles.currencyText}>{currency}　⌄</Text></Pressable></View>
      <Text style={styles.fieldLabel}>數量</Text><TextInput value={quantity} onChangeText={setQuantity} keyboardType="number-pad" style={styles.formInput} />{formError ? <Text style={styles.error}>{formError}</Text> : null}
      <View style={styles.modalActions}>{editing ? <Pressable style={styles.deleteButton} disabled={busyId === editing.id} onPress={() => { setItemModalVisible(false); void removeItem(editing); }}><Text style={styles.deleteText}>刪除</Text></Pressable> : null}<Pressable style={styles.cancelButton} onPress={() => setItemModalVisible(false)}><Text style={styles.cancelText}>取消</Text></Pressable><Pressable style={styles.confirmButton} disabled={Boolean(busyId)} onPress={() => void saveItem()}><Text style={styles.confirmText}>{busyId === (editing?.id ?? 'save') ? '儲存中…' : '儲存商品'}</Text></Pressable></View>
    </View></View></Modal>
  </View>;
}

export default function ShoppingScreen() {
  return <TripModuleLayout active="shopping" title="旅行購物" eyebrow="TRIP SHOPPING">{(context) => <ShoppingPanel context={context} />}</TripModuleLayout>;
}

const styles = StyleSheet.create({
  content: { gap: 18 },
  toolbar: { flexDirection: 'row', justifyContent: 'flex-start', flexWrap: 'wrap', gap: 8, padding: 5, alignSelf: 'flex-start', borderRadius: 999, backgroundColor: EDITORIAL_COLORS.biscuit },
  toolButton: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 999, backgroundColor: EDITORIAL_COLORS.sand },
  toolText: { color: EDITORIAL_COLORS.terracotta, fontSize: 11, fontWeight: '800' },
  exchangeCard: { padding: 20, borderRadius: 24, borderWidth: 1, borderColor: EDITORIAL_COLORS.line, backgroundColor: EDITORIAL_COLORS.paper, gap: 14, boxShadow: '0px 8px 22px rgba(53,39,27,0.06)' },
  exchangeHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardHeading: { color: EDITORIAL_COLORS.charcoal, fontSize: 16, fontWeight: '800' },
  link: { color: EDITORIAL_COLORS.terracotta, fontWeight: '700', fontSize: 12 },
  exchangeRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  currencySelect: { minHeight: 42, minWidth: 106, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 9, borderRadius: 10, backgroundColor: EDITORIAL_COLORS.paper },
  currencyText: { color: EDITORIAL_COLORS.charcoal, fontSize: 11, fontWeight: '700' },
  arrow: { color: EDITORIAL_COLORS.charcoal, fontSize: 17, fontWeight: '800' },
  rateValue: { flex: 1, minHeight: 42, justifyContent: 'center', paddingHorizontal: 10, borderRadius: 10, backgroundColor: EDITORIAL_COLORS.paper },
  rateNumber: { color: EDITORIAL_COLORS.charcoal, fontSize: 15, fontWeight: '800' },
  twd: { color: EDITORIAL_COLORS.taupe, fontWeight: '700' },
  rateHint: { color: EDITORIAL_COLORS.taupe, fontSize: 11 },
  manualRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 7, paddingTop: 7, borderTopWidth: 1, borderTopColor: EDITORIAL_COLORS.line },
  manualInput: { width: 88, minHeight: 38, borderWidth: 1, borderColor: EDITORIAL_COLORS.line, borderRadius: 8, paddingHorizontal: 8, backgroundColor: EDITORIAL_COLORS.paper, color: EDITORIAL_COLORS.charcoal },
  saveRate: { minHeight: 38, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 9, backgroundColor: EDITORIAL_COLORS.terracotta },
  saveRateText: { color: EDITORIAL_COLORS.paper, fontWeight: '800', fontSize: 11 },
  muted: { color: EDITORIAL_COLORS.taupe, fontSize: 11 },
  searchRow: { gap: 10, padding: 14, borderRadius: 22, borderWidth: 1, borderColor: EDITORIAL_COLORS.line, backgroundColor: EDITORIAL_COLORS.paper },
  searchInput: { minHeight: 50, paddingHorizontal: 16, borderRadius: 14, borderWidth: 1, borderColor: EDITORIAL_COLORS.line, backgroundColor: EDITORIAL_COLORS.oat, color: EDITORIAL_COLORS.charcoal, fontSize: 15 },
  filters: { gap: 7, paddingVertical: 3 },
  filter: { minHeight: 38, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 999, backgroundColor: EDITORIAL_COLORS.sand },
  filterActive: { backgroundColor: EDITORIAL_COLORS.terracottaSoft },
  filterText: { color: EDITORIAL_COLORS.taupe, fontSize: 10, fontWeight: '700' },
  filterTextActive: { color: EDITORIAL_COLORS.terracotta },
  listHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 2, paddingVertical: 3, paddingHorizontal: 2 },
  listTitle: { color: EDITORIAL_COLORS.charcoal, fontWeight: '900', fontSize: 19, letterSpacing: -0.35 },
  addButton: { minHeight: 46, justifyContent: 'center', paddingHorizontal: 17, borderRadius: 15, backgroundColor: EDITORIAL_COLORS.terracotta, boxShadow: '0px 4px 12px rgba(164,95,60,0.18)' },
  addButtonText: { color: EDITORIAL_COLORS.paper, fontSize: 11, fontWeight: '800' },
  summary: { minHeight: 76, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10, paddingHorizontal: 19, paddingVertical: 15, borderRadius: 20, backgroundColor: EDITORIAL_COLORS.biscuit, borderWidth: 1, borderColor: '#E8D9C8' },
  summaryLabel: { color: EDITORIAL_COLORS.taupe, fontSize: 12, fontWeight: '800' },
  summaryAmount: { color: EDITORIAL_COLORS.charcoal, fontSize: 16, fontWeight: '900' },
  itemCard: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 14, paddingVertical: 13, minHeight: 84, borderRadius: 18, borderWidth: 1, borderColor: EDITORIAL_COLORS.line, backgroundColor: EDITORIAL_COLORS.paper, boxShadow: '0px 5px 16px rgba(53,39,27,0.045)' },
  itemChecked: { opacity: 0.76, backgroundColor: '#F0EEE8' },
  checkbox: { width: 29, height: 29, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: EDITORIAL_COLORS.taupe, borderRadius: 8 },
  checkboxText: { color: EDITORIAL_COLORS.terracotta, fontSize: 16 },
  productIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: EDITORIAL_COLORS.terracottaSoft },
  productIconText: { fontSize: 20 },
  itemCopy: { flex: 1, minWidth: 0, gap: 3 },
  itemName: { color: EDITORIAL_COLORS.charcoal, fontSize: 15, fontWeight: '800' },
  done: { textDecorationLine: 'line-through', color: EDITORIAL_COLORS.taupe },
  itemPrice: { color: EDITORIAL_COLORS.taupe, fontSize: 11, marginTop: 1 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 2, borderRadius: 999, backgroundColor: EDITORIAL_COLORS.sand },
  stepperButton: { minWidth: 34, minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  stepperText: { color: EDITORIAL_COLORS.charcoal, fontWeight: '800' },
  quantity: { minWidth: 16, textAlign: 'center', color: EDITORIAL_COLORS.charcoal, fontWeight: '800', fontSize: 11 },
  favorite: { minWidth: 30, minHeight: 38, alignItems: 'center', justifyContent: 'center' },
  favoriteText: { color: EDITORIAL_COLORS.terracotta, fontSize: 18 },
  errorRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  error: { flex: 1, color: EDITORIAL_COLORS.dangerText, backgroundColor: EDITORIAL_COLORS.dangerSoft, padding: 9, borderRadius: 9, fontSize: 11 },
  retryButton: { minHeight: 38, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 9, backgroundColor: EDITORIAL_COLORS.sand },
  retryText: { color: EDITORIAL_COLORS.terracotta, fontWeight: '800', fontSize: 11 },
  loading: { minHeight: 90, alignItems: 'center', justifyContent: 'center', gap: 8 },
  empty: { alignItems: 'center', gap: 8, padding: 28, borderRadius: 22, borderWidth: 1, borderColor: EDITORIAL_COLORS.line, backgroundColor: EDITORIAL_COLORS.paper },
  emptyTitle: { color: EDITORIAL_COLORS.charcoal, fontSize: 17, fontWeight: '900' },
  modalBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(31,31,31,.45)' },
  modal: { gap: 13, paddingHorizontal: 22, paddingTop: 25, paddingBottom: 32, borderTopLeftRadius: 28, borderTopRightRadius: 28, borderWidth: 1, borderColor: EDITORIAL_COLORS.line, backgroundColor: EDITORIAL_COLORS.paper, boxShadow: '0px -8px 30px rgba(38,37,34,0.12)' },
  modalTitle: { color: EDITORIAL_COLORS.charcoal, fontSize: 21, fontWeight: '900' },
  formInput: { minHeight: 46, flex: 1, borderWidth: 1, borderColor: EDITORIAL_COLORS.line, borderRadius: 10, paddingHorizontal: 12, color: EDITORIAL_COLORS.charcoal, backgroundColor: EDITORIAL_COLORS.oat },
  row: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  priceInput: { minWidth: 0 },
  fieldLabel: { color: EDITORIAL_COLORS.taupe, fontWeight: '700', fontSize: 12 },
  modalActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 8, marginTop: 6 },
  deleteButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
  deleteText: { color: EDITORIAL_COLORS.dangerText, fontWeight: '800' },
  cancelButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
  cancelText: { color: EDITORIAL_COLORS.taupe, fontWeight: '700' },
  confirmButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 15, borderRadius: 10, backgroundColor: EDITORIAL_COLORS.terracotta },
  confirmText: { color: EDITORIAL_COLORS.paper, fontWeight: '800' },
});
