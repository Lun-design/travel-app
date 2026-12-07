import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { Stack, type ErrorBoundaryProps } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, Text, View, useColorScheme } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthGate } from '@/components/AuthGate';
import { EDITORIAL_COLORS } from '@/lib/theme';

export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return (
    <View style={styles.errorRoot}>
      <Text style={styles.errorEyebrow}>TRAVEL JOURNAL</Text>
      <Text style={styles.errorTitle}>頁面載入時發生錯誤</Text>
      <Text accessibilityRole="alert" selectable style={styles.errorMessage}>
        {error.message || '請稍後再試。'}
      </Text>
      <Pressable accessibilityRole="button" onPress={() => void retry()} style={styles.retryButton}>
        <Text style={styles.retryText}>重新載入</Text>
      </Pressable>
    </View>
  );
}

export default function RootLayout() {
  const scheme = useColorScheme();
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider value={scheme === 'dark' ? DarkTheme : DefaultTheme}>
          <AuthGate>
            <Stack screenOptions={{ headerShown: false }} />
          </AuthGate>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  errorRoot: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24, backgroundColor: EDITORIAL_COLORS.oat },
  errorEyebrow: { color: EDITORIAL_COLORS.taupe, fontSize: 10, letterSpacing: 1.5, fontWeight: '800' },
  errorTitle: { color: EDITORIAL_COLORS.charcoal, fontSize: 22, fontWeight: '900', textAlign: 'center' },
  errorMessage: { maxWidth: 560, color: EDITORIAL_COLORS.taupe, fontSize: 13, lineHeight: 20, textAlign: 'center' },
  retryButton: { minHeight: 44, minWidth: 120, alignItems: 'center', justifyContent: 'center', marginTop: 6, paddingHorizontal: 16, borderRadius: 12, backgroundColor: EDITORIAL_COLORS.terracotta },
  retryText: { color: EDITORIAL_COLORS.paper, fontWeight: '800' },
});
