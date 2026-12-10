import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { AppTheme } from '@/lib/theme';
import { EDITORIAL_COLORS } from '@/lib/theme';
import { getTripJournalPalette } from '@/lib/trip-journal';

export type TripDetailTab = 'timeline' | 'expenses' | 'packing' | 'documents' | 'places';
export const TRIP_DETAIL_TABS: { value: TripDetailTab; label: string }[] = [
  { value: 'timeline', label: '行程時間軸' },
  { value: 'expenses', label: '💰 旅費分帳' },
  { value: 'packing', label: '🧳 打包清單' },
  { value: 'documents', label: '🎫 預約與票券' },
  { value: 'places', label: '💡 靈感收藏庫' },
];

export function TripDetailTabs({ value, onChange, theme }: { value: TripDetailTab; onChange: (value: TripDetailTab) => void; theme: AppTheme }) {
  const palette = getTripJournalPalette(theme);
  return <View style={styles.tabShell}>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist" accessibilityLabel="行程功能" style={styles.tabScroller} contentContainerStyle={[styles.tabs, { borderBottomColor: palette.line }]}>
      {TRIP_DETAIL_TABS.map((tab) => {
        const selected = tab.value === value;
        return <Pressable key={tab.value} accessibilityRole="tab" accessibilityLabel={tab.label} accessibilityState={{ selected }} style={[styles.tab, selected && styles.active, { backgroundColor: selected ? palette.accent : 'transparent' }]} onPress={() => onChange(tab.value)}><Text numberOfLines={1} style={[styles.label, { color: selected ? (theme.isDark ? theme.colors.background : EDITORIAL_COLORS.paper) : palette.muted, fontWeight: selected ? '800' : '600' }]}>{tab.label}</Text></Pressable>;
      })}
    </ScrollView>
    <View pointerEvents="none" style={[styles.tabScrollHint, { backgroundColor: palette.page }]}><Text style={[styles.hintText, { color: palette.muted }]}>›</Text></View>
  </View>;
}

const styles = StyleSheet.create({
  tabShell: { width: '100%', minHeight: 54, height: 54, flexShrink: 0, position: 'relative', overflow: 'hidden', marginBottom: 10, paddingVertical: 4, borderRadius: 18, backgroundColor: EDITORIAL_COLORS.paper, borderWidth: 1, borderColor: EDITORIAL_COLORS.line },
  tabScroller: { width: '100%', minHeight: 44, height: 44, flexGrow: 0, flexShrink: 0 },
  tabs: { minWidth: '100%', minHeight: 44, height: 44, flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 7, paddingRight: 32 },
  tabScrollHint: { position: 'absolute', top: 4, right: 4, bottom: 4, width: 28, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: 'rgba(255,254,252,0.96)' },
  hintText: { color: EDITORIAL_COLORS.taupe, fontSize: 23, fontWeight: '900', lineHeight: 24 },
  tab: { height: 38, flexGrow: 0, flexShrink: 0, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 13, borderRadius: 13 },
  label: { fontSize: 12, lineHeight: 20, textAlign: 'center', textAlignVertical: 'center', includeFontPadding: false },
  active: {},
});
