import React from 'react';
import { SymbolView } from 'expo-symbols';
import { StyleSheet, Text, View, useColorScheme, useWindowDimensions } from 'react-native';
import { formatMetricDuration, type TimelineMetrics } from '@/lib/timeline-metrics';
import { EDITORIAL_COLORS, getThemeForMode, type ThemeMode } from '@/lib/theme';

export function DashboardMetricsBar({ metrics, totalEstimatedCost, themeMode = 'system', action, dense = false }: { metrics: TimelineMetrics; totalEstimatedCost?: number; themeMode?: ThemeMode; action?: React.ReactNode; dense?: boolean }) {
  const theme = getThemeForMode(themeMode, useColorScheme());
  const { width } = useWindowDimensions();
  const compact = width < 480;
  const summary = <>
    <Metric singleLine={dense} icon="place" label={`${metrics.spotCount} 個景點`} theme={theme} />
    {metrics.transportMinutes > 0 ? <Metric singleLine={dense} icon="transport" label={`交通 ${formatMetricDuration(metrics.transportMinutes)}`} theme={theme} /> : null}
    {metrics.estimatedCost > 0 || (totalEstimatedCost ?? 0) > 0 ? <Metric singleLine={dense} icon="cost" label={totalEstimatedCost != null && totalEstimatedCost !== metrics.estimatedCost ? `本日 NT$${metrics.estimatedCost.toLocaleString('zh-TW', { maximumFractionDigits: 2 })} · 全程 NT$${totalEstimatedCost.toLocaleString('zh-TW', { maximumFractionDigits: 2 })}` : `預估 NT$${metrics.estimatedCost.toLocaleString('zh-TW', { maximumFractionDigits: 2 })}`} theme={theme} /> : null}
    {action ? <View style={[styles.action, compact && styles.actionCompact]}>{action}</View> : null}
  </>;
  return dense ? <View accessibilityLabel="當天行程摘要" style={[styles.container, styles.denseContainer]}>{summary}</View>
    : <View accessibilityLabel="當天行程摘要" style={[styles.container, compact && styles.containerCompact]}>{summary}</View>;
}

const METRIC_ICONS = {
  place: { ios: 'mappin.and.ellipse', android: 'place', web: 'place' },
  transport: { ios: 'car.fill', android: 'directions_car', web: 'directions_car' },
  cost: { ios: 'creditcard.fill', android: 'payments', web: 'payments' },
} as const;

function Metric({ icon, label, theme, singleLine = false }: { icon: keyof typeof METRIC_ICONS; label: string; theme: ReturnType<typeof getThemeForMode>; singleLine?: boolean }) {
  return <View style={[styles.metric, singleLine && styles.singleLine, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}><SymbolView name={METRIC_ICONS[icon]} size={16} tintColor={theme.colors.primary} fallback={<Text style={[styles.icon, { color: theme.colors.primary }]}>•</Text>} /><Text numberOfLines={singleLine ? 1 : undefined} style={[styles.label, singleLine && styles.singleLine, { color: theme.colors.text }]}>{label}</Text></View>;
}

const styles = StyleSheet.create({
  container: { width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', flexWrap: 'wrap', gap: 8, paddingHorizontal: 0, paddingVertical: 2, marginBottom: 6 },
  containerCompact: { gap: 7, paddingVertical: 4 },
  denseContainer: { flexWrap: 'wrap', width: '100%', marginBottom: 8, alignItems: 'center', gap: 7, paddingHorizontal: 0 },
  singleLine: { flexShrink: 0 },
  metric: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 40, paddingHorizontal: 13, borderRadius: 999, borderWidth: 1, minWidth: 0, flexShrink: 1 },
  icon: { fontSize: 15 },
  label: { fontSize: 12, fontWeight: '800', flexShrink: 1 },
  action: { marginLeft: 'auto', flexShrink: 0 },
  actionCompact: { marginLeft: 'auto' },
});
