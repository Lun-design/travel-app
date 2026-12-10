import React, { useEffect, useRef, useState } from 'react';
import { Modal, Image, Pressable, ScrollView, StyleSheet, Text, View, useColorScheme } from 'react-native';
import { deleteVouchers, getVoucherPreviewUrl, listVouchers, updateVouchers } from '@/lib/vouchers-api';
import type { Voucher } from '@/lib/vouchers';
import type { ItineraryItem } from '@/lib/itinerary';
import { VoucherPreviewModal } from './VoucherPreviewModal';
import { VoucherUploadModal } from './VoucherUploadModal';
import { VoucherMetadataModal } from './VoucherMetadataModal';
import { PuppyMascot } from './PuppyMascot';
import { EDITORIAL_COLORS, getThemeForMode, type ThemeMode } from '@/lib/theme';
import { updateItineraryItemReservationTags } from '@/lib/itinerary-api';
import { normalizeReservationTags } from '@/lib/reservation-tags';
import { getVoucherCategoryLabel, voucherCategoryOptions, type VoucherCategory } from '@/lib/voucher-categories';
import { groupVouchersByDate } from '@/lib/voucher-date-grouping';
import { groupVouchersForDisplay } from '@/lib/voucher-groups';
import { copyVoucherReference } from '@/lib/voucher-files';
import { VoucherOfflineAction } from './VoucherOfflineAction';
import { selectionKeyboardProps } from '@/lib/selection-keyboard';
import { decodeDisplayText } from '@/lib/display-text';
import { TripTravelBookingsPanel } from './TripTravelBookingsPanel';
const EMPTY_VOUCHERS: Voucher[] = [];

