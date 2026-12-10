import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Voucher } from '@/lib/vouchers';
import { getVoucherCategoryLabel } from '@/lib/voucher-categories';
import { EDITORIAL_COLORS } from '@/lib/theme';
import { listTravelBookings, type TravelBooking, type FlightBookingDetails, type HotelBookingDetails } from '@/lib/travel-bookings-api';

type Props = { tripId: string; vouchers: Voucher[]; onOpenAll: () => void };
const formatDate = (value?: string) => value ? value.replace('T', ' ').slice(0, 16) : '';
const formatDay = (value?: string) => value ? value.slice(5, 10).replace('-', '/') : '';
const formatTime = (value?: string) => value ? value.replace('T', ' ').slice(11, 16) : '';

export function TripTravelInfoCards({ tripId, vouchers, onOpenAll }: Props) {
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
  const flightCount = flights.length + vouchers.filter((voucher) => getVoucherCategoryLabel(voucher.category, voucher.title).value === 'flight').length;
  const hotelCount = hotels.length + vouchers.filter((voucher) => getVoucherCategoryLabel(voucher.category, voucher.title).value === 'hotel').length;
  const flight = flights[0];
  const hotel = hotels[0];
  const flightDetails = flight?.details as FlightBookingDetails | undefined;
  const hotelDetails = hotel?.details as HotelBookingDetails | undefined;

  return <View style={styles.container}>
    <View style={styles.heading}>
      <View><Text style={styles.eyebrow}>TRIP ESSENTIALS</Text><Text style={styles.title}>旅程資訊</Text></View>
      <Pressable accessibilityRole="button" accessibilityLabel="管理預約與參考資料" onPress={onOpenAll} style={styles.manageButton}>
        <Text style={styles.manageText}>參考資料 {referenceCount}　›</Text>
      </Pressable>
    </View>
    <View style={styles.rows}>
      <Pressable accessibilityRole="button" accessibilityLabel={`航班資訊，${flightCount} 筆，開啟管理`} onPress={onOpenAll} style={styles.infoRow}>
        <View style={styles.iconBox}><Text style={styles.icon}>✈</Text></View>
        <View style={styles.rowCopy}>
          <View style={styles.rowHeading}><Text style={styles.rowTitle}>航班資訊</Text><Text style={styles.count}>{flightCount} 筆</Text></View>
          {flight ? <>
            <Text numberOfLines={1} style={styles.route}>{flightDetails?.originCode || '出發地'}　→　{flightDetails?.destinationCode || '目的地'}{flightDetails?.departureAt ? `　${formatTime(flightDetails.departureAt)}` : ''}{flightDetails?.arrivalAt ? ` → ${formatTime(flightDetails.arrivalAt)}` : ''}</Text>
            <Text numberOfLines={1} style={styles.meta}>{flight.title}{flightDetails?.departureAt ? `　·　${formatDay(flightDetails.departureAt)}` : ''}{flightDetails?.airline ? `　·　${flightDetails.airline}` : ''}</Text>
          </> : <Text style={styles.meta}>尚未新增航班</Text>}
        </View>
        <Text style={styles.chevron}>›</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`住宿資訊，${hotelCount} 筆，開啟管理`} onPress={onOpenAll} style={styles.infoRow}>
        <View style={styles.iconBox}><Text style={styles.icon}>▰</Text></View>
        <View style={styles.rowCopy}>
          <View style={styles.rowHeading}><Text style={styles.rowTitle}>住宿資訊</Text><Text style={styles.count}>{hotelCount} 筆</Text></View>
          {hotel ? <>
            <Text numberOfLines={1} style={styles.route}>{hotel.title}</Text>
            <Text numberOfLines={1} style={styles.meta}>{hotelDetails?.checkInAt ? `入住 ${formatDate(hotelDetails.checkInAt)}` : '入住日期待補'}{hotelDetails?.checkOutAt ? `　→　${formatDate(hotelDetails.checkOutAt)}` : ''}</Text>
          </> : <Text style={styles.meta}>尚未新增住宿</Text>}
        </View>
        <Text style={styles.chevron}>›</Text>
      </Pressable>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  container: { marginTop: 12, marginBottom: 14, padding: 17, borderRadius: 21, backgroundColor: EDITORIAL_COLORS.paper, borderWidth: 1, borderColor: EDITORIAL_COLORS.line, gap: 12, boxShadow: '0px 4px 15px rgba(53,39,27,0.06)' },
  heading: { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  eyebrow: { color: EDITORIAL_COLORS.terracotta, fontSize: 9, letterSpacing: 1.4, fontWeight: '900' },
  title: { color: EDITORIAL_COLORS.charcoal, fontSize: 21, fontWeight: '900', marginTop: 2, letterSpacing: -0.4 },
  manageButton: { minHeight: 42, justifyContent: 'center', paddingHorizontal: 11, borderRadius: 12, backgroundColor: EDITORIAL_COLORS.paper },
  manageText: { color: EDITORIAL_COLORS.terracotta, fontSize: 12, fontWeight: '800' },
  rows: { gap: 9 },
  infoRow: { minHeight: 82, flexDirection: 'row', alignItems: 'center', gap: 13, padding: 13, borderRadius: 16, borderWidth: 1, borderColor: EDITORIAL_COLORS.line, backgroundColor: EDITORIAL_COLORS.oat },
  iconBox: { width: 46, height: 46, flexShrink: 0, alignItems: 'center', justifyContent: 'center', borderRadius: 15, backgroundColor: EDITORIAL_COLORS.charcoal },
  icon: { color: EDITORIAL_COLORS.paper, fontSize: 20 },
  rowCopy: { flex: 1, minWidth: 0, gap: 3 },
  rowHeading: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  rowTitle: { color: EDITORIAL_COLORS.charcoal, fontSize: 15, fontWeight: '900' },
  count: { color: EDITORIAL_COLORS.terracotta, fontSize: 11, fontWeight: '800' },
  route: { color: EDITORIAL_COLORS.charcoal, fontSize: 17, fontWeight: '900' },
  meta: { color: EDITORIAL_COLORS.taupe, fontSize: 11 },
  chevron: { color: EDITORIAL_COLORS.terracotta, fontSize: 23, paddingHorizontal: 3 },
});
