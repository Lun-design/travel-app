import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ActiveTripContext } from '@/contexts/ActiveTripContext';
import { useTripDetailData } from '@/hooks/useTripDetailData';
import { tripDayNumbers } from '@/lib/trip-dates';
import { EDITORIAL_COLORS, EDITORIAL_LAYOUT, EDITORIAL_SPACE, EDITORIAL_TYPE } from '@/lib/theme';
import { listTrips, type Trip } from '@/lib/trips';
import { PuppyMascot } from '@/components/PuppyMascot';
import { AppBottomNavigation, type AppDestination } from '@/components/AppBottomNavigation';

export type TripModuleContext = {
  trip: Trip;
  tripId: string;
  days: number[];
  data: ReturnType<typeof useTripDetailData>;
};

export function TripModuleLayout({ active, title, eyebrow = 'TRAVEL JOURNAL', children }: {
  active: Exclude<AppDestination, 'home' | 'trip'>;
  title: string;
  eyebrow?: string;
  children: (context: TripModuleContext) => React.ReactNode;
}) {
  const params = useLocalSearchParams<{ tripId?: string }>();
  const router = useRouter();
  const routeTripId = Array.isArray(params.tripId) ? params.tripId[0] : params.tripId;
  const [trips, setTrips] = useState<Trip[]>([]);
  const [selectedTripId, setSelectedTripId] = useState(routeTripId ?? '');
  const [tripPickerVisible, setTripPickerVisible] = useState(false);
  const [tripListError, setTripListError] = useState('');
  const data = useTripDetailData(selectedTripId || undefined);

  useEffect(() => {
    let activeRequest = true;
    void listTrips().then((nextTrips) => {
      if (!activeRequest) return;
      setTrips(nextTrips);
      setTripListError('');
      setSelectedTripId((current: string) => {
        if (current && nextTrips.some((trip) => trip.id === current)) return current;
        if (routeTripId && nextTrips.some((trip) => trip.id === routeTripId)) return routeTripId;
        return nextTrips[0]?.id ?? '';
      });
    }).catch((error: unknown) => {
      if (activeRequest) setTripListError(error instanceof Error ? error.message : '目前無法載入行程。');
    });
    return () => { activeRequest = false; };
  }, [routeTripId]);

  useEffect(() => {
    if (routeTripId && routeTripId !== selectedTripId && trips.some((trip) => trip.id === routeTripId)) setSelectedTripId(routeTripId);
  }, [routeTripId, selectedTripId, trips]);

  const days = useMemo(() => data.trip ? tripDayNumbers(data.trip.start_date, data.trip.end_date) : [1], [data.trip]);
  const context = data.trip ? { trip: data.trip, tripId: data.trip.id, days, data } : null;

  return <ActiveTripContext.Provider value={context?.tripId ?? null}>
    <View style={styles.root}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.heading}>
          <View pointerEvents="none" style={styles.heroOrb} />
          <View style={styles.headingTop}>
            <View style={styles.headingCopy}>
              <Text style={styles.eyebrow}>{eyebrow}</Text>
              <Text style={styles.title}>{title}</Text>
              <Text style={styles.tagline}>小狗陪你，把旅程整理得剛剛好。</Text>
            </View>
            <View style={styles.mascotBadge}><PuppyMascot puppy="-1" size={54} accessibilityLabel="小狗旅行夥伴" /></View>
          </View>
          {context ? <View style={styles.heroFooter}>
            <View style={styles.tripSummary}>
              <Text numberOfLines={1} style={styles.tripName}>{context.trip.destination || context.trip.title}</Text>
              <Text style={styles.tripDates}>{context.trip.start_date}  —  {context.trip.end_date}</Text>
            </View>
            {trips.length > 1 ? <Pressable accessibilityRole="button" accessibilityLabel={`目前行程：${context.trip.title}，點擊切換`} style={styles.tripPicker} onPress={() => setTripPickerVisible(true)}>
              <Text style={styles.tripPickerLabel}>切換旅程</Text><Text style={styles.tripPickerValue}>⌄</Text>
            </Pressable> : null}
          </View> : null}
        </View>

        {!selectedTripId && !tripListError ? <View style={styles.stateCard}>
          <PuppyMascot puppy="journal-reading" size={82} accessibilityLabel="小狗正在等你建立旅程" />
          <Text style={styles.stateTitle}>先建立一趟旅程</Text>
          <Text style={styles.stateCopy}>攻略收藏、購物清單和旅費都會跟著選取的行程一起整理。</Text>
          <Pressable style={styles.primary} onPress={() => router.push('/')}><Text style={styles.primaryText}>前往首頁建立行程</Text></Pressable>
        </View> : null}
        {tripListError ? <View style={styles.stateCard}><Text style={styles.error}>{tripListError}</Text></View> : null}
        {selectedTripId && data.loading && !context ? <View style={styles.stateCard}><ActivityIndicator color={EDITORIAL_COLORS.terracotta} /><Text style={styles.stateCopy}>小狗正在整理旅程…</Text></View> : null}
        {selectedTripId && !data.loading && !context ? <View style={styles.stateCard}><Text style={styles.error}>{data.error || '找不到此行程。'}</Text></View> : null}
        {context ? children(context) : null}
      </ScrollView>
      <AppBottomNavigation active={active} tripId={selectedTripId || null} />

      <Modal visible={tripPickerVisible} transparent animationType="fade" onRequestClose={() => setTripPickerVisible(false)}>
        <View style={styles.modalBackdrop}><View style={styles.modalCard}>
          <Text style={styles.modalTitle}>切換行程</Text>
          {trips.map((trip) => <Pressable key={trip.id} style={[styles.tripOption, trip.id === selectedTripId && styles.tripOptionSelected]} onPress={() => { setSelectedTripId(trip.id); setTripPickerVisible(false); }}>
            <Text style={styles.tripOptionTitle}>{trip.id === selectedTripId ? '🐾 ' : ''}{trip.title}</Text>
            <Text style={styles.tripOptionMeta}>{trip.destination}　{trip.start_date} – {trip.end_date}</Text>
          </Pressable>)}
          <Pressable style={styles.cancelButton} onPress={() => setTripPickerVisible(false)}><Text style={styles.cancelText}>取消</Text></Pressable>
        </View></View>
      </Modal>
    </View>
  </ActiveTripContext.Provider>;
}