export function VouchersPanel({ tripId, userId, items, timezone, themeMode = 'system', onChanged, initialVouchers = EMPTY_VOUCHERS }: { tripId: string; userId: string; items: ItineraryItem[]; timezone?: string; themeMode?: ThemeMode; onChanged?: () => void | Promise<void>; initialVouchers?: Voucher[] }) {
  const theme = getThemeForMode(themeMode, useColorScheme());
  const scope = `${userId}:${tripId}`;
  const [allVouchers, setAllVouchers] = useState<Voucher[]>(initialVouchers);
  const [sourceScope, setSourceScope] = useState(scope);
  // Each visit has its own identity: A -> B -> A must not revive A's old callbacks.
  const activeScope = useRef({ key: scope });
  if (activeScope.current.key !== scope) activeScope.current = { key: scope };
  const visit = activeScope.current;
  const generation = useRef(0);
  const mounted = useRef(true);
  const isCurrentScope = () => mounted.current && activeScope.current === visit;
  const [categoryFilter, setCategoryFilter] = useState<VoucherCategory | 'all'>('all');
  const [showExpired, setShowExpired] = useState(false);
  const [previewUrls, setPreviewUrls] = useState<Record<string, string>>({});
  const [uploading, setUploading] = useState(false);
  const [preview, setPreview] = useState<Voucher | null>(null);
  const [previewGroup, setPreviewGroup] = useState<Voucher[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Voucher | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [bindingVoucher, setBindingVoucher] = useState<Voucher | null>(null);
  const [bindingDay, setBindingDay] = useState(1);
  const [bindingItemId, setBindingItemId] = useState<string | null>(null);
  const [bindingBusy, setBindingBusy] = useState(false);
  const [editingVoucher, setEditingVoucher] = useState<Voucher | null>(null);
  const [editingGroup, setEditingGroup] = useState<Voucher[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [offline, setOffline] = useState(() => typeof navigator !== 'undefined' && navigator.onLine === false);
  const [offlineRevision, setOfflineRevision] = useState(0);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; generation.current += 1; };
  }, []);
  useEffect(() => {
    generation.current += 1;
    setSourceScope(scope);
    setAllVouchers(initialVouchers);
    setLoading(false); setLoadError(null);
  }, [initialVouchers, scope]);
  useEffect(() => {
    setCategoryFilter('all');
    setShowExpired(false);
    setPreviewUrls({});
    setPreview(null);
    setPreviewGroup([]);
    setEditingVoucher(null);
    setEditingGroup([]);
    setBindingVoucher(null);
    setPendingDelete(null);
    setUploading(false);
    setDeleting(false);
    setBindingBusy(false);
    setToast(null);
  }, [scope]);

  async function load() {
    if (!isCurrentScope()) return;
    const request = ++generation.current;
    const isCurrent = () => isCurrentScope() && request === generation.current;
    const disconnected = typeof navigator !== 'undefined' && navigator.onLine === false;
    setOffline(disconnected); setLoadError(null);
    if (disconnected) { setLoading(false); return; }
    setLoading(true);
    try {
      const nextVouchers = await listVouchers(tripId);
      if (!isCurrent()) return;
      setAllVouchers(nextVouchers);
    } catch (error: any) {
      if (!isCurrent()) return;
      setLoadError(error?.message ? `載入票券失敗：${error.message}` : '載入票券失敗，請稍後再試。');
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }
  useEffect(() => { void load(); }, [scope]);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const disconnected = () => { if (isCurrentScope()) { generation.current++; setOffline(true); setLoading(false); setLoadError(null); } };
    const connected = () => { void load(); };
    window.addEventListener('offline', disconnected); window.addEventListener('online', connected);
    return () => { window.removeEventListener('offline', disconnected); window.removeEventListener('online', connected); };
  }, [scope]);
  useEffect(() => {
    let cancelled = false;
    async function loadPreviews() {
      const signedEntries = await Promise.all(allVouchers
        .filter((voucher) => voucher.trip_id === tripId)
        .filter((voucher) => voucher.file_type === 'image' && Boolean(voucher.file_path))
        .map(async (voucher) => {
          try { return [voucher.id, await getVoucherPreviewUrl(voucher)] as const; }
          catch { return null; }
        }));
      if (!cancelled && isCurrentScope()) setPreviewUrls(Object.fromEntries(signedEntries.filter((entry): entry is readonly [string, string] => Boolean(entry))));
    }
    if (sourceScope === scope) void loadPreviews();
    return () => { cancelled = true; };
  }, [allVouchers, sourceScope, scope]);
  useEffect(() => {
    if (!toast) return;
    const timeout = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(timeout);
  }, [toast]);

  const itemName = (itemId: string | null) => itemId ? items.find((item) => item.id === itemId)?.location_name ?? '已綁定行程項目' : '未綁定行程項目';
  const days = Array.from(new Set(items.map((item) => Number(item.day_number)).filter((day) => Number.isFinite(day) && day > 0))).sort((a, b) => a - b);
  const bindingItems = items.filter((item) => item.day_number === bindingDay);

  function openBinding(voucher: Voucher) {
    setBindingVoucher(voucher);
    const initialItem = items.find((item) => item.id === voucher.item_id) ?? null;
    setBindingDay(initialItem?.day_number ?? days[0] ?? 1);
    setBindingItemId(voucher.item_id);
  }

  function relatedVouchers(voucher: Voucher): Voucher[] {
    return voucher.group_id ? allVouchers.filter((entry) => entry.group_id === voucher.group_id) : [voucher];
  }

  async function bindVoucher() {
    if (!bindingVoucher || bindingBusy) return;
    setBindingBusy(true);
    try {
      const updated = await updateVouchers(relatedVouchers(bindingVoucher).map((entry) => entry.id), { item_id: bindingItemId });
      if (bindingItemId) {
        const target = items.find((item) => item.id === bindingItemId);
        const tags = normalizeReservationTags(target?.reservation_tags);
        if (!tags.includes('ticketed')) await updateItineraryItemReservationTags(bindingItemId, [...tags, 'ticketed']);
      }
      if (!isCurrentScope()) return;
      generation.current += 1;
      setLoading(false);
      const updates = new Map(updated.map((entry) => [entry.id, entry]));
      setAllVouchers((current) => current.map((entry) => updates.has(entry.id) ? { ...entry, ...updates.get(entry.id)! } : entry));
      setBindingVoucher(null);
      await onChanged?.();
    } catch (error: any) {
      if (!isCurrentScope()) return;
      setToast(error?.message ? `綁定景點失敗：${error.message}` : '綁定景點失敗，請稍後再試。');
    } finally {
      if (isCurrentScope()) setBindingBusy(false);
    }
  }
  async function remove(voucher: Voucher) {
    if (deleting) return;
    setDeleting(true);
    try {
      const group = relatedVouchers(voucher);
      await deleteVouchers(group.map(({ id, file_path }) => ({ id, file_path })));
      if (!isCurrentScope()) return;
      generation.current += 1;
      setLoading(false);
      const removedIds = new Set(group.map((entry) => entry.id));
      setAllVouchers((current) => current.filter((entry) => !removedIds.has(entry.id)));
      setPreviewUrls((current) => {
        const next = { ...current };
        for (const entry of group) delete next[entry.id];
        return next;
      });
      if (previewGroup.some((entry) => removedIds.has(entry.id))) { setPreview(null); setPreviewGroup([]); }
      setToast(group.length > 1 ? `已刪除整組 ${group.length} 張票券。` : '票券已刪除。');
      setPendingDelete(null);
      await onChanged?.();
    } catch (error: any) {
      if (!isCurrentScope()) return;
      setToast(error?.message ? `刪除票券失敗：${error.message}` : '刪除票券失敗，請稍後再試。');
    } finally {
      if (isCurrentScope()) setDeleting(false);
    }
  }

  async function copyReservationNumber(value: string) {
    if (!isCurrentScope()) return;
    try {
      await copyVoucherReference(value);
      if (isCurrentScope()) setToast('預約編號已複製！');
    } catch {
      if (isCurrentScope()) setToast('複製失敗，請長按或手動複製預約編號。');
    }
  }

  const dateGroups = groupVouchersByDate(sourceScope === scope ? allVouchers.filter((voucher) => voucher.trip_id === tripId) : []);
  const source = [...dateGroups.future, ...dateGroups.undated, ...(showExpired ? dateGroups.expired : [])];
  const vouchers = categoryFilter === 'all' ? source : source.filter((entry) => getVoucherCategoryLabel(entry.category, entry.title).value === categoryFilter);
  const voucherGroups = groupVouchersForDisplay(vouchers);
  const hasAnyVouchers = dateGroups.future.length + dateGroups.undated.length + dateGroups.expired.length > 0;
  const onlyExpired = categoryFilter === 'all' && !showExpired && dateGroups.expired.length > 0 && !dateGroups.future.length && !dateGroups.undated.length;
  const selectCategory = (value: VoucherCategory | 'all') => {
    setCategoryFilter(value);
  };
  const filterButtons = <View style={styles.filterList}>
    <View accessibilityRole="radiogroup" accessibilityLabel="票券分類" style={styles.filterList}>{[{ value: 'all' as const, label: '全部', icon: '' }, ...voucherCategoryOptions].map((option) => <Pressable key={option.value} accessibilityRole="radio" accessibilityLabel={`篩選${option.label}`} accessibilityState={{ checked: categoryFilter === option.value }} {...selectionKeyboardProps(() => selectCategory(option.value))} style={[styles.filterButton, categoryFilter === option.value && styles.filterSelected]} onPress={() => selectCategory(option.value)}><Text style={categoryFilter === option.value ? styles.filterSelectedText : styles.filterText}>{option.icon ? `${option.icon} ` : ''}{option.label}</Text></Pressable>)}</View>
    <Pressable accessibilityRole="button" accessibilityLabel="展開已過期票券" accessibilityState={{ expanded: showExpired, selected: showExpired }} style={[styles.filterButton, showExpired && styles.filterSelected]} onPress={() => setShowExpired((current) => !current)}><Text style={showExpired ? styles.filterSelectedText : styles.filterText}>已過期 ({dateGroups.expired.length})</Text></Pressable>
  </View>;
  return <ScrollView contentContainerStyle={[styles.container, { backgroundColor: theme.colors.background }]} style={{ backgroundColor: theme.colors.background }}>
    <TripTravelBookingsPanel tripId={tripId} userId={userId} />
    {filterButtons}
    {toast ? <Pressable accessibilityRole="button" accessibilityLabel={`${toast}，點擊關閉提示`} style={styles.toast} onPress={() => setToast(null)}><Text accessibilityRole="alert" style={styles.toastText}>{toast}</Text></Pressable> : null}
    <View style={styles.header}><View style={styles.headerCopy}><Text style={styles.title}>🎫 預約與票券</Text><Text style={styles.subtitle}>集中管理門票、機票 QR Code 與飯店預約單。</Text></View><Pressable accessibilityRole="button" accessibilityLabel="新增票券" style={styles.upload} onPress={() => setUploading(true)}><Text style={styles.white}>＋ 新增</Text></Pressable></View>
    {offline ? <Text accessibilityLiveRegion="polite" style={styles.subtitle}>目前離線，僅顯示此裝置已載入的資料；連線後可重新確認完整票券。已離線備用的檔案仍可開啟。</Text> : null}
    {loadError ? <View style={styles.feedback}><Text accessibilityRole="alert" style={styles.subtitle}>{loadError}；已載入的票券仍保留。</Text><Pressable accessibilityRole="button" accessibilityLabel="重新載入票券" disabled={loading} style={styles.copyButton} onPress={() => load()}><Text style={styles.copyText}>重試</Text></Pressable></View> : null}
    {loading ? <Text accessibilityLiveRegion="polite" style={styles.subtitle}>正在載入票券…</Text> : null}
    {voucherGroups.map(({ key, vouchers: group, primary: voucher }) => <View key={key} style={styles.card}>
      <Pressable accessibilityRole="button" accessibilityLabel={`預覽票券：${voucher.title}${group.length > 1 ? `，共 ${group.length} 張` : ''}`} style={styles.info} onPress={() => { setPreview(voucher); setPreviewGroup(group); }}>
        {voucher.file_type === 'image' && previewUrls[voucher.id] ? <Image source={{ uri: previewUrls[voucher.id] }} accessibilityLabel={`${voucher.title} 預覽縮圖`} resizeMode="cover" style={styles.thumbnail} /> : <View style={styles.iconBox}><Text style={styles.icon}>{voucher.file_type === 'pdf' ? '📄' : '🖼️'}</Text></View>}
        <View style={styles.content}>
          <Text numberOfLines={2} style={styles.name}>{decodeDisplayText(voucher.title)}</Text>
          {group.length > 1 ? <Text style={styles.meta}>同一組憑證 · {group.length} 張，點開可切換</Text> : null}
          <Text numberOfLines={1} style={styles.meta}>{voucher.file_type.toUpperCase()} · {itemName(voucher.item_id)}</Text>
          {voucher.usage_at ? <Text numberOfLines={1} style={styles.dateValue}>使用日期　{voucher.usage_at.replace('T', ' ').slice(0, 16)}</Text> : null}
          {voucher.notes ? <Text numberOfLines={3} style={styles.notesValue}>{decodeDisplayText(voucher.notes)}</Text> : null}
        </View>
      </Pressable>
      {voucher.reservation_number?.trim() ? <View style={styles.referenceRow}>
        <Text selectable style={[styles.referenceValue, styles.reference]}>預約編號　{decodeDisplayText(voucher.reservation_number)}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={`複製預約編號：${voucher.title}`} style={styles.copyButton} onPress={() => copyReservationNumber(voucher.reservation_number!)}><Text style={styles.copyText}>複製</Text></Pressable>
      </View> : null}
      {group.length === 1 ? <VoucherOfflineAction voucher={voucher} userId={userId} revision={offlineRevision} /> : null}
      <View style={styles.cardActions}>
        <Pressable accessibilityRole="button" accessibilityLabel={`編輯票券：${voucher.title}`} style={styles.bindButton} onPress={() => { setEditingVoucher(voucher); setEditingGroup(group); }}><Text style={styles.bindText}>編輯資料</Text></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={`綁定票券景點：${voucher.title}`} style={styles.bindButton} onPress={() => openBinding(voucher)}><Text style={styles.bindText}>{voucher.item_id ? '重新綁定景點' : '綁定至景點'}</Text></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={`刪除票券：${voucher.title}`} style={styles.deleteButton} onPress={(event) => { event.stopPropagation(); setToast(null); setPendingDelete(voucher); }}><Text style={styles.delete}>刪除</Text></Pressable>
      </View>
    </View>)}
    {!vouchers.length && hasAnyVouchers ? <View style={styles.empty}>
      <Text style={styles.subtitle}>{onlyExpired ? '目前只有已過期票券，已依預設隱藏。' : '沒有符合目前篩選的票券。'}</Text>
      {onlyExpired ? <Pressable accessibilityRole="button" accessibilityLabel="查看已過期票券" style={styles.copyButton} onPress={() => setShowExpired(true)}><Text style={styles.copyText}>查看已過期票券</Text></Pressable> : <Pressable accessibilityRole="button" accessibilityLabel="清除票券篩選" style={styles.copyButton} onPress={() => { setCategoryFilter('all'); setShowExpired(false); }}><Text style={styles.copyText}>清除篩選</Text></Pressable>}
    </View> : !vouchers.length && !loading && !loadError && !offline ? <View style={styles.empty}>
      <PuppyMascot puppy="-6" size={165} accessibilityLabel="目前沒有預約票券" /><Text style={styles.subtitle}>目前還沒有預約或票券</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="新增第一張票券" style={styles.upload} onPress={() => setUploading(true)}><Text style={styles.white}>新增第一張票券</Text></Pressable>
    </View> : null}
    <Modal transparent visible={pendingDelete !== null} animationType="fade" onRequestClose={() => { if (!deleting) setPendingDelete(null); }}>
      <View style={styles.confirmOverlay}><View style={styles.confirmCard}>
        <Text style={styles.title}>刪除票券</Text>
        <Text>確定要刪除「{pendingDelete?.title}」{pendingDelete && relatedVouchers(pendingDelete).length > 1 ? `及同組 ${relatedVouchers(pendingDelete).length - 1} 張照片` : ''}嗎？</Text>
        {toast ? <Text accessibilityRole="alert" style={styles.toastText}>{toast}</Text> : null}
        <Pressable accessibilityRole="button" accessibilityLabel={`確認刪除票券：${pendingDelete?.title ?? ''}`} accessibilityState={{ disabled: deleting, busy: deleting }} disabled={deleting} style={styles.deleteButton} onPress={() => { if (pendingDelete) void remove(pendingDelete); }}><Text style={styles.delete}>{deleting ? '刪除中…' : '確認刪除'}</Text></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="取消刪除票券" accessibilityState={{ disabled: deleting }} disabled={deleting} style={styles.deleteButton} onPress={() => setPendingDelete(null)}><Text>取消</Text></Pressable>
      </View></View>
    </Modal>
    <Modal transparent visible={bindingVoucher !== null} animationType="fade" onRequestClose={() => { if (!bindingBusy) setBindingVoucher(null); }}>
      <View style={styles.confirmOverlay}><View style={styles.confirmCard}>
        <Text style={styles.title}>綁定至行程景點</Text>
        <Text style={styles.meta}>{bindingVoucher?.title}</Text>
        <Text style={styles.label}>選擇 Day</Text>
        <ScrollView accessibilityRole="radiogroup" accessibilityLabel="綁定天數" horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dayChips}>{(days.length ? days : [1]).map((day) => <Pressable key={day} accessibilityRole="radio" accessibilityLabel={`綁定天數：Day ${day}`} accessibilityState={{ checked: day === bindingDay, disabled: bindingBusy }} disabled={bindingBusy} {...selectionKeyboardProps(() => { setBindingDay(day); setBindingItemId(null); }, bindingBusy)} style={[styles.chip, day === bindingDay && styles.chipSelected]} onPress={() => { setBindingDay(day); setBindingItemId(null); }}><Text style={day === bindingDay ? styles.white : undefined}>Day {day}</Text></Pressable>)}</ScrollView>
        <Text style={styles.label}>選擇景點</Text>
        <ScrollView accessibilityRole="radiogroup" accessibilityLabel="綁定景點" style={styles.bindingList}>{bindingItems.map((item) => <Pressable key={item.id} accessibilityRole="radio" accessibilityLabel={`綁定景點：${item.location_name}`} accessibilityState={{ checked: item.id === bindingItemId, disabled: bindingBusy }} disabled={bindingBusy} {...selectionKeyboardProps(() => setBindingItemId(item.id), bindingBusy)} style={[styles.bindingOption, item.id === bindingItemId && styles.chipSelected]} onPress={() => setBindingItemId(item.id)}><Text style={item.id === bindingItemId ? styles.white : undefined}>{item.time ? `${item.time} · ` : ''}{item.location_name}</Text></Pressable>)}</ScrollView>
        <View style={styles.modalActions}><Pressable accessibilityRole="button" accessibilityLabel="取消綁定票券" accessibilityState={{ disabled: bindingBusy }} disabled={bindingBusy} style={styles.deleteButton} onPress={() => setBindingVoucher(null)}><Text>取消</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel={`確認綁定票券：${bindingVoucher?.title ?? ''}`} accessibilityState={{ disabled: bindingBusy, busy: bindingBusy }} disabled={bindingBusy} style={styles.bindButton} onPress={() => void bindVoucher()}><Text style={styles.bindText}>{bindingBusy ? '儲存中…' : '確認綁定'}</Text></Pressable></View>
      </View></View>
    </Modal>
    <VoucherUploadModal visible={uploading} tripId={tripId} userId={userId} items={items} timezone={timezone} onClose={() => { if (isCurrentScope()) setUploading(false); }} onUploaded={async () => { if (!isCurrentScope()) return; await load(); if (isCurrentScope()) await onChanged?.(); }} />
    <VoucherMetadataModal userId={userId} timezone={timezone} visible={editingVoucher !== null} voucher={editingVoucher} groupVouchers={editingGroup} onClose={() => { if (isCurrentScope()) { setEditingVoucher(null); setEditingGroup([]); } }} onSaved={async (updated) => { if (!isCurrentScope()) return; generation.current += 1; setLoading(false); const updates = new Map(updated.map((entry) => [entry.id, entry])); setAllVouchers((current) => current.map((entry) => updates.has(entry.id) ? { ...entry, ...updates.get(entry.id)! } : entry)); await onChanged?.(); }} />
    <VoucherPreviewModal voucher={preview} vouchers={previewGroup} userId={userId} onClose={() => { if (isCurrentScope()) { setPreview(null); setPreviewGroup([]); setOfflineRevision((value) => value + 1); } }} />
  </ScrollView>;
}

