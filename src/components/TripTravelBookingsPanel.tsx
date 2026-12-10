import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { EDITORIAL_COLORS } from '@/lib/theme';
import { supabase } from '@/lib/supabase';
import { subscribeToTripRealtime, type RealtimeClientLike } from '@/lib/realtime-collaboration';
import { createTravelBooking, deleteTravelBooking, listTravelBookings, updateTravelBooking, type FlightBookingDetails, type HotelBookingDetails, type TravelBooking } from '@/lib/travel-bookings-api';

type Props = { tripId: string; userId: string };
type Form = { kind: TravelBooking['kind']; title: string; reservationNumber: string; notes: string; details: Record<string, string> };
const emptyForm = (kind: TravelBooking['kind']): Form => ({ kind, title: '', reservationNumber: '', notes: '', details: {} });
const dateText = (value?: string) => value ? value.replace('T', ' ').slice(0, 16) : '';

export function TripTravelBookingsPanel({ tripId, userId }: Props) {
  const [bookings, setBookings] = useState<TravelBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [schemaMissing, setSchemaMissing] = useState(false);
  const [formVisible, setFormVisible] = useState(false);
  const [editing, setEditing] = useState<TravelBooking | null>(null);
  const [form, setForm] = useState<Form>(emptyForm('flight'));
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setLoadError('');
    try { setBookings(await listTravelBookings(tripId)); setSchemaMissing(false); }
    catch (error) {
      const message = error instanceof Error ? error.message : '讀取預約資料失敗';
      const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : '';
      const missing = code === '42P01' || code === 'PGRST205' || /schema cache|does not exist|could not find the table/i.test(message);
      setSchemaMissing(missing);
      setLoadError(missing ? '資料庫尚未建立航班／住宿資料表，請先套用 supabase/migrations/20261207120000_trip_travel_bookings.sql。' : message);
    }
    finally { setLoading(false); }
  }, [tripId]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => subscribeToTripRealtime(supabase as unknown as RealtimeClientLike, tripId, (change) => {
    if (change.table === 'trip_travel_bookings') void load();
  }), [load, tripId]);

  const flights = useMemo(() => bookings.filter((booking) => booking.kind === 'flight'), [bookings]);
  const hotels = useMemo(() => bookings.filter((booking) => booking.kind === 'hotel'), [bookings]);

  function startCreate(kind: TravelBooking['kind']) {
    setEditing(null); setForm(emptyForm(kind)); setFormVisible(true);
  }
  function startEdit(booking: TravelBooking) {
    setEditing(booking);
    setForm({ kind: booking.kind, title: booking.title, reservationNumber: booking.reservation_number ?? '', notes: booking.notes ?? '', details: Object.fromEntries(Object.entries(booking.details ?? {}).map(([key, value]) => [key, value ?? ''])) as Record<string, string> });
    setFormVisible(true);
  }
  function setDetail(key: string, value: string) {
    setForm((current) => ({ ...current, details: { ...current.details, [key]: value } }));
  }
  async function save() {
    if (saving || !form.title.trim()) return;
    setSaving(true);
    try {
      const details = Object.fromEntries(Object.entries(form.details).map(([key, value]) => [key, value.trim()]).filter(([, value]) => Boolean(value))) as FlightBookingDetails | HotelBookingDetails;
      const input = { tripId, userId, kind: form.kind, title: form.title.trim(), reservationNumber: form.reservationNumber, notes: form.notes, details };
      if (editing) await updateTravelBooking(editing.id, input);
      else await createTravelBooking(input);
      setFormVisible(false); setEditing(null); await load();
    } catch (error) {
      Alert.alert('儲存失敗', error instanceof Error ? error.message : '請稍後再試');
    } finally { setSaving(false); }
  }
  function remove(booking: TravelBooking) {
    Alert.alert('刪除這筆資料？', booking.title, [
      { text: '取消', style: 'cancel' },
      { text: '刪除', style: 'destructive', onPress: () => { void deleteTravelBooking(booking.id).then(load).catch((error) => Alert.alert('刪除失敗', error instanceof Error ? error.message : '請稍後再試')); } },
    ]);
  }

  return <View style={styles.container}>
    <Text style={styles.pageTitle}>航班與住宿</Text>
    <Text style={styles.pageSubtitle}>自行填寫預訂資料，方便旅途中快速查看。</Text>
    {loadError ? <View style={styles.errorBox}><Text style={styles.errorText}>載入失敗：{loadError}</Text><Pressable onPress={() => void load()} style={styles.retry}><Text style={styles.actionText}>重新載入</Text></Pressable></View> : null}
    {loading ? <Text style={styles.hint}>正在載入預約資料…</Text> : null}
    <View style={styles.section}>
      <View style={styles.sectionHeader}><View style={styles.sectionTitleLine}><Text style={styles.sectionIcon}>✈</Text><Text style={styles.sectionTitle}>航班資訊</Text><Text style={styles.count}>{flights.length}</Text></View><Pressable accessibilityRole="button" disabled={schemaMissing} onPress={() => startCreate('flight')} style={styles.add}><Text style={styles.addText}>＋ 新增航班</Text></Pressable></View>
      {!flights.length && !loading ? <Text style={styles.empty}>尚未新增航班</Text> : null}
      {flights.map((booking) => <FlightCard key={booking.id} booking={booking} onEdit={() => startEdit(booking)} onDelete={() => remove(booking)} />)}
    </View>
    <View style={styles.section}>
      <View style={styles.sectionHeader}><View style={styles.sectionTitleLine}><Text style={styles.sectionIcon}>▰</Text><Text style={styles.sectionTitle}>住宿資訊</Text><Text style={styles.count}>{hotels.length}</Text></View><Pressable accessibilityRole="button" disabled={schemaMissing} onPress={() => startCreate('hotel')} style={styles.add}><Text style={styles.addText}>＋ 新增住宿</Text></Pressable></View>
      {!hotels.length && !loading ? <Text style={styles.empty}>尚未新增住宿</Text> : null}
      {hotels.map((booking) => <HotelCard key={booking.id} booking={booking} onEdit={() => startEdit(booking)} onDelete={() => remove(booking)} />)}
    </View>
    <Modal visible={formVisible} transparent animationType="fade" onRequestClose={() => !saving && setFormVisible(false)}>
      <View style={styles.backdrop}><View style={styles.modal}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.formContent}>
          <Text style={styles.modalTitle}>{editing ? '編輯' : '新增'}{form.kind === 'flight' ? '航班資訊' : '住宿資訊'}</Text>
          <Text style={styles.fieldLabel}>{form.kind === 'flight' ? '航班名稱／航段標題 *' : '住宿名稱 *'}</Text>
          <TextInput accessibilityLabel={form.kind === 'flight' ? '航班名稱' : '住宿名稱'} style={styles.input} placeholder={form.kind === 'flight' ? '例如：去程、回程' : '例如：Hotel Erenoa'} value={form.title} onChangeText={(title) => setForm((current) => ({ ...current, title }))} />
          {form.kind === 'flight' ? <>
            <Text style={styles.fieldLabel}>航段</Text>
            <View style={styles.legOptions}>{([{ value: 'outbound', label: '去程' }, { value: 'return', label: '回程' }, { value: 'transfer', label: '中途' }] as const).map((option) => <Pressable key={option.value} onPress={() => setDetail('leg', option.value)} style={[styles.legOption, (form.details.leg ?? 'outbound') === option.value && styles.legSelected]}><Text style={(form.details.leg ?? 'outbound') === option.value ? styles.legSelectedText : styles.legText}>{option.label}</Text></Pressable>)}</View>
            <View style={styles.twoColumns}><Field label="航空公司" placeholder="例如：台灣虎航" value={form.details.airline ?? ''} onChangeText={(value) => setDetail('airline', value)} /><Field label="航班號碼" placeholder="例如：IT268" value={form.details.flightNumber ?? ''} onChangeText={(value) => setDetail('flightNumber', value)} /></View>
            <View style={styles.twoColumns}><Field label="出發機場代碼" placeholder="KHH" value={form.details.originCode ?? ''} onChangeText={(value) => setDetail('originCode', value)} /><Field label="抵達機場代碼" placeholder="NGO" value={form.details.destinationCode ?? ''} onChangeText={(value) => setDetail('destinationCode', value)} /></View>
            <View style={styles.twoColumns}><Field label="出發機場名稱" placeholder="高雄國際機場" value={form.details.originName ?? ''} onChangeText={(value) => setDetail('originName', value)} /><Field label="抵達機場名稱" placeholder="中部國際機場" value={form.details.destinationName ?? ''} onChangeText={(value) => setDetail('destinationName', value)} /></View>
            <View style={styles.twoColumns}><Field label="出發時間" placeholder="2026-12-07 14:50" value={form.details.departureAt ?? ''} onChangeText={(value) => setDetail('departureAt', value)} /><Field label="抵達時間" placeholder="2026-12-07 18:50" value={form.details.arrivalAt ?? ''} onChangeText={(value) => setDetail('arrivalAt', value)} /></View>
            <View style={styles.twoColumns}><Field label="托運行李" placeholder="例如：30 kg" value={form.details.checkedBaggage ?? ''} onChangeText={(value) => setDetail('checkedBaggage', value)} /><Field label="手提行李" placeholder="例如：10 kg" value={form.details.carryOnBaggage ?? ''} onChangeText={(value) => setDetail('carryOnBaggage', value)} /></View>
            <Field label="座位" placeholder="例如：12A" value={form.details.seat ?? ''} onChangeText={(value) => setDetail('seat', value)} />
          </> : <>
            <Field label="住宿地址" placeholder="輸入完整地址" value={form.details.address ?? ''} onChangeText={(value) => setDetail('address', value)} />
            <View style={styles.twoColumns}><Field label="入住日期與時間" placeholder="2026-12-07 16:00" value={form.details.checkInAt ?? ''} onChangeText={(value) => setDetail('checkInAt', value)} /><Field label="退房日期與時間" placeholder="2026-12-08 11:00" value={form.details.checkOutAt ?? ''} onChangeText={(value) => setDetail('checkOutAt', value)} /></View>
          </>}
          <Field label="預約編號" placeholder="選填" value={form.reservationNumber} onChangeText={(reservationNumber) => setForm((current) => ({ ...current, reservationNumber }))} />
          <Field label="備註" placeholder="選填" value={form.notes} onChangeText={(notes) => setForm((current) => ({ ...current, notes }))} multiline />
          <View style={styles.formActions}><Pressable accessibilityRole="button" disabled={saving} onPress={() => setFormVisible(false)} style={styles.cancel}><Text style={styles.cancelText}>取消</Text></Pressable><Pressable accessibilityRole="button" disabled={saving || !form.title.trim()} onPress={() => void save()} style={[styles.save, (saving || !form.title.trim()) && styles.disabled]}><Text style={styles.saveText}>{saving ? '儲存中…' : '儲存'}</Text></Pressable></View>
        </ScrollView>
      </View></View>
    </Modal>
  </View>;
}

