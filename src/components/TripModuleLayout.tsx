import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ActiveTripContext } from '@/contexts/ActiveTripContext';
import { useTripDetailData } from '@/hooks/useTripDetailData';
import { tripDayNumbers } from '@/lib/trip-dates';
import { EDITORIAL_COLORS, EDITORIAL_LAYOUT } from '@/lib/theme';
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
          <View style={styles.headingCopy}>
            <Text style={styles.eyebrow}>{eyebrow}</Text>
            <Text style={styles.title}>{title}</Text>
          </View>
          <PuppyMascot puppy="-1" size={42} accessibilityLabel="小狗旅行夥伴" />
        </View>

        {trips.length > 1 && context ? <Pressable accessibilityRole="button" accessibilityLabel={`目前行程：${context.trip.title}，點擊切換`} style={styles.tripPicker} onPress={() => setTripPickerVisible(true)}>
          <Text style={styles.tripPickerLabel}>目前行程</Text><Text style={styles.tripPickerValue}>{context.trip.title}　⌄</Text>
        </Pressable> : null}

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
  content: { width: '100%', maxWidth: EDITORIAL_LAYOUT.contentMaxWidth, alignSelf: 'center', paddingHorizontal: EDITORIAL_LAYOUT.pageGutter, paddingTop: 18, paddingBottom: 132, gap: EDITORIAL_LAYOUT.sectionGap },
  heading: { minHeight: 62, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 2, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: EDITORIAL_COLORS.line },
  headingCopy: { flex: 1, minWidth: 0 },
  eyebrow: { color: EDITORIAL_COLORS.terracotta, fontSize: 9, letterSpacing: 1.6, fontWeight: '900' },
  title: { color: EDITORIAL_COLORS.charcoal, fontSize: 25, lineHeight: 31, fontWeight: '900', marginTop: 2, letterSpacing: -0.5 },
  tripPicker: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 13, borderRadius: 12, borderWidth: 1, borderColor: EDITORIAL_COLORS.line, backgroundColor: EDITORIAL_COLORS.paper },
  tripPickerLabel: { color: EDITORIAL_COLORS.taupe, fontSize: 12 },
  tripPickerValue: { color: EDITORIAL_COLORS.charcoal, fontSize: 13, fontWeight: '800' },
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