const styles = StyleSheet.create({
  feedback: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  confirmOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  confirmCard: { width: '100%', maxWidth: 420, padding: 24, gap: 16, backgroundColor: EDITORIAL_COLORS.paper, borderRadius: 14 },
  container: { width: '100%', maxWidth: '100%', boxSizing: 'border-box', padding: 4, paddingBottom: 100, gap: 10 },
  header: { width: '100%', maxWidth: '100%', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 8 },
  headerCopy: { flex: 1, minWidth: 0 },
  title: { fontSize: 21, fontWeight: '800' },
  subtitle: { color: EDITORIAL_COLORS.taupe, marginTop: 3 },
  upload: { flexShrink: 0, minHeight: 44, minWidth: 44, justifyContent: 'center', backgroundColor: EDITORIAL_COLORS.terracotta, borderRadius: 10, paddingHorizontal: 13, paddingVertical: 10 },
  white: { color: EDITORIAL_COLORS.paper, fontWeight: '800' },
  card: { width: '100%', maxWidth: '100%', overflow: 'hidden', boxSizing: 'border-box', alignItems: 'stretch', gap: 10, backgroundColor: EDITORIAL_COLORS.paper, borderRadius: 18, padding: 16, borderWidth: 1, borderColor: EDITORIAL_COLORS.line },
  info: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 },
  thumbnail: { width: 58, height: 58, flexShrink: 0, borderRadius: 9, backgroundColor: EDITORIAL_COLORS.sand },
  iconBox: { width: 58, height: 58, flexShrink: 0, alignItems: 'center', justifyContent: 'center', borderRadius: 9, backgroundColor: EDITORIAL_COLORS.sand },
  icon: { fontSize: 26 },
  content: { flex: 1, minWidth: 0 },
  name: { fontSize: 19, fontWeight: '900' },
  meta: { color: EDITORIAL_COLORS.taupe, fontSize: 12, marginTop: 3 },
  dateValue: { color: EDITORIAL_COLORS.charcoal, fontSize: 15, fontWeight: '800', marginTop: 7 },
  notesValue: { color: EDITORIAL_COLORS.charcoal, fontSize: 13, lineHeight: 19, marginTop: 5 },
  filterList: { width: '100%', flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 4 },
  filterButton: { minHeight: 44, minWidth: 44, justifyContent: 'center', paddingHorizontal: 11, borderRadius: 999, backgroundColor: EDITORIAL_COLORS.sand },
  filterSelected: { backgroundColor: EDITORIAL_COLORS.terracotta },
  filterText: { color: EDITORIAL_COLORS.charcoal, fontSize: 12, fontWeight: '700' },
  filterSelectedText: { color: EDITORIAL_COLORS.paper, fontSize: 12, fontWeight: '800' },
  referenceRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  referenceValue: { color: EDITORIAL_COLORS.charcoal, fontSize: 14, fontWeight: '800' },
  reference: { flex: 1, minWidth: 0 },
  copyButton: { minHeight: 44, minWidth: 44, justifyContent: 'center', paddingHorizontal: 10, borderRadius: 8, backgroundColor: EDITORIAL_COLORS.sand },
  copyText: { color: EDITORIAL_COLORS.terracotta, fontSize: 12, fontWeight: '800' },
  label: { color: EDITORIAL_COLORS.charcoal, fontWeight: '700', marginTop: 4 },
  cardActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: 8 },
  bindButton: { minHeight: 44, minWidth: 44, justifyContent: 'center', paddingHorizontal: 10, borderRadius: 9, backgroundColor: EDITORIAL_COLORS.sand },
  bindText: { color: EDITORIAL_COLORS.terracotta, fontWeight: '800', fontSize: 12 },
  dayChips: { gap: 8, paddingVertical: 4 },
  chip: { minHeight: 44, minWidth: 44, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 9, backgroundColor: EDITORIAL_COLORS.sand },
  chipSelected: { backgroundColor: EDITORIAL_COLORS.terracotta },
  bindingList: { maxHeight: 220 },
  bindingOption: { minHeight: 44, minWidth: 44, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 9, backgroundColor: EDITORIAL_COLORS.sand, marginBottom: 6 },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 10, marginTop: 8 },
  deleteButton: { flexShrink: 0, marginLeft: 8, minHeight: 44, minWidth: 52, zIndex: 2, elevation: 2 },
  delete: { color: EDITORIAL_COLORS.dangerText, fontSize: 13, fontWeight: '700', minHeight: 44, paddingVertical: 12 },
  toast: { width: '100%', minHeight: 44, justifyContent: 'center', borderWidth: 1, borderColor: EDITORIAL_COLORS.line, borderRadius: 9, paddingHorizontal: 12, paddingVertical: 9, backgroundColor: EDITORIAL_COLORS.sand },
  toastText: { color: EDITORIAL_COLORS.charcoal, fontSize: 13, fontWeight: '700' },
  empty: { alignItems: 'center', padding: 45, gap: 8 },
  emptyIcon: { fontSize: 36 },
});