function Field({ label, placeholder, value, onChangeText, multiline = false }: { label: string; placeholder: string; value: string; onChangeText: (value: string) => void; multiline?: boolean }) {
  return <View style={styles.field}><Text style={styles.fieldLabel}>{label}</Text><TextInput accessibilityLabel={label} value={value} onChangeText={onChangeText} placeholder={placeholder} multiline={multiline} style={[styles.input, multiline && styles.multiline]} /></View>;
}

function FlightCard({ booking, onEdit, onDelete }: { booking: TravelBooking; onEdit: () => void; onDelete: () => void }) {
  const { width } = useWindowDimensions();
  const compact = width < 480;
  const details = booking.details as FlightBookingDetails;
  return <View style={styles.bookingCard}>
    <View style={styles.bookingHeader}><View style={styles.bookingIcon}><Text style={styles.bookingIconText}>✈</Text></View><View style={styles.bookingHeading}><Text style={styles.bookingTitle}>{booking.title}</Text><Text style={styles.bookingDate}>{details.leg === 'return' ? '回程' : details.leg === 'transfer' ? '中途航段' : '去程'}　{dateText(details.departureAt) || '日期待補'}</Text></View><View style={styles.headerActions}><Pressable onPress={onEdit} style={styles.smallAction}><Text style={styles.actionText}>編輯</Text></Pressable><Pressable onPress={onDelete} style={styles.smallAction}><Text style={styles.deleteText}>刪除</Text></Pressable></View></View>
    <View style={[styles.route, compact && styles.routeCompact]}><View style={styles.airport}><Text style={[styles.code, compact && styles.codeCompact]}>{details.originCode || '—'}</Text><Text numberOfLines={2} style={styles.airportName}>{details.originName || '出發機場待補'}</Text><Text style={[styles.time, compact && styles.timeCompact]}>{dateText(details.departureAt).split(' ').pop() || '—'}</Text></View><View style={styles.routeMiddle}><Text numberOfLines={1} style={styles.airline}>{details.airline || '航空公司待補'}</Text><Text style={styles.routeLine}>———— ✈ ————</Text><Text style={styles.flightNo}>{details.flightNumber || '航班號碼待補'}</Text><Text numberOfLines={1} style={styles.duration}>{booking.reservation_number ? `預約編號 ${booking.reservation_number}` : '預約編號待補'}</Text></View><View style={styles.airport}><Text style={[styles.code, compact && styles.codeCompact]}>{details.destinationCode || '—'}</Text><Text numberOfLines={2} style={styles.airportName}>{details.destinationName || '抵達機場待補'}</Text><Text style={[styles.time, compact && styles.timeCompact]}>{dateText(details.arrivalAt).split(' ').pop() || '—'}</Text></View></View>
    <View style={styles.bookingFooter}><Text style={styles.footerItem}>行李　{details.checkedBaggage || '待確認'}</Text><Text style={styles.footerItem}>手提　{details.carryOnBaggage || '待確認'}</Text><Text style={styles.footerItem}>座位　{details.seat || '待確認'}</Text></View>
    {booking.notes ? <Text style={styles.bookingNotes}>{booking.notes}</Text> : null}
  </View>;
}

