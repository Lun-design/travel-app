import React, { useState } from 'react';
import { useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { TripModuleLayout, type TripModuleContext } from '@/components/TripModuleLayout';
import { UserProfileModal } from '@/components/UserProfileModal';
import { ShareTripModal } from '@/components/ShareTripModal';
import { OfflineSyncBanner } from '@/components/OfflineSyncBanner';
import { EDITORIAL_COLORS } from '@/lib/theme';

function MoreTools({ context }: { context: TripModuleContext }) {
  const router = useRouter();
  const [profileOpen, setProfileOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const data = context.data;

  return <View style={styles.content}>
    <Text style={styles.description}>旅程管理、購物清單、帳號與旅伴設定都集中在這裡。</Text>
    <Pressable accessibilityRole="button" onPress={() => router.navigate('/')} style={styles.item}>
      <View style={styles.icon}><SymbolView name={{ ios: 'house', android: 'home', web: 'home' }} size={23} tintColor={EDITORIAL_COLORS.paper} fallback={<Text style={styles.iconText}>⌂</Text>} /></View>
      <View style={styles.itemCopy}><Text style={styles.itemTitle}>旅程管理</Text><Text style={styles.copy}>建立、加入或切換旅程</Text></View><Text style={styles.chevron}>›</Text>
    </Pressable>
    <Pressable accessibilityRole="button" onPress={() => router.navigate({ pathname: '/shopping', params: { tripId: context.tripId } })} style={styles.item}>
      <View style={styles.icon}><SymbolView name={{ ios: 'bag', android: 'shopping_bag', web: 'shopping_bag' }} size={23} tintColor={EDITORIAL_COLORS.paper} fallback={<Text style={styles.iconText}>購</Text>} /></View>
      <View style={styles.itemCopy}><Text style={styles.itemTitle}>購物清單</Text><Text style={styles.copy}>查看這趟旅程要買的商品</Text></View><Text style={styles.chevron}>›</Text>
    </Pressable>
    <Pressable accessibilityRole="button" onPress={() => setProfileOpen(true)} style={styles.item}>
      <View style={styles.icon}><SymbolView name={{ ios: 'person.crop.circle', android: 'account_circle', web: 'account_circle' }} size={23} tintColor={EDITORIAL_COLORS.paper} fallback={<Text style={styles.iconText}>☺</Text>} /></View>
      <View style={styles.itemCopy}><Text style={styles.itemTitle}>個人資料</Text><Text style={styles.copy}>管理名稱與個人頭像</Text></View><Text style={styles.chevron}>›</Text>
    </Pressable>
    <Pressable accessibilityRole="button" onPress={() => setShareOpen(true)} style={styles.item}>
      <View style={styles.icon}><SymbolView name={{ ios: 'person.2', android: 'group', web: 'group' }} size={23} tintColor={EDITORIAL_COLORS.paper} fallback={<Text style={styles.iconText}>↗</Text>} /></View>
      <View style={styles.itemCopy}><Text style={styles.itemTitle}>共享旅程</Text><Text style={styles.copy}>建立可分享的旅程連結</Text></View><Text style={styles.chevron}>›</Text>
    </Pressable>
    <View style={styles.syncCard}>
      <Text style={styles.itemTitle}>離線與同步</Text>
      <OfflineSyncBanner isOffline={data.isOffline} pendingCount={data.pendingSyncCount} conflicts={data.syncConflicts} syncing={data.syncing} undoPending={data.undoPending} error={data.syncError} onRetry={() => { void data.retrySync(); }} onResolve={(id, resolution) => { void data.trackMutation(() => data.resolveConflict(id, resolution)).catch(() => undefined); }} />
    </View>
    <Text style={styles.footer}>行程日期、提醒與外觀設定可從行程頁右上角的「⋯」開啟。</Text>
    <UserProfileModal visible={profileOpen} profile={data.profile} onClose={() => setProfileOpen(false)} onSaved={(updated) => { data.setProfile(updated); data.setMembers((current) => current.map((member) => member.user_id === updated.id ? { ...member, profile: { ...member.profile, display_name: updated.display_name, full_name: updated.full_name, email: updated.email, avatar_url: updated.avatar_url } } : member)); }} />
    <ShareTripModal visible={shareOpen} tripId={context.tripId} userId={data.userId} onClose={() => setShareOpen(false)} />
  </View>;
}

export default function MoreScreen() {
  return <TripModuleLayout active="more" title="更多功能" eyebrow="TRAVEL JOURNAL">{(context) => <MoreTools context={context} />}</TripModuleLayout>;
}

const styles = StyleSheet.create({
  content: { gap: 12, paddingBottom: 14 },
  description: { color: EDITORIAL_COLORS.taupe, fontSize: 13, lineHeight: 19, paddingHorizontal: 4, paddingVertical: 4 },
  item: { minHeight: 88, flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: 21, borderWidth: 1, borderColor: EDITORIAL_COLORS.line, backgroundColor: EDITORIAL_COLORS.paper, boxShadow: '0px 6px 18px rgba(53,39,27,0.05)' },
  icon: { width: 50, height: 50, alignItems: 'center', justifyContent: 'center', borderRadius: 17, backgroundColor: EDITORIAL_COLORS.charcoal },
  iconText: { fontSize: 20, color: EDITORIAL_COLORS.charcoal },
  itemCopy: { flex: 1 },
  itemTitle: { fontSize: 15, fontWeight: '900', color: EDITORIAL_COLORS.charcoal },
  copy: { fontSize: 11, color: EDITORIAL_COLORS.taupe, marginTop: 3 },
  chevron: { fontSize: 22, color: EDITORIAL_COLORS.taupe },
  syncCard: { gap: 12, marginTop: 4, padding: 18, borderRadius: 22, borderWidth: 1, borderColor: '#D0DCCB', backgroundColor: EDITORIAL_COLORS.sage },
  footer: { color: EDITORIAL_COLORS.taupe, fontSize: 11, lineHeight: 17, paddingHorizontal: 5, paddingTop: 2 },
});
