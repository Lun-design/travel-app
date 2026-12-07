import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, LayoutAnimation, Platform, Pressable, ScrollView, StyleSheet, Text, UIManager, useColorScheme, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getDefaultMapOpen, getTripDetailLayout } from '@/lib/trip-detail-layout';
import { EDITORIAL_COLORS, getThemeForMode, type ThemeMode } from '@/lib/theme';
import { getTripJournalPalette } from '@/lib/trip-journal';
import { isFullySynced } from '@/lib/undo-sync';
import { TripAddButton } from '@/components/trip-detail/TripAddButton';
import { loadThemeMode, saveThemeMode } from '@/lib/theme-preference';
import { tripDayNumbers } from '@/lib/trip-dates';
import { saveItineraryItemAndRefresh, sortItineraryItemsByPosition, sortItineraryItemsByStartTime, type ItineraryItem } from '@/lib/itinerary';
import { importTripItems, clearTripItems } from '@/lib/itinerary-import-api';
import type { ImportMode } from '@/lib/itinerary-import-service';
import { listTrips } from '@/lib/trips';
import { switchToBackupPlan } from '@/lib/alternate-plans';
import type { Voucher } from '@/lib/vouchers';
import { DayTabs } from '@/components/DayTabs';
import { ExpenseModal } from '@/components/ExpenseModal';
import { InviteTripModal } from '@/components/InviteTripModal';
import { ItineraryItemModal } from '@/components/ItineraryItemModal';
import { OfflineSyncBanner } from '@/components/OfflineSyncBanner';
import { PackingPanel } from '@/components/PackingPanel';
import { PuppyMascot } from '@/components/PuppyMascot';
import { SkeletonCard } from '@/components/SkeletonCard';
import { TimelinePanel } from '@/components/trip-detail/TimelinePanel';
import { TripDetailHeader } from '@/components/trip-detail/TripDetailHeader';
import type { TripDetailTab } from '@/components/trip-detail/TripDetailTabs';
import { ExpensesPanel } from '@/components/trip-detail/ExpensesPanel';
import { VoucherPreviewModal } from '@/components/VoucherPreviewModal';
import { VouchersPanel } from '@/components/VouchersPanel';
import { TripPlacesPanel } from '@/components/TripPlacesPanel';
import { TripSettingsModal } from '@/components/TripSettingsModal';
import { UserProfileModal } from '@/components/UserProfileModal';
import { ShareTripModal } from '@/components/ShareTripModal';
import { ItineraryImportModal, type ImportResult, type ImportTripOption } from '@/components/ItineraryImportModal';
import { mapDraftToTargetTrip, type ImportedItineraryPayload, type ImportedTripDraft } from '@/lib/itinerary-import';
import { useTripDetailData } from '@/hooks/useTripDetailData';
import { ActiveTripContext } from '@/contexts/ActiveTripContext';
import { createReminderScheduler, getNotificationPermission, loadReminderPreference, registerNotificationServiceWorker, requestNotificationPermission, saveReminderPreference, showReminderNotification, type NotificationPermissionState } from '@/lib/notifications';
import { preserveItineraryTimes } from '@/lib/route-optimization';
import { updateItineraryItemImage } from '@/lib/itinerary-api';
import { UndoToast } from '@/components/UndoToast';
import { TripSearchModal } from '@/components/TripSearchModal';
import { TripInfoShortcuts } from '@/components/trip-detail/TripInfoShortcuts';
import { TripGettingStarted } from '@/components/trip-detail/TripGettingStarted';
import { getTripSearchDestination, type TripSearchResult } from '@/lib/trip-search';
import { positionNewItineraryItem } from '@/lib/itinerary-create';
import { AppBottomNavigation } from '@/components/AppBottomNavigation';
import { getVoucherCategoryLabel } from '@/lib/voucher-categories';