function HotelCard({ booking, onEdit, onDelete }: { booking: TravelBooking; onEdit: () => void; onDelete: () => void }) {
  const { width } = useWindowDimensions();
  const compact = width < 480;
  const details = booking.details as HotelBookingDetails;
  const nights = details.checkInAt && details.checkOutAt ? Math.max(0, Math.round((new Date(details.checkOutAt).getTime() - new Date(details.checkInAt).getTime()) / 86400000)) : null;
  return <View style={styles.bookingCard}>
    <View style={styles.bookingHeader}><View style={styles.bookingIcon}><Text style={styles.bookingIconText}>▰</Text></View><View style={styles.bookingHeading}><Text style={styles.bookingTitle}>{booking.title}</Text><Text style={styles.bookingDate}>{booking.reservation_number ? `預約編號 ${booking.reservation_number}` : '住宿預約'}</Text></View><View style={styles.headerActions}><Pressable onPress={onEdit} style={styles.smallAction}><Text style={styles.actionText}>編輯</Text></Pressable><Pressable onPress={onDelete} style={styles.smallAction}><Text style={styles.deleteText}>刪除</Text></Pressable></View></View>
    <Text style={styles.address}>{details.address || '住宿地址待補'}</Text>
    <View style={[styles.stayDates, compact && styles.stayDatesCompact]}><View><Text style={styles.dateLabel}>入住</Text><Text style={[styles.stayDate, compact && styles.stayDateCompact]}>{dateText(details.checkInAt) || '待確認'}</Text></View><View style={styles.nights}><Text style={styles.nightIcon}>☾</Text><Text style={styles.nightText}>{nights === null ? '住宿期間' : `${nights} 晚`}</Text></View><View><Text style={styles.dateLabel}>退房</Text><Text style={[styles.stayDate, compact && styles.stayDateCompact]}>{dateText(details.checkOutAt) || '待確認'}</Text></View></View>
    {booking.notes ? <Text style={styles.bookingNotes}>{booking.notes}</Text> : null}
  </View>;
}

