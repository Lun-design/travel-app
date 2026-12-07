import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Voucher } from '@/lib/vouchers';
import { getVoucherCategoryLabel } from '@/lib/voucher-categories';
import { EDITORIAL_COLORS } from '@/lib/theme';
import { listTravelBookings } from '@/lib/travel-bookings-api';

type Props = { tripId: string; vouchers: Voucher[]; onOpenAll: () => void };

export function TripTravelInfoCards({ tripId, vouchers, onOpenAll }: Props) {
  const [bookingCounts, setBookingCounts] = useState({ flight: 0, hotel: 0 });
  useEffect(() => {
    let cancelled = false;
    void listTravelBookings(tripId).then((bookings) => {
      if (cancelled) return;
      setBookingCounts({ flight: bookings.filter((booking) => booking.kind === 'flight').length, hotel: bookings.filter((booking) => booking.kind === 'hotel').length });
    }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [tripId]);
  const counts = vouchers.reduce((result, voucher) => {
    const category = getVoucherCategoryLabel(voucher.category, voucher.title).value;
    if (category === 'flight' || category === 'hotel') result[category] += 1;
    else result.reference += 1;
    return result;
  }, { flight: 0, hotel: 0, reference: 0 });
  counts.flight += bookingCounts.flight;
  counts.hotel += bookingCounts.hotel;

  return <View style={styles.container}>
    <View style={styles.heading}>
      <Text style={styles.title}>預約與參考資料</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="管理預約與參考資料" onPress={onOpenAll} style={styles.manageButton}>
        <Text style={styles.manageText}>查看全部　›</Text>
      </Pressable>
    </View>
    <View style={styles.shortcuts}>
      <Shortcut icon="✈" title="航班" count={counts.flight} onPress={onOpenAll} />
      <Shortcut icon="▰" title="住宿" count={counts.hotel} onPress={onOpenAll} />
      <Shortcut icon="▤" title="參考資料" count={counts.reference} onPress={onOpenAll} />
    </View>
  </View>;
}

function Shortcut({ icon, title, count, onPress }: { icon: string; title: string; count: number; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={`${title}，${count} 筆，開啟預約資料`} onPress={onPress} style={styles.shortcut}>
    <View style={styles.iconBox}><Text style={styles.icon}>{icon}</Text></View>
    <View style={styles.shortcutCopy}>
      <Text style={styles.shortcutTitle}>{title}</Text>
      <Text style={styles.count}>{count} 筆</Text>
    </View>
    <Text style={styles.chevron}>›</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  container: { marginTop: 8, marginBottom: 10, padding: 12, borderRadius: 16, backgroundColor: EDITORIAL_COLORS.paper, borderWidth: 1, borderColor: EDITORIAL_COLORS.line },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 7 },
  title: { color: EDITORIAL_COLORS.charcoal, fontSize: 14, fontWeight: '900' },
  manageButton: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 4 },
  manageText: { color: EDITORIAL_COLORS.terracotta, fontSize: 12, fontWeight: '800' },
  shortcuts: { flexDirection: 'row', gap: 7 },
  shortcut: { flex: 1, minWidth: 0, minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 8, borderRadius: 12, backgroundColor: EDITORIAL_COLORS.sand },
  iconBox: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center', borderRadius: 9, backgroundColor: EDITORIAL_COLORS.paper },
  icon: { color: EDITORIAL_COLORS.charcoal, fontSize: 16 },
  shortcutCopy: { flex: 1, minWidth: 0 },
  shortcutTitle: { color: EDITORIAL_COLORS.charcoal, fontSize: 12, fontWeight: '800' },
  count: { color: EDITORIAL_COLORS.taupe, fontSize: 10, marginTop: 1 },
  chevron: { color: EDITORIAL_COLORS.taupe, fontSize: 18 },
});
