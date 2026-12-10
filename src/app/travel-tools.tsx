import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useColorScheme } from 'react-native';
import { useRouter } from 'expo-router';
import { TripModuleLayout, type TripModuleContext } from '@/components/TripModuleLayout';
import { TripInfoShortcuts } from '@/components/trip-detail/TripInfoShortcuts';
import { NextStopMode } from '@/components/trip-detail/NextStopMode';
import { TripMap } from '@/components/TripMap';
import { VoucherPreviewModal } from '@/components/VoucherPreviewModal';
import type { Voucher } from '@/lib/vouchers';
import { EDITORIAL_COLORS, getThemeForMode, type ThemeMode } from '@/lib/theme';
import { loadThemeMode } from '@/lib/theme-preference';
import { getTodayTripDay } from '@/lib/travel-ux';

function TravelTools({ context }: { context: TripModuleContext }) {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const [themeMode, setThemeMode] = useState<ThemeMode>('light');
  const [day, setDay] = useState(() => getTodayTripDay(context.trip) ?? 1);
  const [mapOpen, setMapOpen] = useState(false);
  const [previewVoucher, setPreviewVoucher] = useState<Voucher | null>(null);
  const theme = getThemeForMode(themeMode, colorScheme);

  useEffect(() => {
    let active = true;
    void loadThemeMode().then((mode) => { if (active) setThemeMode(mode); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    setDay(getTodayTripDay(context.trip) ?? 1);
    setMapOpen(false);
    setPreviewVoucher(null);
  }, [context.tripId]);

  const canEdit = context.data.members.some((member) => member.user_id === context.data.userId && ['owner', 'editor'].includes(member.role));

  return <View style={styles.content}>
    <TripInfoShortcuts
      tripId={context.tripId}
      userId={context.data.userId}
      items={context.data.items}
      timezone={context.trip.timezone}
      refreshToken={context.data.shortcutRevision}
      canEdit={canEdit}
      theme={theme}
    />

    <View style={styles.section}>
      <View style={styles.sectionHeading}><Text style={styles.title}>旅程工具</Text><Text style={styles.hint}>快速查看票券、下一站與路線地圖</Text></View>
      <Pressable accessibilityRole="button" style={styles.ticketButton} onPress={() => router.navigate({ pathname: '/tickets', params: { tripId: context.tripId } })}>
        <Text style={styles.ticketIcon}>🎫</Text><View style={styles.linkCopy}><Text style={styles.linkTitle}>預約與票券</Text><Text style={styles.linkHint}>{context.data.vouchers.length} 張參考資料</Text></View><Text style={styles.chevron}>›</Text>
      </Pressable>
      <View style={styles.dayPicker}>
        {context.days.map((value) => <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: day === value }} style={[styles.dayButton, day === value && styles.dayButtonSelected]} onPress={() => setDay(value)}><Text style={[styles.dayText, day === value && styles.dayTextSelected]}>Day {value}</Text></Pressable>)}
      </View>
      <NextStopMode tripId={context.tripId} day={day} timezone={context.trip.timezone} items={context.data.items} vouchers={context.data.vouchers} onVoucher={setPreviewVoucher} theme={theme} />
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: mapOpen }} style={styles.mapToggle} onPress={() => setMapOpen((current) => !current)}><Text style={styles.mapToggleText}>{mapOpen ? '收合地圖路線' : '查看地圖路線'}</Text><Text style={styles.chevron}>{mapOpen ? '⌃' : '⌄'}</Text></Pressable>
      {mapOpen ? <View style={styles.map}><TripMap items={context.data.items} day={day} /></View> : null}
    </View>
    <VoucherPreviewModal userId={context.data.userId} voucher={previewVoucher} onClose={() => setPreviewVoucher(null)} />
  </View>;
}

export default function TravelToolsScreen() {
  return <TripModuleLayout active="travelTools" title="旅程工具" eyebrow="TRIP TOOLS">{(context) => <TravelTools context={context} />}</TripModuleLayout>;
}

const styles = StyleSheet.create({
  content: { gap: 16 },
  section: { gap: 10, padding: 16, borderRadius: 18, borderWidth: 1, borderColor: EDITORIAL_COLORS.line, backgroundColor: EDITORIAL_COLORS.paper },
  sectionHeading: { gap: 3, paddingHorizontal: 2 },
  title: { color: EDITORIAL_COLORS.charcoal, fontSize: 17, fontWeight: '900' },
  hint: { color: EDITORIAL_COLORS.taupe, fontSize: 12 },
  ticketButton: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, borderRadius: 14, backgroundColor: EDITORIAL_COLORS.oat },
  ticketIcon: { fontSize: 24 },
  linkCopy: { flex: 1, gap: 3 },
  linkTitle: { color: EDITORIAL_COLORS.charcoal, fontSize: 14, fontWeight: '800' },
  linkHint: { color: EDITORIAL_COLORS.taupe, fontSize: 11 },
  chevron: { color: EDITORIAL_COLORS.terracotta, fontSize: 21, fontWeight: '800' },
  dayPicker: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  dayButton: { minWidth: 62, minHeight: 38, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10, borderRadius: 12, backgroundColor: EDITORIAL_COLORS.oat },
  dayButtonSelected: { backgroundColor: EDITORIAL_COLORS.terracotta },
  dayText: { color: EDITORIAL_COLORS.taupe, fontSize: 11, fontWeight: '800' },
  dayTextSelected: { color: EDITORIAL_COLORS.paper },
  mapToggle: { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, borderRadius: 12, backgroundColor: EDITORIAL_COLORS.oat },
  mapToggleText: { color: EDITORIAL_COLORS.charcoal, fontSize: 13, fontWeight: '800' },
  map: { height: 260, overflow: 'hidden', borderRadius: 14 },
});
