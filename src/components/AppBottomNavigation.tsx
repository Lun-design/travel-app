import { SymbolView } from 'expo-symbols';
import { useRouter } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EDITORIAL_COLORS } from '@/lib/theme';

export type AppDestination = 'home' | 'trip' | 'guide' | 'shopping' | 'journal' | 'preparation' | 'more';
const DESTINATIONS = [
  { key: 'home', label: '首頁', ios: 'house', material: 'home', route: '/' },
  { key: 'trip', label: '行程', ios: 'calendar', material: 'calendar_month', route: '/trips/[id]' },
  { key: 'guide', label: '攻略', ios: 'book.closed', material: 'menu_book', route: '/guide' },
  { key: 'shopping', label: '購物', ios: 'bag', material: 'shopping_bag', route: '/shopping' },
  { key: 'journal', label: '記帳', ios: 'wallet.pass', material: 'account_balance_wallet', route: '/journal' },
  { key: 'preparation', label: '準備', ios: 'checklist', material: 'checklist', route: '/preparation' },
  { key: 'more', label: '更多', ios: 'ellipsis', material: 'more_horiz', route: '/more' },
] as const;

export function AppBottomNavigation({ active, tripId }: { active: AppDestination; tripId?: string | null }) {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const compact = width < 400;
  const insets = useSafeAreaInsets();
  function navigate(destination: typeof DESTINATIONS[number]) {
    if (destination.key === active) return;
    if (destination.key === 'home') { router.navigate('/'); return; }
    if (destination.key === 'more') { router.navigate('/more'); return; }
    if (destination.key === 'trip') {
      if (tripId) router.navigate({ pathname: '/trips/[id]', params: { id: tripId } });
      else router.navigate('/');
      return;
    }
    router.navigate({ pathname: destination.route as '/guide' | '/shopping' | '/journal' | '/preparation', params: tripId ? { tripId } : {} });
  }
  return <View style={[styles.position, { bottom: Math.max(insets.bottom, 8) + 7 }]}>
    <View accessibilityRole="tablist" accessibilityLabel="主要導覽" style={styles.bar}>
      {DESTINATIONS.map((destination) => {
        const selected = destination.key === active;
        return <Pressable key={destination.key} accessibilityRole="tab" accessibilityLabel={destination.label} accessibilityState={{ selected }} onPress={() => navigate(destination)} style={({ pressed }) => [styles.tab, selected && styles.selectedTab, pressed && styles.pressed]}>
          <SymbolView name={{ ios: destination.ios, android: destination.material, web: destination.material }} size={compact ? 18 : 20} tintColor={selected ? EDITORIAL_COLORS.paper : EDITORIAL_COLORS.charcoal} fallback={<Text style={[styles.fallbackIcon, selected && styles.selectedText]}>{destination.label.slice(0, 1)}</Text>} />
          <Text numberOfLines={1} style={[styles.label, compact && styles.compactLabel, selected && styles.selectedText]}>{destination.label}</Text>
        </Pressable>;
      })}
    </View>
  </View>;
}
const styles = StyleSheet.create({
  position: { position: 'absolute', left: 8, right: 8, zIndex: 100, alignItems: 'center' },
  bar: { width: '100%', maxWidth: 800, minHeight: 72, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingHorizontal: 7, paddingVertical: 7, borderRadius: 24, borderWidth: 1, borderColor: '#E7E0D7', backgroundColor: 'rgba(255,253,248,0.98)', boxShadow: '0px 8px 24px rgba(53,39,27,0.16)' },
  tab: { flex: 1, minWidth: 0, minHeight: 56, alignItems: 'center', justifyContent: 'center', gap: 3, borderRadius: 17, paddingHorizontal: 1 },
  compactTab: { minHeight: 52, borderRadius: 15 },
  selectedTab: { backgroundColor: EDITORIAL_COLORS.charcoal, maxWidth: 82, flexGrow: 1.18 },
  fallbackIcon: { fontSize: 18, lineHeight: 22, fontWeight: '700', color: EDITORIAL_COLORS.charcoal },
  label: { color: EDITORIAL_COLORS.charcoal, fontSize: 10, lineHeight: 14, fontWeight: '700' },
  compactLabel: { fontSize: 9, lineHeight: 12 },
  selectedText: { color: EDITORIAL_COLORS.paper },
  pressed: { opacity: 0.76 },
});