const styles = StyleSheet.create({
  container: { gap: 14, marginBottom: 14 },
  pageTitle: { color: EDITORIAL_COLORS.charcoal, fontSize: 22, fontWeight: '900' },
  pageSubtitle: { color: EDITORIAL_COLORS.taupe, fontSize: 13, marginTop: -8 },
  section: { gap: 10 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  sectionTitleLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sectionIcon: { width: 34, height: 34, overflow: 'hidden', borderRadius: 11, textAlign: 'center', textAlignVertical: 'center', backgroundColor: EDITORIAL_COLORS.charcoal, color: EDITORIAL_COLORS.paper, fontSize: 18 },
  sectionTitle: { color: EDITORIAL_COLORS.charcoal, fontSize: 18, fontWeight: '900' },
  count: { minWidth: 24, borderRadius: 12, paddingHorizontal: 7, paddingVertical: 3, overflow: 'hidden', textAlign: 'center', backgroundColor: EDITORIAL_COLORS.sand, color: EDITORIAL_COLORS.taupe, fontSize: 11, fontWeight: '800' },
  add: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 13, borderRadius: 12, backgroundColor: EDITORIAL_COLORS.sand },
  addText: { color: EDITORIAL_COLORS.terracotta, fontSize: 12, fontWeight: '900' },
  empty: { color: EDITORIAL_COLORS.taupe, padding: 15, borderRadius: 12, backgroundColor: EDITORIAL_COLORS.paper },
  hint: { color: EDITORIAL_COLORS.taupe, padding: 10 },
  errorBox: { padding: 12, borderRadius: 12, backgroundColor: EDITORIAL_COLORS.dangerSoft, gap: 6 },
  errorText: { color: EDITORIAL_COLORS.dangerText },
  retry: { minHeight: 40, justifyContent: 'center' },
  bookingCard: { padding: 16, gap: 12, borderRadius: 19, borderWidth: 1, borderColor: EDITORIAL_COLORS.line, backgroundColor: EDITORIAL_COLORS.paper },
  bookingHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  bookingIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: EDITORIAL_COLORS.charcoal },
  bookingIconText: { color: EDITORIAL_COLORS.paper, fontSize: 21 },
  bookingHeading: { flex: 1, minWidth: 0 },
  bookingTitle: { color: EDITORIAL_COLORS.charcoal, fontSize: 18, fontWeight: '900' },
  bookingDate: { color: EDITORIAL_COLORS.taupe, fontSize: 12, marginTop: 2 },
  headerActions: { flexDirection: 'row', gap: 5 },
  smallAction: { minHeight: 40, minWidth: 42, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 7, borderRadius: 9, backgroundColor: EDITORIAL_COLORS.sand },
  actionText: { color: EDITORIAL_COLORS.terracotta, fontSize: 12, fontWeight: '800' },
  deleteText: { color: EDITORIAL_COLORS.dangerText, fontSize: 12, fontWeight: '800' },
  route: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 4 },
  routeCompact: { gap: 2 },
  airport: { flex: 1, minWidth: 0, alignItems: 'center', gap: 4 },
  code: { color: EDITORIAL_COLORS.charcoal, fontSize: 32, fontWeight: '900', letterSpacing: 1 },
  codeCompact: { fontSize: 25 },
  airportName: { color: EDITORIAL_COLORS.taupe, textAlign: 'center', fontSize: 11, minHeight: 28 },
  time: { color: EDITORIAL_COLORS.charcoal, fontSize: 21, fontWeight: '900' },
  timeCompact: { fontSize: 17 },
  routeMiddle: { flex: 1.1, minWidth: 0, alignItems: 'center', gap: 4 },
  airline: { color: EDITORIAL_COLORS.taupe, maxWidth: '100%', fontSize: 12, fontWeight: '700' },
  routeLine: { color: EDITORIAL_COLORS.taupe, fontSize: 12 },
  flightNo: { color: EDITORIAL_COLORS.charcoal, fontSize: 14, fontWeight: '900' },
  duration: { color: EDITORIAL_COLORS.taupe, fontSize: 10, textAlign: 'center' },
  bookingFooter: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, borderTopWidth: 1, borderTopColor: EDITORIAL_COLORS.line, paddingTop: 12 },
  footerItem: { color: EDITORIAL_COLORS.charcoal, fontSize: 12, fontWeight: '800' },
  address: { color: EDITORIAL_COLORS.charcoal, fontSize: 14, fontWeight: '700' },
  stayDates: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingTop: 4 },
  stayDatesCompact: { gap: 4 },
  dateLabel: { color: EDITORIAL_COLORS.taupe, fontSize: 11 },
  stayDate: { color: EDITORIAL_COLORS.charcoal, fontSize: 16, fontWeight: '900', marginTop: 4 },
  stayDateCompact: { fontSize: 13 },
  nights: { alignItems: 'center' },
  nightIcon: { color: EDITORIAL_COLORS.taupe, fontSize: 22 },
  nightText: { color: EDITORIAL_COLORS.taupe, fontSize: 11 },
  bookingNotes: { color: EDITORIAL_COLORS.charcoal, fontSize: 13, lineHeight: 19 },
  backdrop: { flex: 1, justifyContent: 'center', padding: 16, backgroundColor: 'rgba(20,18,22,.45)' },
  modal: { width: '100%', maxWidth: 680, maxHeight: '92%', alignSelf: 'center', overflow: 'hidden', borderRadius: 20, backgroundColor: EDITORIAL_COLORS.paper },
  formContent: { padding: 20, gap: 12 },
  modalTitle: { color: EDITORIAL_COLORS.charcoal, fontSize: 22, fontWeight: '900', marginBottom: 2 },
  field: { flex: 1, minWidth: 0, gap: 5 },
  fieldLabel: { color: EDITORIAL_COLORS.charcoal, fontSize: 12, fontWeight: '800' },
  input: { minWidth: 0, minHeight: 46, paddingHorizontal: 12, paddingVertical: 10, borderWidth: 1, borderColor: EDITORIAL_COLORS.line, borderRadius: 10, color: EDITORIAL_COLORS.charcoal, backgroundColor: '#FFFDFF' },
  multiline: { minHeight: 74, textAlignVertical: 'top' },
  legOptions: { flexDirection: 'row', gap: 8 },
  legOption: { minHeight: 40, minWidth: 62, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, borderRadius: 11, backgroundColor: EDITORIAL_COLORS.sand },
  legSelected: { backgroundColor: EDITORIAL_COLORS.terracotta },
  legText: { color: EDITORIAL_COLORS.charcoal, fontWeight: '800' },
  legSelectedText: { color: EDITORIAL_COLORS.paper, fontWeight: '900' },
  twoColumns: { flexDirection: 'row', gap: 10 },
  formActions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 10, paddingTop: 5 },
  cancel: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 16 },
  cancelText: { color: EDITORIAL_COLORS.taupe, fontWeight: '800' },
  save: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 20, borderRadius: 10, backgroundColor: EDITORIAL_COLORS.terracotta },
  disabled: { opacity: 0.5 },
  saveText: { color: EDITORIAL_COLORS.paper, fontWeight: '900' },
});
