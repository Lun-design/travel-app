import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Voucher } from '@/lib/vouchers';
import { getVoucherCategoryLabel } from '@/lib/voucher-categories';
import { EDITORIAL_COLORS } from '@/lib/theme';
import { decodeDisplayText } from '@/lib/display-text';

type Props = {
  vouchers: Voucher[];
  onOpenVoucher: (voucher: Voucher) => void;
  onOpenAll: () => void;
};

export function TripTravelInfoCards({ vouchers, onOpenVoucher, onOpenAll }: Props) {
  const current = vouchers.filter((voucher) => voucher.trip_id);
  const flight = current.filter((voucher) => getVoucherCategoryLabel(voucher.category, voucher.title).value === 'flight');
  const hotel = current.filter((voucher) => getVoucherCategoryLabel(voucher.category, voucher.title).value === 'hotel');
  const reference = current.filter((voucher) => !['flight', 'hotel'].includes(getVoucherCategoryLabel(voucher.category, voucher.title).value));

  return <View style={styles.container}>
    <View style={styles.sectionHeading}>
      <Text style={styles.eyebrow}>旅行資訊</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="管理全部預約與參考資料" onPress={onOpenAll} style={styles.manageButton}>
        <Text style={styles.manageText}>查看全部　›</Text>
      </Pressable>
    </View>
    <TravelSection icon="✈" title="航班資訊" subtitle="機票、航班憑證與預約資料" vouchers={flight} empty="尚未新增航班資料" onOpenVoucher={onOpenVoucher} onOpenAll={onOpenAll} />
    <TravelSection icon="▰" title="住宿資訊" subtitle="住宿憑證、預約編號與入住日期" vouchers={hotel} empty="尚未新增住宿資料" onOpenVoucher={onOpenVoucher} onOpenAll={onOpenAll} />
    <TravelSection icon="▤" title="參考資料" subtitle="門票、交通票券及其他旅行文件" vouchers={reference} empty="尚未新增參考資料" onOpenVoucher={onOpenVoucher} onOpenAll={onOpenAll} />
  </View>;
}

function TravelSection({ icon, title, subtitle, vouchers, empty, onOpenVoucher, onOpenAll }: {
  icon: string; title: string; subtitle: string; vouchers: Voucher[]; empty: string;
  onOpenVoucher: (voucher: Voucher) => void; onOpenAll: () => void;
}) {
  return <View style={styles.card}>
    <View style={styles.cardHeading}>
      <View style={styles.iconBox}><Text style={styles.icon}>{icon}</Text></View>
      <View style={styles.headingCopy}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.subtitle}>{subtitle}</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={`新增${title}`} onPress={onOpenAll} style={styles.addButton}>
        <Text style={styles.addText}>＋ 新增</Text>
      </Pressable>
    </View>
    {vouchers.length ? <View style={styles.rows}>
      {vouchers.slice(0, 3).map((voucher) => <Pressable key={voucher.id} accessibilityRole="button" accessibilityLabel={`查看${title}：${voucher.title}`} onPress={() => onOpenVoucher(voucher)} style={styles.row}>
        <View style={styles.fileBadge}><Text style={styles.fileBadgeText}>{voucher.file_type === 'pdf' ? 'PDF' : '圖片'}</Text></View>
        <View style={styles.rowCopy}>
          <Text numberOfLines={1} style={styles.name}>{decodeDisplayText(voucher.title)}</Text>
          <Text numberOfLines={1} style={styles.meta}>{voucher.usage_at ? `使用日期　${voucher.usage_at.replace('T', ' ').slice(0, 16)}` : decodeDisplayText(voucher.notes).trim() || '尚未填寫日期或備註'}</Text>
          {voucher.reservation_number?.trim() ? <Text numberOfLines={1} style={styles.meta}>預約編號　{decodeDisplayText(voucher.reservation_number)}</Text> : null}
        </View>
        <Text style={styles.chevron}>›</Text>
      </Pressable>)}
      {vouchers.length > 3 ? <Pressable accessibilityRole="button" onPress={onOpenAll} style={styles.moreRow}><Text style={styles.moreText}>另外還有 {vouchers.length - 3} 筆　查看全部 ›</Text></Pressable> : null}
    </View> : <Pressable accessibilityRole="button" onPress={onOpenAll} style={styles.emptyRow}><Text style={styles.emptyText}>{empty}</Text><Text style={styles.addText}>前往新增　›</Text></Pressable>}
  </View>;
}

const styles = StyleSheet.create({
  container: { gap: 10, marginTop: 12, marginBottom: 12 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 3 },
  eyebrow: { color: EDITORIAL_COLORS.taupe, fontSize: 12, fontWeight: '800', letterSpacing: 1.2 },
  manageButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
  manageText: { color: EDITORIAL_COLORS.terracotta, fontSize: 13, fontWeight: '800' },
  card: { backgroundColor: EDITORIAL_COLORS.paper, borderWidth: 1, borderColor: EDITORIAL_COLORS.line, borderRadius: 19, padding: 14, gap: 12, shadowColor: '#000', shadowOpacity: 0.035, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 1 },
  cardHeading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconBox: { width: 42, height: 42, borderRadius: 13, backgroundColor: EDITORIAL_COLORS.charcoal, alignItems: 'center', justifyContent: 'center' },
  icon: { color: EDITORIAL_COLORS.paper, fontSize: 21 },
  headingCopy: { flex: 1, minWidth: 0 },
  title: { color: EDITORIAL_COLORS.charcoal, fontSize: 17, fontWeight: '900' },
  subtitle: { color: EDITORIAL_COLORS.taupe, fontSize: 11, marginTop: 2 },
  addButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 12, backgroundColor: EDITORIAL_COLORS.sand },
  addText: { color: EDITORIAL_COLORS.terracotta, fontSize: 12, fontWeight: '800' },
  rows: { borderTopWidth: 1, borderTopColor: EDITORIAL_COLORS.line },
  row: { minHeight: 70, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: EDITORIAL_COLORS.line },
  fileBadge: { width: 48, height: 48, borderRadius: 12, backgroundColor: EDITORIAL_COLORS.sand, alignItems: 'center', justifyContent: 'center' },
  fileBadgeText: { color: EDITORIAL_COLORS.terracotta, fontSize: 10, fontWeight: '900' },
  rowCopy: { flex: 1, minWidth: 0, gap: 3 },
  name: { color: EDITORIAL_COLORS.charcoal, fontSize: 14, fontWeight: '800' },
  meta: { color: EDITORIAL_COLORS.taupe, fontSize: 11 },
  chevron: { color: EDITORIAL_COLORS.taupe, fontSize: 24, paddingHorizontal: 3 },
  moreRow: { minHeight: 40, justifyContent: 'center', alignItems: 'flex-end', paddingTop: 4 },
  moreText: { color: EDITORIAL_COLORS.terracotta, fontSize: 12, fontWeight: '800' },
  emptyRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: EDITORIAL_COLORS.line, paddingTop: 8 },
  emptyText: { color: EDITORIAL_COLORS.taupe, fontSize: 12 },
});
