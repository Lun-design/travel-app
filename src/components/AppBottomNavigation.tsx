import { SymbolView } from 'expo-symbols';
import { useRouter } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EDITORIAL_COLORS } from '@/lib/theme';

export type AppDestination = 'home' | 'trip' | 'guide' | 'shopping' | 'journal' | 'preparation' | 'more';
const DESTINATIONS = [
  { key: 'home', label: '\u9996\u9801', ios: 'house', material: 'home', route: '/' },
  { key: 'trip', label: '\u884c\u7a0b', ios: 'calendar', material: 'calendar_month', route: '/trips/[id]' },
  { key: 'guide', label: '\u653b\u7565', ios: 'book.closed', material: 'menu_book', route: '/guide' },
  { key: 'shopping', label: '\u8cfc\u7269', ios: 'bag', material: 'shopping_bag', route: '/shopping' },
  { key: 'journal', label: '\u8a18\u5e33', ios: 'wallet.pass', material: 'account_balance_wallet', route: '/journal' },
  { key: 'preparation', label: '\u6e96\u5099', ios: 'checklist', material: 'checklist', route: '/preparation' },
  { key: 'more', label: '\u66f4\u591a', ios: 'ellipsis', material: 'more_horiz', route: '/more' },
] as const;

export function AppBottomNavigation({ active, tripId }: { active: AppDestination; tripId?: string | null }) {
  const router = useRouter();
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
    <View accessibilityRole="tablist" accessibilityLabel="\u4e3b\u8981\u5c0e\u89bd" style={styles.bar}>
      {DESTINATIONS.map((destination) => {
        const selected = destination.key === active;
        return <Pressable key={destination.key} accessibilityRole="tab" accessibilityLabel={destination.label} accessibilityState={{ selected }} onPress={() => navigate(destination)} style={({ pressed }) => [styles.tab, selected && styles.selectedTab, pressed && styles.pressed]}>
          <SymbolView name={{ ios: destination.ios, android: destination.material, web: destination.material }} size={20} tintColor={selected ? EDITORIAL_COLORS.paper : EDITORIAL_COLORS.charcoal} fallback={<Text style={[styles.fallbackIcon, selected && styles.selectedText]}>{destination.label.slice(0, 1)}</Text>} />
          <Text numberOfLines={1} style={[styles.label, selected && styles.selectedText]}>{destination.label}</Text>
        </Pressable>;
      })}
    </View>
  </View>;
}
const styles = StyleSheet.create({
  position: { position: 'absolute', left: 8, right: 8, zIndex: 100, alignItems: 'center' },
  bar: { width: '100%', maxWidth: 760, minHeight: 66, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingHorizontal: 4, paddingVertical: 6, borderRadius: 22, borderWidth: 1, borderColor: '#E7E0D7', backgroundColor: 'rgba(255,253,248,0.97)', boxShadow: '0px 5px 18px rgba(53,39,27,0.14)' },
  tab: { flex: 1, minWidth: 0, minHeight: 52, alignItems: 'center', justifyContent: 'center', gap: 2, borderRadius: 16, paddingHorizontal: 1 },
  selectedTab: { backgroundColor: EDITORIAL_COLORS.terracotta, maxWidth: 72, flexGrow: 1.2 },
  fallbackIcon: { fontSize: 18, lineHeight: 22, fontWeight: '700', color: EDITORIAL_COLORS.charcoal },
  label: { color: EDITORIAL_COLORS.charcoal, fontSize: 10, lineHeight: 15, fontWeight: '600' },
  selectedText: { color: EDITORIAL_COLORS.paper },
  pressed: { opacity: 0.76 },
});

