import React, { useEffect, useState } from 'react';
import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import type { Voucher } from '@/lib/vouchers';
import { getVoucherCategoryLabel } from '@/lib/voucher-categories';
import { EDITORIAL_COLORS } from '@/lib/theme';
import { listTravelBookings, type TravelBooking, type FlightBookingDetails, type HotelBookingDetails } from '@/lib/travel-bookings-api';

type Props = { tripId: string; vouchers: Voucher[]; onOpenAll: () => void };
const formatDay = (value?: string) => value ? value.slice(5, 10).replace('-', '/') : '';
const formatTime = (value?: string) => value ? value.replace('T', ' ').slice(11, 16) : '';

export function TripTravelInfoCards({ tripId, vouchers, onOpenAll }: Props) {
  const { width } = useWindowDimensions();
  const stacked = width < 720;
  const [expanded, setExpanded] = useState(true);
  const [bookings, setBookings] = useState<TravelBooking[]>([]);
  useEffect(() => {
    let cancelled = false;
    void listTravelBookings(tripId).then((next) => { if (!cancelled) setBookings(next); }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [tripId]);

  const flights = bookings.filter((booking) => booking.kind === 'flight');
  const hotels = bookings.filter((booking) => booking.kind === 'hotel');
  const referenceCount = vouchers.filter((voucher) => {
    const category = getVoucherCategoryLabel(voucher.category, voucher.title).value;
    return category !== 'flight' && category !== 'hotel';
  }).length;
  const flightVoucherCount = vouchers.filter((voucher) => getVoucherCategoryLabel(voucher.category, voucher.title).value === 'flight').length;
  const hotelVoucherCount = vouchers.filter((voucher) => getVoucherCategoryLabel(voucher.category, voucher.title).value === 'hotel').length;
  const flightCount = flights.length + flightVoucherCount;
  const hotelCount = hotels.length + hotelVoucherCount;
  const flight = flights[0];
  const hotel = hotels[0];
  const flightDetails = flight?.details as FlightBookingDetails | undefined;
  const hotelDetails = hotel?.details as HotelBookingDetails | undefined;

  return <View style={styles.container}>
    <View style={styles.heading}>
      <View style={styles.headingCopy}><Text style={styles.eyebrow}>BEFORE YOU GO</Text><Text style={styles.title}>旅程資訊</Text><Text style={styles.headingHint}>航班、住宿和票券，分開收好一眼就找得到。</Text></View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={expanded ? '收合旅程資訊' : '展開旅程資訊'}
        accessibilityHint="收合或展開航班、住宿與預約票券摘要"
        accessibilityState={{ expanded }}
        onPress={() => setExpanded((value) => !value)}
        style={styles.puppyStamp}
      >
        <Text style={styles.paw}>🐾</Text>
        <Text accessible={false} style={styles.pawState}>{expanded ? '⌃' : '⌄'}</Text>
      </Pressable>
    </View>
    {expanded ? <>
    <View style={[styles.rows, !stacked && styles.rowsWide]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`航班資訊，${flightCount} 筆，開啟管理`} onPress={onOpenAll} style={[styles.infoCard, !stacked && styles.infoCardWide, styles.flightCard]}>
        <View style={styles.cardHeader}>
          <View style={styles.iconBox}><SymbolView name={{ ios: 'airplane', android: 'flight', web: 'flight' }} size={20} tintColor={EDITORIAL_COLORS.paper} fallback={<Text style={styles.icon}>✈</Text>} /></View>
          <View style={styles.rowCopy}><Text style={styles.rowTitle}>航班資訊</Text><Text style={styles.meta}>{flights.length ? `${flights.length} 筆航班${flightVoucherCount ? ` · ${flightVoucherCount} 張憑證` : ''}` : flightVoucherCount ? `${flightVoucherCount} 張相關憑證` : '出發日與登機資訊'}</Text></View>
          <Text style={styles.chevron}>›</Text>
        </View>
        {flight ? <>
          <View style={styles.routeRow}>
            <View style={styles.airport}><Text numberOfLines={1} style={styles.airportCode}>{flightDetails?.originCode || '出發'}</Text><Text numberOfLines={1} style={styles.airportName}>{flightDetails?.originName || '出發地'}</Text><Text style={styles.flightTime}>{formatTime(flightDetails?.departureAt) || '待確認'}</Text></View>
            <View style={styles.flightPath}><Text numberOfLines={1} style={styles.airline}>{flightDetails?.airline || flight.title}</Text><View style={styles.routeLine}><View style={styles.routeDot} /><View style={styles.routeRule} /><Text style={styles.plane}>✈</Text><View style={styles.routeRule} /><View style={styles.routeDot} /></View><Text numberOfLines={1} style={styles.flightNumber}>{flightDetails?.flightNumber || '航班資訊'}</Text></View>
            <View style={[styles.airport, styles.airportEnd]}><Text numberOfLines={1} style={styles.airportCode}>{flightDetails?.destinationCode || '抵達'}</Text><Text numberOfLines={1} style={styles.airportName}>{flightDetails?.destinationName || '目的地'}</Text><Text style={styles.flightTime}>{formatTime(flightDetails?.arrivalAt) || '待確認'}</Text></View>
          </View>
          <View style={styles.detailRail}><Text style={styles.detailPill}>行李 {flightDetails?.checkedBaggage || '待確認'}</Text><Text style={styles.detailPill}>手提 {flightDetails?.carryOnBaggage || '待確認'}</Text><Text style={styles.detailPill}>座位 {flightDetails?.seat || '待確認'}</Text></View>
          {flights.slice(1, 3).map((booking) => {
            const details = booking.details as FlightBookingDetails;
            return <View key={booking.id} style={styles.extraBookingRow}><Text style={styles.extraBookingTitle}>{booking.title}</Text><Text numberOfLines={1} style={styles.extraBookingMeta}>{details.originCode || '出發'} → {details.destinationCode || '抵達'}　{formatDay(details.departureAt) || ''} {formatTime(details.departureAt) || ''}</Text></View>;
          })}
        </> : <View style={styles.emptyInfo}><Text style={styles.emptyTitle}>還沒有航班資料</Text><Text style={styles.emptyHint}>新增去程、回程或中途航班，出發前快速查看。</Text></View>}
        <Text style={styles.openHint}>{flightCount > 1 ? `共 ${flightCount} 筆資料` : flightDetails?.departureAt ? formatDay(flightDetails.departureAt) : '管理航班與憑證'}　·　查看全部 ›</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`住宿資訊，${hotelCount} 筆，開啟管理`} onPress={onOpenAll} style={[styles.infoCard, !stacked && styles.infoCardWide, styles.hotelCard]}>
        <View style={styles.cardHeader}>
          <View style={[styles.iconBox, styles.hotelIcon]}><SymbolView name={{ ios: 'bed.double.fill', android: 'hotel', web: 'hotel' }} size={20} tintColor={EDITORIAL_COLORS.paper} fallback={<Text style={styles.icon}>⌂</Text>} /></View>
          <View style={styles.rowCopy}><Text style={styles.rowTitle}>住宿資訊</Text><Text style={styles.meta}>{hotels.length ? `${hotels.length} 筆住宿${hotelVoucherCount ? ` · ${hotelVoucherCount} 張憑證` : ''}` : hotelVoucherCount ? `${hotelVoucherCount} 張相關憑證` : '入住時間與地址'}</Text></View>
          <Text style={styles.chevron}>›</Text>
        </View>
        {hotel ? <>
          <Text numberOfLines={1} style={styles.hotelName}>{hotel.title}</Text>
          <Text numberOfLines={2} style={styles.hotelAddress}>⌖  {hotelDetails?.address || '住宿地址待補'}</Text>
          <View style={styles.stayRow}><View style={styles.stayDate}><Text style={styles.stayLabel}>入住</Text><Text style={styles.stayValue}>{formatDay(hotelDetails?.checkInAt) || '待確認'}</Text><Text style={styles.stayTime}>{formatTime(hotelDetails?.checkInAt)}</Text></View><View style={styles.stayNights}><Text style={styles.moon}>☾</Text><Text style={styles.stayLabel}>住宿期間</Text></View><View style={[styles.stayDate, styles.stayEnd]}><Text style={styles.stayLabel}>退房</Text><Text style={styles.stayValue}>{formatDay(hotelDetails?.checkOutAt) || '待確認'}</Text><Text style={styles.stayTime}>{formatTime(hotelDetails?.checkOutAt)}</Text></View></View>
          {hotels.slice(1, 3).map((booking) => {
            const details = booking.details as HotelBookingDetails;
            return <View key={booking.id} style={styles.extraBookingRow}><Text style={styles.extraBookingTitle}>{booking.title}</Text><Text numberOfLines={1} style={styles.extraBookingMeta}>{formatDay(details.checkInAt) || '入住待確認'} → {formatDay(details.checkOutAt) || '退房待確認'}</Text></View>;
          })}
        </> : <View style={styles.emptyInfo}><Text style={styles.emptyTitle}>還沒有住宿資料</Text><Text style={styles.emptyHint}>新增飯店名稱、地址和入住日期，抵達時更好找。</Text></View>}
        <Text style={styles.openHint}>{hotelCount > 1 ? `共 ${hotelCount} 筆資料` : '管理住宿與憑證'}　·　查看全部 ›</Text>
      </Pressable>
    </View>
    <Pressable accessibilityRole="button" accessibilityLabel={`開啟預約與票券，${referenceCount} 筆參考資料`} onPress={onOpenAll} style={styles.referenceLink}><Text style={styles.referenceIcon}>▤</Text><Text style={styles.referenceCopy}>預約與票券</Text><Text style={styles.referenceMeta}>{referenceCount} 張參考資料</Text><Text style={styles.chevron}>›</Text></Pressable>
    </> : null}
  </View>;
}

const styles = StyleSheet.create({
  container: { marginTop: 8, marginBottom: 12, gap: 8 },
  heading: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingHorizontal: 3 },
  headingCopy: { flex: 1, minWidth: 0 },
  eyebrow: { color: EDITORIAL_COLORS.terracotta, fontSize: 9, letterSpacing: 1.6, fontWeight: '900' },
  title: { color: EDITORIAL_COLORS.charcoal, fontSize: 22, fontWeight: '900', marginTop: 2, letterSpacing: -0.4 },
  headingHint: { color: EDITORIAL_COLORS.taupe, fontSize: 11, marginTop: 3 },
  puppyStamp: { position: 'relative', width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 15, backgroundColor: EDITORIAL_COLORS.biscuit },
  paw: { fontSize: 20 },
  pawState: { position: 'absolute', right: 5, bottom: 1, color: EDITORIAL_COLORS.cocoa, fontSize: 12, fontWeight: '900' },
  rows: { gap: 12 },
  rowsWide: { flexDirection: 'row', alignItems: 'stretch', gap: 12 },
  infoCard: { width: '100%', minWidth: 0, flexGrow: 0, flexShrink: 1, gap: 8, padding: 12, borderRadius: 20, borderWidth: 1, borderColor: EDITORIAL_COLORS.line, backgroundColor: EDITORIAL_COLORS.paper, boxShadow: '0px 8px 22px rgba(53,39,27,0.06)' },
  infoCardWide: { flex: 1, width: undefined },
  flightCard: { borderTopWidth: 3, borderTopColor: EDITORIAL_COLORS.terracotta },
  hotelCard: { borderTopWidth: 3, borderTopColor: '#75816F' },
  cardHeader: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 9 },
  iconBox: { width: 38, height: 38, flexShrink: 0, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: EDITORIAL_COLORS.cocoa },
  hotelIcon: { backgroundColor: '#68745F' },
  icon: { color: EDITORIAL_COLORS.paper, fontSize: 20 },
  rowCopy: { flex: 1, minWidth: 0, gap: 2 },
  rowTitle: { color: EDITORIAL_COLORS.charcoal, fontSize: 15, fontWeight: '900' },
  meta: { color: EDITORIAL_COLORS.taupe, fontSize: 10, lineHeight: 15 },
  chevron: { color: EDITORIAL_COLORS.terracotta, fontSize: 22, paddingHorizontal: 2 },
  routeRow: { minHeight: 76, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 7, paddingVertical: 4, borderRadius: 15, backgroundColor: EDITORIAL_COLORS.oat },
  airport: { flex: 1, minWidth: 0, alignItems: 'flex-start', gap: 3, paddingHorizontal: 10 },
  airportEnd: { alignItems: 'flex-end' },
  airportCode: { maxWidth: '100%', color: EDITORIAL_COLORS.charcoal, fontSize: 22, fontWeight: '900', letterSpacing: -0.6 },
  airportName: { maxWidth: '100%', color: EDITORIAL_COLORS.taupe, fontSize: 9 },
  flightTime: { color: EDITORIAL_COLORS.charcoal, fontSize: 15, fontWeight: '900', marginTop: 3 },
  flightPath: { flex: 1.1, minWidth: 64, alignItems: 'center', gap: 5 },
  airline: { maxWidth: '100%', color: EDITORIAL_COLORS.taupe, fontSize: 9, fontWeight: '700' },
  routeLine: { width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  routeDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: EDITORIAL_COLORS.terracotta },
  routeRule: { flex: 1, height: 1, backgroundColor: '#C7B5A5' },
  plane: { marginHorizontal: 3, color: EDITORIAL_COLORS.terracotta, fontSize: 15 },
  flightNumber: { maxWidth: '100%', color: EDITORIAL_COLORS.charcoal, fontSize: 10, fontWeight: '900' },
  detailRail: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  detailPill: { color: EDITORIAL_COLORS.taupe, fontSize: 9, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 6, borderRadius: 999, backgroundColor: EDITORIAL_COLORS.oat },
  emptyInfo: { paddingVertical: 9, gap: 4 },
  emptyTitle: { color: EDITORIAL_COLORS.charcoal, fontSize: 14, fontWeight: '800' },
  emptyHint: { color: EDITORIAL_COLORS.taupe, fontSize: 11, lineHeight: 17 },
  openHint: { color: EDITORIAL_COLORS.terracotta, fontSize: 10, fontWeight: '800', paddingTop: 9, borderTopWidth: 1, borderTopColor: EDITORIAL_COLORS.line },
  extraBookingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 38, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 12, backgroundColor: EDITORIAL_COLORS.oat },
  extraBookingTitle: { flex: 1, minWidth: 0, color: EDITORIAL_COLORS.charcoal, fontSize: 10, fontWeight: '800' },
  extraBookingMeta: { flexShrink: 1, color: EDITORIAL_COLORS.taupe, fontSize: 9, textAlign: 'right' },
  hotelName: { color: EDITORIAL_COLORS.charcoal, fontSize: 16, fontWeight: '900', letterSpacing: -0.3 },
  hotelAddress: { color: EDITORIAL_COLORS.taupe, fontSize: 10, lineHeight: 15 },
  stayRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 5, padding: 8, borderRadius: 14, backgroundColor: '#F1F2EC' },
  stayDate: { flex: 1, minWidth: 0, gap: 3 },
  stayEnd: { alignItems: 'flex-end' },
  stayLabel: { color: EDITORIAL_COLORS.taupe, fontSize: 9, fontWeight: '700' },
  stayValue: { color: EDITORIAL_COLORS.charcoal, fontSize: 15, fontWeight: '900' },
  stayTime: { color: EDITORIAL_COLORS.taupe, fontSize: 10 },
  stayNights: { alignItems: 'center', gap: 1, paddingHorizontal: 5 },
  moon: { color: '#68745F', fontSize: 18 },
  referenceLink: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, borderRadius: 16, backgroundColor: EDITORIAL_COLORS.biscuit },
  referenceIcon: { color: EDITORIAL_COLORS.terracotta, fontSize: 17 },
  referenceCopy: { color: EDITORIAL_COLORS.charcoal, fontSize: 12, fontWeight: '900' },
  referenceMeta: { flex: 1, color: EDITORIAL_COLORS.taupe, fontSize: 10 },
});