export default function TripDetailScreen() {
  const scrollAfterSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const tripId = Array.isArray(id) ? id[0] : id;
  const insets = useSafeAreaInsets();
  const systemScheme = useColorScheme();
  const [themeMode, setThemeMode] = useState<ThemeMode>('system');
  const theme = getThemeForMode(themeMode, systemScheme);
  const layout = getTripDetailLayout(width);
  const headerMascotSize = width >= 1100 ? 150 : width >= 800 ? 125 : width >= 600 ? 96 : 72;
  const data = useTripDetailData(tripId);

  useEffect(() => () => {
    if (scrollAfterSaveTimer.current) clearTimeout(scrollAfterSaveTimer.current);
  }, []);
  const [day, setDay] = useState(1);
  const [tab, setTab] = useState<TripDetailTab>('timeline');
  const [searchVisible, setSearchVisible] = useState(false);
  const [searchTarget, setSearchTarget] = useState<TripSearchResult | null>(null);
  const [focusedExpenseId, setFocusedExpenseId] = useState<string | null>(null);
  const [expenseFocusRequest, setExpenseFocusRequest] = useState(0);
  const [focusedPlaceId, setFocusedPlaceId] = useState<string | null>(null);
  const [isMapOpen, setIsMapOpen] = useState(() => getDefaultMapOpen(width));
  const [isMapLoading, setIsMapLoading] = useState(false);
  const [isDayTransitioning, setIsDayTransitioning] = useState(false);
  const [focusedItemId, setFocusedItemId] = useState<string | null>(null);
  const [previewVoucher, setPreviewVoucher] = useState<Voucher | null>(null);
  const [itemModal, setItemModal] = useState(false);
  const [expenseModal, setExpenseModal] = useState(false);
  const [editingItem, setEditingItem] = useState<ItineraryItem | null>(null);
  const [insertPosition, setInsertPosition] = useState<number | null>(null);
  const [editingExpense, setEditingExpense] = useState<any>(null);
  const [inviteVisible, setInviteVisible] = useState(false);
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [profileVisible, setProfileVisible] = useState(false);
  const [shareVisible, setShareVisible] = useState(false);
  const [importVisible, setImportVisible] = useState(false);
  const [importAction, setImportAction] = useState<'import' | 'clear'>('import');
  const [importTrips, setImportTrips] = useState<ImportTripOption[]>([]);
  const [remindersEnabled, setRemindersEnabled] = useState(false);
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermissionState>(() => getNotificationPermission());
  const [refreshKey, setRefreshKey] = useState(0);
  const [undoNotice, setUndoNotice] = useState('');
  useEffect(() => {
    if (!undoNotice) return;
    const timer = setTimeout(() => setUndoNotice(''), 2500);
    return () => clearTimeout(timer);
  }, [undoNotice]);
  const timelineScrollRef = useRef<ScrollView>(null);
  const pendingSavedItemRef = useRef<ItineraryItem | null>(null);
  const pendingMoveRef = useRef<{ id: string; sourceDay: number; targetDay: number } | null>(null);
  useEffect(() => {
    const move = pendingMoveRef.current;
    if (!data.syncError || data.undoPending || !move || day !== move.targetDay) return;
    if (data.items.find((item) => item.id === move.id)?.day_number === move.sourceDay) setDay(move.sourceDay);
  }, [data.syncError, data.undoPending, data.items, day]);
  const reminderItemsRef = useRef<ItineraryItem[]>(data.items);
  const days = useMemo(() => data.trip ? tripDayNumbers(data.trip.start_date, data.trip.end_date) : [1], [data.trip]);
  const visibleItems = useMemo(() => sortItineraryItemsByPosition(data.items.filter((item) => item.day_number === day && !item.is_backup)), [data.items, day]);
  useEffect(() => {
    if (!searchTarget || searchVisible || isDayTransitioning) return;
    const target = searchTarget;
    const timer = setTimeout(() => {
      const prefix = target.kind === 'item' ? 'itinerary-item' : target.kind;
      if (Platform.OS === 'web' && typeof document !== 'undefined') document.getElementById(prefix + '-' + target.id)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      else if (target.kind === 'item') {
        const index = visibleItems.findIndex((item) => item.id === target.id);
        if (index >= 0) timelineScrollRef.current?.scrollTo({ y: index * 160, animated: true });
      }
      setSearchTarget(null);
    }, 0);
    return () => clearTimeout(timer);
  }, [searchTarget, searchVisible, isDayTransitioning, tab, visibleItems]);

  function selectSearchResult(result: TripSearchResult) {
    if (!data.trip) return;
    const target = getTripSearchDestination({ tripId: data.trip.id, items: data.items, vouchers: data.vouchers, expenses: data.expenses, places: data.places }, result);
    if (!target) { setUndoNotice('此內容已變更或刪除，請重新搜尋。'); return; }
    setSearchVisible(false);
    if (target.tab === 'documents') { setPreviewVoucher(target.voucher); return; }
    setTab(target.tab);
    if (target.tab === 'timeline') {
      handleDayChange(target.day); setFocusedItemId(target.id);
      if (target.previewBackup) { setEditingItem(data.items.find((item) => item.id === target.id) ?? null); setInsertPosition(null); setItemModal(true); }
    }
    else if (target.tab === 'expenses') router.push({ pathname: '/journal', params: { tripId: trip.id } });
    else router.push({ pathname: '/guide', params: { tripId: trip.id } });
  }

  useEffect(() => { void loadThemeMode().then(setThemeMode); }, []);
  useEffect(() => { reminderItemsRef.current = data.items; }, [data.items]);
  useEffect(() => {
    if (!tripId) return;
    setRemindersEnabled(loadReminderPreference(tripId));
    setNotificationPermission(getNotificationPermission());
  }, [tripId]);
  useEffect(() => {
    if (!importVisible || !tripId) return;
    let active = true;
    void listTrips().then((trips) => {
      if (active) setImportTrips(trips);
    }).catch(() => {
      if (active && data.trip) setImportTrips([{ id: data.trip.id, title: data.trip.title, start_date: data.trip.start_date, end_date: data.trip.end_date }]);
    });
    return () => { active = false; };
  }, [data.trip, importVisible, tripId]);
  useEffect(() => { if (Platform.OS === 'android') UIManager.setLayoutAnimationEnabledExperimental?.(true); }, []);
  useEffect(() => { if (!isDayTransitioning) return; const timer = setTimeout(() => setIsDayTransitioning(false), 180); return () => clearTimeout(timer); }, [isDayTransitioning]);
  useEffect(() => { if (!isMapOpen) { setIsMapLoading(false); return; } const timer = setTimeout(() => setIsMapLoading(false), 220); return () => clearTimeout(timer); }, [isMapOpen]);
  useEffect(() => {
    if (!remindersEnabled || !data.trip) return;
    return createReminderScheduler({
      items: reminderItemsRef.current,
      getItems: () => reminderItemsRef.current,
      tripStartDate: data.trip.start_date,
      onReminder: (reminder) => { void showReminderNotification(reminder); },
    });
  }, [data.trip, remindersEnabled]);

  function animateLayout() { LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut); }
  function handleDayChange(nextDay: number) { if (nextDay === day) return; animateLayout(); setDay(nextDay); setFocusedItemId(null); setIsDayTransitioning(true); }
  function toggleMap() { animateLayout(); setIsMapLoading(true); setIsMapOpen((current) => !current); }
  function changeThemeMode(mode: ThemeMode) { setThemeMode(mode); void saveThemeMode(mode); }
  async function toggleReminders(enabled: boolean) {
    if (!tripId) return;
    if (!enabled) { setRemindersEnabled(false); saveReminderPreference(tripId, false); return; }
    const permission = await requestNotificationPermission();
    setNotificationPermission(permission);
    if (permission !== 'granted') {
      Alert.alert('通知提醒未開啟', permission === 'unsupported' ? '目前瀏覽器不支援通知。' : '請在瀏覽器設定中允許通知後再試。');
      return;
    }
    const registration = await registerNotificationServiceWorker();
    if (!registration) {
      Alert.alert('提醒服務未就緒', '無法啟用 Service Worker，請重新載入頁面後再試。');
      return;
    }
    setRemindersEnabled(true);
    saveReminderPreference(tripId, true);
  }
  function handleMapMarkerPress(itemId: string) {
    setFocusedItemId(itemId);
    const index = visibleItems.findIndex((item) => item.id === itemId);
    if (index < 0) return;
    if (Platform.OS === 'web' && typeof document !== 'undefined') { document.getElementById(`itinerary-item-${itemId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    timelineScrollRef.current?.scrollTo({ y: index * 160, animated: true });
  }
  async function saveItem(input: Parameters<typeof data.saveItem>[0], keepOpen = false) {
    const positionedInput = positionNewItineraryItem(input, data.items);
    const saved = await saveItineraryItemAndRefresh({
      save: () => data.saveItem(positionedInput),
      apply: (savedItem) => data.setItems((prevItems) => {
        const updated = prevItems.some((entry) => entry.id === savedItem.id)
          ? prevItems.map((entry) => entry.id === savedItem.id ? savedItem : entry)
          : [...prevItems, savedItem];
        const updatedItems = [...sortItineraryItemsByStartTime(updated)];
        return updatedItems;
      }),
      refresh: data.reload,
    });
    pendingSavedItemRef.current = saved;
    // A fast/replicated read can briefly return the pre-save collection. Reconcile
    // once more after reload so the confirmed server response cannot disappear.
    data.setItems((currentItems) => {
      const reconciled = currentItems.some((entry) => entry.id === saved.id)
        ? currentItems.map((entry) => entry.id === saved.id ? saved : entry)
        : [...currentItems, saved];
      const reconciledItems = [...sortItineraryItemsByStartTime(reconciled)];
      return reconciledItems;
    });
    setRefreshKey((current) => current + 1);
    setDay(saved.day_number);
    if (keepOpen) return;
    setItemModal(false);
    if (scrollAfterSaveTimer.current) clearTimeout(scrollAfterSaveTimer.current);
    scrollAfterSaveTimer.current = setTimeout(() => {
      scrollAfterSaveTimer.current = null;
      if (Platform.OS === 'web' && typeof document !== 'undefined') document.getElementById(`itinerary-item-${saved.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 0);
  }
  async function refreshAfterItemSave() {
    await data.reload().catch(() => undefined);
    const saved = pendingSavedItemRef.current;
    if (saved) {
      data.setItems((currentItems) => {
        const reconciled = currentItems.some((entry) => entry.id === saved.id)
          ? currentItems.map((entry) => entry.id === saved.id ? saved : entry)
          : [...currentItems, saved];
        const reconciledItems = [...sortItineraryItemsByStartTime(reconciled)];
        return reconciledItems;
      });
      pendingSavedItemRef.current = null;
    }
    setRefreshKey((current) => current + 1);
  }
  async function applyRouteOptimization(optimizedItems: ItineraryItem[]) {
    if (!tripId) throw new Error('找不到行程 ID。');
    const previousItems = data.items;
    // Route optimization changes order only. Keep persisted times intact;
    // explicit time shifting is handled by the separate schedule action.
    const orderOnlyItems = preserveItineraryTimes(previousItems, optimizedItems);
    try {
      // Persist only positions through the atomic order RPC. This avoids
      // rewriting start_time, notes, coordinates, or any other item fields.
      await data.reorderItems(orderOnlyItems.map((item, position) => ({ id: item.id, position })));
      // The data hook keeps the order in an undo preview until it is persisted.
      setRefreshKey((current) => current + 1);
      setDay(orderOnlyItems[0]?.day_number ?? day);
    } catch (error) {
      throw error;
    }
  }
  async function moveItemToDay(item: ItineraryItem, targetDay: number) {
    if (!tripId || !days.includes(targetDay) || targetDay === item.day_number) throw new Error('請選擇有效的其他行程日。');
    await data.moveItemToDay(item, targetDay);
    pendingMoveRef.current = { id: item.id, sourceDay: item.day_number, targetDay };
    setRefreshKey((current) => current + 1);
    setDay(targetDay);
  }
  async function deleteItem(item: ItineraryItem) {
    try { await data.removeItem(item.id); }
    catch (cause) { Alert.alert('刪除景點失敗', cause instanceof Error ? cause.message : '請查看同步狀態並重試。'); }
  }
  async function updateItemImage(item: ItineraryItem, imageUrl: string | null) {
    const previousUrl = item.preview_url ?? null;
    data.setItems((currentItems) => currentItems.map((currentItem) => currentItem.id === item.id
      ? { ...currentItem, preview_url: imageUrl }
      : currentItem));
    try {
      await data.trackMutation(() => updateItineraryItemImage(item.id, imageUrl, { offlineScope: data.offlineScope }));
    } catch (error: any) {
      data.setItems((currentItems) => currentItems.map((currentItem) => currentItem.id === item.id
        ? { ...currentItem, preview_url: previousUrl }
        : currentItem));
      Alert.alert('照片更新失敗', error?.message ?? '照片無法儲存，請稍後再試。');
      throw error;
    }
    try {
      await data.reload();
    } catch (error) {
      // The update is already persisted (or queued offline); keep the
      // optimistic URL visible if the follow-up read is temporarily offline.
      console.error('[TripDetail] image reload failed; retaining saved URL', error);
    }
    // Reconcile the confirmed value after reload as well. A replica can briefly
    // return the pre-update row; the saved URL must remain visible immediately.
    data.setItems((currentItems) => currentItems.map((currentItem) => currentItem.id === item.id
      ? { ...currentItem, preview_url: imageUrl }
      : currentItem));
  }
  async function saveExpense(input: Parameters<typeof data.saveExpenseRecord>[0], splits: Parameters<typeof data.saveExpenseRecord>[1]) { await data.saveExpenseRecord(input, splits); setExpenseModal(false); await data.reload(); }
  async function deleteExpense(expense: any) { await data.removeExpense(expense.id); await data.reload(); }
  async function refreshPlaces() { await data.reloadPlaces(); }
  async function importIntoTrip(draft: ImportedTripDraft, targetTripId: string, dayOffset: number, previewPayloads: ImportedItineraryPayload[], mode: ImportMode = 'merge', destination = ''): Promise<ImportResult> {
    await data.flushUndo();
    const target = importTrips.find(entry => entry.id === targetTripId) ?? (targetTripId === trip.id ? trip : null);
    if (!target) throw new Error('找不到要匯入的目標行程。');
    // Persist exactly what the preview displayed. Re-mapping the draft here
    // can shift day numbers when the target trip dates differ.
    const mapped = previewPayloads.length ? previewPayloads : mapDraftToTargetTrip(draft, { startDate: target.start_date, dayOffset });
    const dayCount = mapped.reduce((max, item) => Math.max(max, item.day_number), 1);
    const result = await importTripItems({ tripId: targetTripId, mode, items: mapped, destination: destination || draft.destination || target.destination || '', dayCount });
    if (targetTripId === trip.id) {
      const importedItems = sortItineraryItemsByStartTime(result.items);
      data.setItems(importedItems);
      if (result.trip) data.setTrip(result.trip);
      // Reload for server truth, then re-apply the successful RPC response so
      // a stale cache response cannot overwrite the visible itinerary.
      try { await data.reload(); } catch (error) { console.error('[TripDetail] import reload failed; retaining RPC result', error); }
      data.setItems(importedItems);
      setRefreshKey(current => current + 1);
      setDay(mapped[0]?.day_number ?? 1);
    }
    return { targetTripId, ...result, failed: 0 };
  }
  async function clearAllItems(): Promise<ImportResult> {
    await data.flushUndo();
    const result = await data.trackMutation(() => clearTripItems(trip.id));
    data.setItems([]);
    await data.reload();
    setRefreshKey(current => current + 1);
    setDay(1);
    return { targetTripId: trip.id, ...result, failed: 0 };
  }
  async function handlePlaceScheduled(itemId: string, scheduledDay: number) {
    await data.reload();
    setDay(scheduledDay);
    setTab('timeline');
    setFocusedItemId(itemId);
  }
  async function handleSwitchToBackupPlan(primaryId: string, backupId: string) {
    await data.flushUndo();
    const result = switchToBackupPlan(data.items, primaryId);
    const primary = result.items.find((item) => item.id === primaryId);
    const backup = result.items.find((item) => item.id === backupId);
    if (!result.activeItem || !primary || !backup) return;
    data.setItems(sortItineraryItemsByStartTime(result.items));
    try {
      await data.saveItem({ ...primary, trip_id: trip.id, created_by: primary.created_by || data.userId, is_backup: true });
      await data.saveItem({ ...backup, trip_id: trip.id, created_by: backup.created_by || data.userId, day_number: primary.day_number, time: primary.time, position: primary.position, is_backup: false, backup_for_id: primary.id });
      await data.reload();
      setDay(backup.day_number);
      setFocusedItemId(backup.id);
      setRefreshKey((current) => current + 1);
    } catch (error: any) {
      await data.reload();
      Alert.alert('備案切換失敗', error?.message ?? '請稍後再試。');
    }
  }

  if (data.loading && !data.trip) return <View style={[styles.loadingShell, { backgroundColor: getTripJournalPalette(theme).page }]}><View style={styles.loadingPuppy}><PuppyMascot puppy="journal-reading" size={60} /><Text accessibilityLiveRegion="polite" style={styles.loadingPuppyText}>小狗正在整理旅程…</Text></View><SkeletonCard variant="header" /><SkeletonCard /><SkeletonCard /></View>;
  if (!data.trip) return <View style={styles.center}><Text style={styles.error}>{data.error || '找不到此行程。'}</Text></View>;
  const trip = data.trip;
  const compactSynced = layout.compact && isFullySynced({ isOffline: data.isOffline, pendingCount: data.pendingSyncCount, syncing: data.syncing, undoPending: data.undoPending, error: data.syncError, conflictCount: data.syncConflicts.length });
  const MainScroll = tab === 'timeline' || tab === 'places' ? ScrollView : View;
  const convenienceContent = <>
    <TripInfoShortcuts key={`${data.userId}:${trip.id}`} tripId={trip.id} userId={data.userId} items={data.items} timezone={trip.timezone} refreshToken={data.shortcutRevision} canEdit={data.members.some((member) => member.user_id === data.userId && ['owner', 'editor'].includes(member.role))} theme={theme} />
    <TripGettingStarted isTripEmpty={!data.items.some((item) => !item.is_backup)} isDayEmpty={visibleItems.length === 0} day={day} theme={theme} onAdd={() => { setEditingItem(null); setInsertPosition(null); setItemModal(true); }} onImport={() => { setImportAction('import'); setImportVisible(true); }} onInvite={() => setInviteVisible(true)} />
  </>;

  return <ActiveTripContext.Provider value={trip.id}><View style={[styles.container, { backgroundColor: getTripJournalPalette(theme).page, paddingHorizontal: layout.screenPaddingHorizontal, paddingTop: layout.screenPaddingTop, paddingBottom: 82 + insets.bottom }]}>
    <MainScroll style={styles.mainScroll} {...(tab === 'timeline' || tab === 'places' ? { contentContainerStyle: styles.mainContent, keyboardShouldPersistTaps: 'handled' as const } : {})}>
    <TripDetailHeader trip={trip} members={data.members} userId={data.userId} profile={data.profile} theme={theme} themeMode={themeMode} mascotSize={headerMascotSize} insets={insets} onBack={() => router.canGoBack() ? router.back() : router.replace('/')} onInvite={() => setInviteVisible(true)} onThemeModeChange={changeThemeMode} onSettings={() => setSettingsVisible(true)} onShare={() => setShareVisible(true)} onProfile={() => setProfileVisible(true)} onSearch={() => setSearchVisible(true)} compact={layout.compact} syncLabel={compactSynced ? '已同步' : undefined} />
     {/* Offline state replaces the legacy offlineBar: 📡 離線模式：已載入快取行程 */}
    {data.realtimeNotice ? <View style={[styles.realtimeBar, { backgroundColor: theme.colors.surfaceMuted, borderColor: theme.colors.border }]}><Text style={[styles.offlineText, { color: theme.colors.muted }]}>↻ {data.realtimeNotice}</Text></View> : null}
    <OfflineSyncBanner hideHealthy={layout.compact} isOffline={data.isOffline} pendingCount={data.pendingSyncCount} conflicts={data.syncConflicts} syncing={data.syncing} undoPending={data.undoPending} error={data.syncError} onRetry={() => { void data.retrySync(); }} onResolve={(id, resolution) => { void data.trackMutation(() => data.resolveConflict(id, resolution)).catch(() => undefined); }} />
    {data.error ? <Text style={styles.error}>{data.error}</Text> : null}
    {/* 📥 一鍵匯入行程 is available from the timeline's more-actions menu. */}
    {/* Map toggle labels: 🗺️ 查看地圖路線 (點擊展開) / 🗺️ 隱藏地圖 */}
    {tab === 'timeline' && <View style={styles.travelCards}>
      {(['flight', 'hotel'] as const).map((category) => {
        const count = data.vouchers.filter((voucher) => getVoucherCategoryLabel(voucher.category, voucher.title).value === category).length;
        const title = category === 'flight' ? '航班／機票' : '住宿資訊';
        return <Pressable key={category} accessibilityRole="button" accessibilityLabel={`查看${title}與相關票券`} style={styles.travelCard} onPress={() => setTab('documents')}>
          <Text style={styles.travelCardIcon}>{category === 'flight' ? '✈️' : '🛏️'}</Text>
          <View style={styles.travelCardCopy}><Text style={styles.travelCardTitle}>{title}</Text><Text style={styles.travelCardHint}>{count ? `${count} 筆預約或票券` : '集中查看預約與憑證'}</Text></View>
          <Text style={styles.travelCardChevron}>›</Text>
        </Pressable>;
      })}
    </View>}
    {tab === 'timeline' && <TimelinePanel key={refreshKey} convenienceContent={convenienceContent} trip={trip} day={day} days={days} items={data.items} visibleItems={visibleItems} themeMode={themeMode} layout={layout} insets={insets} isMapOpen={isMapOpen} isMapLoading={isMapLoading} isDayTransitioning={isDayTransitioning} focusedItemId={focusedItemId} vouchers={data.vouchers} timelineScrollRef={timelineScrollRef} onDayChange={handleDayChange} onToggleMap={toggleMap} onMapMarkerPress={handleMapMarkerPress} onFocusedVoucher={setPreviewVoucher} onSwitchToBackupPlan={handleSwitchToBackupPlan} onEdit={(item) => { setEditingItem(item); setInsertPosition(null); setItemModal(true); }} onDelete={deleteItem} onUpdateImage={updateItemImage} onReorder={data.reorderItems} onMoveToDay={moveItemToDay} onShiftSubsequent={data.shiftSchedule} onApplyRouteOptimization={applyRouteOptimization} onAddAtPosition={(position) => { setEditingItem(null); setInsertPosition(position); setItemModal(true); }} onAdd={() => { setEditingItem(null); setInsertPosition(null); setItemModal(true); }} onImport={() => { setImportAction('import'); setImportVisible(true); }} onClearAll={() => { setImportAction('clear'); setImportVisible(true); }} />}
    {tab === 'expenses' && <ExpensesPanel focusedExpenseId={focusedExpenseId} focusRequest={expenseFocusRequest} tripId={tripId!} userId={data.userId} themeMode={themeMode} expenses={data.expenses} members={data.members} rates={data.rateSnapshot.rates} rateLabel={`匯率來源：${data.rateSnapshot.source}${data.rateSnapshot.updatedAt ? ` · ${new Date(data.rateSnapshot.updatedAt).toLocaleString()}` : ''}`} onEdit={(expense) => { setEditingExpense(expense); setExpenseModal(true); }} onDelete={deleteExpense} onExpenseSettled={data.reload} onAdd={() => { setEditingExpense(null); setExpenseModal(true); }} />}
    {tab === 'packing' && <View style={styles.panelContainer}><ScrollView style={styles.panelScroll} contentContainerStyle={styles.panelScrollContent}><PackingPanel themeMode={themeMode} tripId={tripId!} userId={data.userId} members={data.members} destination={trip.destination} tripStartDate={trip.start_date} items={data.items} refreshToken={data.packingRevision} /></ScrollView></View>}
    {tab === 'documents' && <View style={styles.panelContainer}><Pressable accessibilityRole="button" onPress={() => setTab('timeline')} style={styles.backToTimeline}><Text style={styles.backToTimelineText}>‹  回每日行程</Text></Pressable><VouchersPanel timezone={trip.timezone} initialVouchers={data.vouchers} themeMode={themeMode} tripId={tripId!} userId={data.userId} items={data.items} onChanged={data.reload} /></View>}
    {tab === 'places' && <TripPlacesPanel focusedPlaceId={focusedPlaceId} tripId={tripId!} userId={data.userId} places={data.places} days={days} destination={trip.destination} themeMode={themeMode} onChanged={refreshPlaces} onScheduled={handlePlaceScheduled} onTimezoneDetected={async (timezone) => { if (timezone !== trip.timezone) { await data.saveTripSettings({ timezone }); await data.reload(); } }} />}
    </MainScroll>
    {tab === 'timeline' && !layout.compact && <TripAddButton compact={false} textColor={theme.isDark ? theme.colors.background : '#ffffff'} fontSize={layout.fabFontSize} style={[styles.addSpot, { right: layout.fabRight, bottom: layout.fabBottom + insets.bottom + 76, paddingHorizontal: layout.fabPaddingHorizontal, paddingVertical: layout.fabPaddingVertical, maxWidth: layout.fabMaxWidth, backgroundColor: getTripJournalPalette(theme).accent }]} onPress={() => { setEditingItem(null); setInsertPosition(null); setItemModal(true); }} />}
    <UndoToast label={data.undoLabel || undoNotice} canUndo={data.undoPending} busy={data.syncing} bottom={layout.fabBottom + insets.bottom + 138} onUndo={() => { const returnDay = data.undoReturnDay; if (data.undoLastAction()) { if (returnDay) handleDayChange(returnDay); setUndoNotice('已復原上次操作'); } }} />
    <ItineraryItemModal timezone={trip.timezone} visible={itemModal} item={editingItem} day={day} insertPosition={insertPosition} tripStartDate={trip.start_date} tripEndDate={trip.end_date} tripId={tripId!} userId={data.userId} onClose={() => setItemModal(false)} onSave={saveItem} onSaveAndContinue={(input) => saveItem(input, true)} onRefresh={refreshAfterItemSave} onDelete={editingItem ? async () => { await data.removeItem(editingItem.id); setItemModal(false); } : undefined} />
    <ExpenseModal themeMode={themeMode} rateSnapshot={data.rateSnapshot} onLockRate={data.lockRate} visible={expenseModal} tripId={tripId!} expense={editingExpense} members={data.members} userId={data.userId} onClose={() => setExpenseModal(false)} onSave={saveExpense} />
    <InviteTripModal visible={inviteVisible} inviteCode={trip.invite_code} onClose={() => setInviteVisible(false)} />
    <VoucherPreviewModal userId={data.userId} voucher={previewVoucher} onClose={() => setPreviewVoucher(null)} />
    <TripSearchModal visible={searchVisible} data={{ tripId: trip.id, items: data.items, vouchers: data.vouchers, expenses: data.expenses, places: data.places }} theme={theme} isOffline={data.isOffline} onClose={() => setSearchVisible(false)} onSelect={selectSearchResult} />
    <TripSettingsModal visible={settingsVisible} userId={data.userId} tripId={trip.id} startDate={trip.start_date} endDate={trip.end_date} departureTime={trip.default_departure_time} timezone={trip.timezone} themeMode={themeMode} onThemeModeChange={changeThemeMode} remindersEnabled={remindersEnabled} notificationPermission={notificationPermission} onReminderToggle={(enabled) => { void toggleReminders(enabled); }} onClose={() => setSettingsVisible(false)} onSave={async (changes) => { const updated = await data.saveTripSettings(changes); await data.reload(); setRefreshKey((current) => current + 1); setDay((current) => Math.min(current, tripDayNumbers(updated.start_date, updated.end_date).length)); }} />
    <UserProfileModal visible={profileVisible} profile={data.profile} themeMode={themeMode} onClose={() => setProfileVisible(false)} onSaved={(updated) => { data.setProfile(updated); data.setMembers((current) => current.map((member) => member.user_id === updated.id ? { ...member, profile: { ...member.profile, display_name: updated.display_name, full_name: updated.full_name, email: updated.email, avatar_url: updated.avatar_url } } : member)); }} />
    <ShareTripModal visible={shareVisible} tripId={trip.id} userId={data.userId} themeMode={themeMode} onClose={() => setShareVisible(false)} />
    <ItineraryImportModal visible={importVisible} initialAction={importAction} onClear={clearAllItems} currentTripId={trip.id} trips={importTrips.length ? importTrips : [{ id: trip.id, title: trip.title, start_date: trip.start_date, end_date: trip.end_date }]} existingItems={data.items} themeMode={themeMode} onClose={() => setImportVisible(false)} onConfirm={importIntoTrip} />
    <AppBottomNavigation active="trip" tripId={trip.id} />
  </View></ActiveTripContext.Provider>;
}

const styles = StyleSheet.create({
  travelCards: { flexDirection: 'row', gap: 10, marginBottom: 8 },
  travelCard: { flex: 1, minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, borderRadius: 14, borderWidth: 1, borderColor: EDITORIAL_COLORS.line, backgroundColor: EDITORIAL_COLORS.paper },
  travelCardIcon: { fontSize: 21 },
  travelCardCopy: { flex: 1, minWidth: 0 },
  travelCardTitle: { color: EDITORIAL_COLORS.charcoal, fontSize: 13, fontWeight: '800' },
  travelCardHint: { color: EDITORIAL_COLORS.taupe, fontSize: 10, marginTop: 3 },
  travelCardChevron: { color: EDITORIAL_COLORS.taupe, fontSize: 22 },
  backToTimeline: { minHeight: 42, justifyContent: 'center', paddingHorizontal: 10, marginBottom: 4 },
  backToTimelineText: { color: EDITORIAL_COLORS.terracotta, fontWeight: '800' },
  addSpot: { position: 'absolute', zIndex: 1000, minHeight: 44, justifyContent: 'center', borderRadius: 12 },
  importBar: { width: '100%', alignItems: 'flex-end', marginBottom: 8 },
  importButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderWidth: 1, borderRadius: 9 },
  mainScroll: { flex: 1, minHeight: 0, width: '100%' },
  mainContent: { width: '100%', flexGrow: 1, paddingBottom: 190 },
  container: { flex: 1, width: '100%', maxWidth: '100%', overflow: 'hidden', boxSizing: 'border-box', paddingBottom: 22 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingShell: { flex: 1, width: '100%', gap: 16, padding: 20 },
  loadingPuppy: { alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 2 },
  loadingPuppyText: { color: EDITORIAL_COLORS.taupe, fontSize: 13, fontWeight: '600' },
  panelContainer: { flex: 1, minHeight: 0, width: '100%', overflow: 'hidden' },
  panelScroll: { flex: 1, width: '100%', minHeight: 0 },
  panelScrollContent: { width: '100%', minHeight: '100%', paddingBottom: 100, boxSizing: 'border-box' },
  offlineBar: { width: '100%', minHeight: 32, justifyContent: 'center', borderRadius: 10, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 6, marginBottom: 8, overflow: 'hidden' },
  realtimeBar: { width: '100%', minHeight: 32, justifyContent: 'center', borderRadius: 10, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 6, marginBottom: 8, overflow: 'hidden' },
  offlineText: { fontSize: 12, fontWeight: '700' },
  error: { color: '#944B3C', marginBottom: 8 },
});
