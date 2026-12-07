import { useRouter, type ErrorBoundaryProps } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { EDITORIAL_COLORS } from '@/lib/theme';

export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const router = useRouter();
  return <View style={styles.root}>
    <Text style={styles.eyebrow}>TRAVEL JOURNAL</Text>
    <Text style={styles.title}>這個頁面暫時無法開啟</Text>
    <Text accessibilityRole="alert" selectable style={styles.message}>{error.message || '發生未預期的錯誤。'}</Text>
    <View style={styles.actions}>
      <Pressable accessibilityRole="button" onPress={retry} style={styles.primary}><Text style={styles.primaryText}>重試</Text></Pressable>
      <Pressable accessibilityRole="button" onPress={() => router.replace('/')} style={styles.secondary}><Text style={styles.secondaryText}>回首頁</Text></Pressable>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24, backgroundColor: EDITORIAL_COLORS.oat },
  eyebrow: { color: EDITORIAL_COLORS.taupe, fontSize: 10, letterSpacing: 1.5, fontWeight: '800' },
  title: { color: EDITORIAL_COLORS.charcoal, fontSize: 22, fontWeight: '900', textAlign: 'center' },
  message: { maxWidth: 560, color: EDITORIAL_COLORS.taupe, fontSize: 13, lineHeight: 20, textAlign: 'center' },
  actions: { flexDirection: 'row', gap: 10, marginTop: 6 },
  primary: { minHeight: 44, minWidth: 100, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, borderRadius: 12, backgroundColor: EDITORIAL_COLORS.terracotta },
  primaryText: { color: EDITORIAL_COLORS.paper, fontWeight: '800' },
  secondary: { minHeight: 44, minWidth: 100, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, borderWidth: 1, borderColor: EDITORIAL_COLORS.line, borderRadius: 12, backgroundColor: EDITORIAL_COLORS.paper },
  secondaryText: { color: EDITORIAL_COLORS.charcoal, fontWeight: '800' },
});