const styles = StyleSheet.create({
  root: { flex: 1, minHeight: 0, backgroundColor: EDITORIAL_COLORS.oat },
  content: { width: '100%', maxWidth: 1180, alignSelf: 'center', paddingHorizontal: EDITORIAL_LAYOUT.pageGutter, paddingTop: 22, paddingBottom: 144, gap: EDITORIAL_SPACE.section },
  heading: { minHeight: 158, justifyContent: 'space-between', overflow: 'hidden', paddingHorizontal: 24, paddingTop: 20, paddingBottom: 18, borderRadius: 26, backgroundColor: EDITORIAL_COLORS.biscuit, borderWidth: 1, borderColor: '#E8D9C8', boxShadow: '0px 8px 22px rgba(53,39,27,0.06)' },
  heroOrb: { position: 'absolute', width: 220, height: 220, top: -120, right: -32, borderRadius: 120, backgroundColor: 'rgba(164,95,60,0.09)' },
  headingTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16 },
  headingCopy: { flex: 1, minWidth: 0 },
  eyebrow: { color: EDITORIAL_COLORS.terracotta, fontSize: 10, letterSpacing: 2, fontWeight: '900' },
  title: { color: EDITORIAL_COLORS.charcoal, fontSize: EDITORIAL_TYPE.pageTitle, lineHeight: 39, fontWeight: '900', marginTop: 5, letterSpacing: -0.7 },
  tagline: { color: EDITORIAL_COLORS.taupe, fontSize: 12, lineHeight: 18, marginTop: 2 },
  mascotBadge: { width: 74, height: 74, alignItems: 'center', justifyContent: 'center', borderRadius: 24, backgroundColor: 'rgba(255,254,252,0.78)', borderWidth: 1, borderColor: 'rgba(164,95,60,0.12)', boxShadow: '0px 4px 12px rgba(53,39,27,0.07)' },
  heroFooter: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 },
  tripSummary: { flex: 1, minWidth: 0, gap: 3 },
  tripName: { color: EDITORIAL_COLORS.charcoal, fontSize: 14, fontWeight: '900' },
  tripDates: { color: EDITORIAL_COLORS.taupe, fontSize: 11, letterSpacing: 0.2 },
  tripPicker: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(164,95,60,0.18)', backgroundColor: 'rgba(255,254,252,0.78)' },
  tripPickerLabel: { color: EDITORIAL_COLORS.terracotta, fontSize: 11, fontWeight: '800' },
  tripPickerValue: { color: EDITORIAL_COLORS.terracotta, fontSize: 15, fontWeight: '900' },
  stateCard: { alignItems: 'center', justifyContent: 'center', gap: 8, padding: 22, borderRadius: 16, borderWidth: 1, borderColor: EDITORIAL_COLORS.line, backgroundColor: EDITORIAL_COLORS.paper },
  stateTitle: { color: EDITORIAL_COLORS.charcoal, fontSize: 19, fontWeight: '800' },
  stateCopy: { color: EDITORIAL_COLORS.taupe, textAlign: 'center', lineHeight: 19 },
  primary: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 11, backgroundColor: EDITORIAL_COLORS.terracotta },
  primaryText: { color: EDITORIAL_COLORS.paper, fontWeight: '800' },
  error: { color: EDITORIAL_COLORS.dangerText, textAlign: 'center' },
  modalBackdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 22, backgroundColor: 'rgba(31,31,31,.42)' },
  modalCard: { width: '100%', maxWidth: 420, gap: 9, padding: 18, borderRadius: 18, borderWidth: 1, borderColor: EDITORIAL_COLORS.line, backgroundColor: EDITORIAL_COLORS.paper },
  modalTitle: { color: EDITORIAL_COLORS.charcoal, fontSize: 20, fontWeight: '800', marginBottom: 3 },
  tripOption: { minHeight: 56, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 11, backgroundColor: EDITORIAL_COLORS.oat },
  tripOptionSelected: { backgroundColor: EDITORIAL_COLORS.terracottaSoft },
  tripOptionTitle: { color: EDITORIAL_COLORS.charcoal, fontWeight: '800' },
  tripOptionMeta: { color: EDITORIAL_COLORS.taupe, fontSize: 11, marginTop: 3 },
  cancelButton: { minHeight: 42, alignItems: 'center', justifyContent: 'center' },
  cancelText: { color: EDITORIAL_COLORS.taupe, fontWeight: '700' },
});
