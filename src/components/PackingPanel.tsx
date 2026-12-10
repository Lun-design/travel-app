import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useColorScheme } from 'react-native';
import { fetchWeatherForecast } from '@/lib/weather-api';
import type { ItineraryItem } from '@/lib/itinerary';
import { createPackingItem, deletePackingItem as deletePackingItemRemote, importPackingTemplate, listPackingItems, updatePackingItem as updatePackingItemRemote, type PackingItem } from '@/lib/packing-api';
import { dedupePackingItems, filterPackingItems, generatePackingSuggestions, getPackingAssignmentOptions, getPackingAvatarIds, groupPackingItems, hasRainyForecast, isPackingComplete, packingItemKey, packingProgress, PACKING_CATEGORIES, RAIN_GEAR_NAME, type PackingTemplate, type PackingViewFilters } from '@/lib/packing-utils';
import type { TripMemberWithProfile } from '@/lib/trips';
import { PuppyMascot } from './PuppyMascot';
import { EDITORIAL_COLORS, getThemeForMode, type ThemeMode } from '@/lib/theme';
import { offlineStore } from '@/lib/offline-store';
import { getProfileDisplayName } from '@/lib/profiles';
import { ProfileAvatar } from './ProfileAvatar';
import { selectionKeyboardProps } from '../../lib/selection-keyboard';
import { getPackingPawProgress } from '@/lib/puppy-details';

const categories = PACKING_CATEGORIES;
const templates: PackingTemplate[] = ['國內輕旅行', '國外海島', '雪國滑雪', '日韓都市'];
const EMPTY_ITINERARY: ItineraryItem[] = [];

export function PackingPanel({ tripId, userId = 'anonymous', members, destination = '', tripStartDate, items: itineraryItems = EMPTY_ITINERARY, themeMode, refreshToken = 0 }: {
  tripId: string;
  userId?: string;
  members: TripMemberWithProfile[];
  destination?: string;
  tripStartDate?: string;
  items?: ItineraryItem[];
  themeMode?: ThemeMode;
  refreshToken?: number;
}) {
  const theme = getThemeForMode(themeMode ?? 'system', useColorScheme());
  const [items, setItems] = useState<PackingItem[]>([]);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [name, setName] = useState('');
  const [category, setCategory] = useState('未分類');
  const [filters, setFilters] = useState<PackingViewFilters>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [mutatingItemId, setMutatingItemId] = useState<string | null>(null);
  const [assignmentItem, setAssignmentItem] = useState<PackingItem | null>(null);
  const [celebrateVisible, setCelebrateVisible] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const autoRainGearKey = useRef<string | null>(null);
  const loadVersion = useRef(0), mutationBusy = useRef(false), refreshAfterMutation = useRef(false);
  const scopeKey = JSON.stringify([userId, tripId]);
  const activeScope = useRef(scopeKey);
  activeScope.current = scopeKey;
  const activeVisit = useRef({ key: scopeKey });
  if (activeVisit.current.key !== scopeKey) activeVisit.current = { key: scopeKey };
  const visit = activeVisit.current;
  const mounted = useRef(true), adding = useRef(false);
  const isActiveVisit = () => mounted.current && activeVisit.current === visit;
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  useEffect(() => {
    mutationBusy.current = false; refreshAfterMutation.current = false;
    setMutatingItemId(null); setItems([]); setAssignmentItem(null); setCelebrateVisible(false);
    autoRainGearKey.current = null;
    adding.current = false; setBusy(false); setName(''); setCategory('未分類');
    setFilters({}); setNotice(null); setHighlightedId(null); setOpen({});
  }, [scopeKey]);
  useEffect(() => {
    if (!highlightedId) return;
    const timer = setTimeout(() => { if (isActiveVisit()) setHighlightedId(null); }, 5000);
    return () => clearTimeout(timer);
  }, [highlightedId, scopeKey]);
  const offlineScope = { userId, tripId };
  const deletePackingItem = (id: string) => deletePackingItemRemote(id, { offlineScope, store: offlineStore });
  const updatePackingItem = (id: string, patch: Parameters<typeof updatePackingItemRemote>[1], options = { offlineScope, store: offlineStore }) => updatePackingItemRemote(id, patch, options);
  const progress = useMemo(() => packingProgress(items), [items]);
  const pawProgress = getPackingPawProgress(progress.completed, progress.total);
  const visibleItems = useMemo(() => filterPackingItems(items, filters, userId), [items, filters, userId]);
  const groups = useMemo(() => groupPackingItems(visibleItems), [visibleItems]);
  const memberFor = (id: string | null) => id ? members.find((member) => member.user_id === id) : undefined;
  const label = (id: string | null) => id ? getProfileDisplayName(memberFor(id)?.profile, id.slice(0, 8)) : '未指派';

  async function ensureRainGear(loaded: PackingItem[]): Promise<PackingItem[]> {
    if (!tripStartDate) return loaded;
    const firstLocated = itineraryItems.find((item) => item.latitude !== null && item.latitude !== undefined && item.longitude !== null && item.longitude !== undefined);
    if (!firstLocated) return loaded;
    const weatherKey = `${tripId}:${refreshToken}:${tripStartDate}:${firstLocated.id}:${firstLocated.latitude}:${firstLocated.longitude}`;
    if (autoRainGearKey.current === weatherKey) return loaded;
    autoRainGearKey.current = weatherKey;
    const weather = await fetchWeatherForecast(Number(firstLocated.latitude), Number(firstLocated.longitude), tripStartDate);
    const rainy = Boolean(weather && ((weather.precipitationProbability ?? 0) >= 50 || hasRainyForecast(weather.forecast)));
    if (!rainy) return loaded;
    const rainSuggestion = generatePackingSuggestions(destination, weather).find((suggestion) => suggestion.name === RAIN_GEAR_NAME);
    if (!rainSuggestion || loaded.some((item) => packingItemKey(item) === packingItemKey(rainSuggestion))) return loaded;
    const item = await createPackingItem({ trip_id: tripId, category: rainSuggestion.category, name: rainSuggestion.name }, { offlineScope, store: offlineStore, existingItems: loaded });
    return [...loaded, item];
  }

  async function load() {
    if (scopeKey !== activeScope.current) return;
    if (mutationBusy.current) { refreshAfterMutation.current = true; return; }
    const request = ++loadVersion.current;
    try {
      const loaded = await listPackingItems(tripId, { offlineScope, store: offlineStore });
      if (request !== loadVersion.current) return;
      const prepared = await ensureRainGear(loaded);
      if (request === loadVersion.current) setItems([...prepared]);
    } catch (error: any) { if (request === loadVersion.current) Alert.alert('載入清單失敗', error?.message ?? '請稍後再試。'); }
  }
  useEffect(() => { void load(); return () => { loadVersion.current++; }; }, [tripId, userId, refreshToken, tripStartDate, itineraryItems]);

  function beginItemMutation(id: string) {
    if (mutationBusy.current) return false;
    mutationBusy.current = true; loadVersion.current++; setMutatingItemId(id); return true;
  }
  function finishItemMutation() {
    if (scopeKey !== activeScope.current) return;
    mutationBusy.current = false; setMutatingItemId(null);
    if (refreshAfterMutation.current) { refreshAfterMutation.current = false; void load(); }
  }

  async function toggle(item: PackingItem) {
    if (!beginItemMutation(item.id)) return;
    const next = !item.is_checked;
    setItems((current) => current.map((value) => value.id === item.id ? { ...value, is_checked: next, is_packed: next } : value));
    try {
      await updatePackingItem(item.id, { is_checked: next, is_packed: next }, { offlineScope, store: offlineStore });
      if (scopeKey !== activeScope.current) return;
      const nextItems = items.map((value) => value.id === item.id ? { ...value, is_checked: next, is_packed: next } : value);
      if (next && isPackingComplete(nextItems)) setCelebrateVisible(true);
    }
    catch (error: any) { if (scopeKey === activeScope.current) { await load(); Alert.alert('更新打包狀態失敗', error?.message ?? '請稍後再試。'); } }
    finally { finishItemMutation(); }
  }

  async function assignItem(item: PackingItem) {
    const next = members.find((member) => member.user_id !== item.assigned_to);
    if (!next) return;
    if (!beginItemMutation(item.id)) return;
    try {
      await updatePackingItem(item.id, { assigned_to: next.user_id }, { offlineScope, store: offlineStore });
      await load();
    } catch (error: any) {
      if (scopeKey === activeScope.current) Alert.alert('更新負責人失敗', error?.message ?? '請稍後再試。');
    } finally {
      finishItemMutation();
    }
  }

  async function assignItemTo(item: PackingItem, assignedTo: string | null, allMembers: boolean) {
    if (!beginItemMutation(item.id)) return;
    setItems((current) => current.map((value) => value.id === item.id ? { ...value, assigned_to: assignedTo, assigned_to_all: allMembers } : value));
    try {
      await updatePackingItem(item.id, { assigned_to: assignedTo, assigned_to_all: allMembers }, { offlineScope, store: offlineStore });
      if (scopeKey !== activeScope.current) return;
      setAssignmentItem(null);
    } catch (error: any) {
      if (scopeKey !== activeScope.current) return;
      await load();
      Alert.alert('指派失敗', error?.message ?? '請稍後再試。');
    } finally {
      finishItemMutation();
    }
  }

  async function removeItem(item: PackingItem) {
    if (!beginItemMutation(item.id)) return;
    try {
      await deletePackingItem(item.id);
      await load();
    } catch (error: any) {
      if (scopeKey === activeScope.current) Alert.alert('刪除項目失敗', error?.message ?? '請稍後再試。');
    } finally {
      finishItemMutation();
    }
  }

  async function add() {
    if (!isActiveVisit() || busy || adding.current || mutationBusy.current || !name.trim()) return;
    const existing = items.find((item) => packingItemKey(item) === packingItemKey({ name, category }));
    if (existing) {
      setNotice(`此項目已存在：${existing.name}`);
      setFilters({});
      setOpen((current) => ({ ...current, [existing.category]: true }));
      setHighlightedId(existing.id);
      return;
    }
    adding.current = true;
    beginItemMutation('__adding');
    // The mutation invalidates older reads; reconcile the complete list afterward.
    refreshAfterMutation.current = true;
    setNotice(null); setHighlightedId(null);
    setBusy(true);
    try {
      const item = await createPackingItem({ trip_id: tripId, category, name: name.trim() }, { offlineScope, store: offlineStore, existingItems: items });
      if (!isActiveVisit()) return;
      setItems((current) => current.some((value) => value.id === item.id) ? current : [...current, item]);
      setName('');
    } catch (error: any) {
      if (isActiveVisit()) Alert.alert('新增項目失敗', error?.message ?? '請稍後再試。');
    } finally {
      if (isActiveVisit()) { adding.current = false; setBusy(false); finishItemMutation(); }
    }
  }

  async function importTemplate(template: PackingTemplate) {
    setBusy(true);
    try { await importPackingTemplate(tripId, template, { offlineScope, store: offlineStore, existingItems: items }); await load(); }
    catch (error: any) { Alert.alert('匯入範本失敗', error?.message ?? '請稍後再試。'); }
    finally { setBusy(false); }
  }

  async function suggestItems() {
    setBusy(true);
    try {
      const firstLocated = itineraryItems.find((item) => item.latitude !== null && item.latitude !== undefined && item.longitude !== null && item.longitude !== undefined);
      const weather = firstLocated && tripStartDate ? await fetchWeatherForecast(Number(firstLocated.latitude), Number(firstLocated.longitude), tripStartDate) : null;
      const suggestions = dedupePackingItems(generatePackingSuggestions(destination, weather), items);
      if (!suggestions.length) { Alert.alert('清單已很完整', '目前沒有新的建議項目。'); return; }
      await Promise.all(suggestions.map((item) => createPackingItem({ trip_id: tripId, category: item.category, name: item.name }, { offlineScope, store: offlineStore, existingItems: items })));
      await load();
    } catch (error: any) { Alert.alert('產生建議失敗', error?.message ?? '請稍後再試。'); }
    finally { setBusy(false); }
  }

  function renderAssignee(item: PackingItem) {
    const avatarIds = getPackingAvatarIds(members.map((member) => member.user_id), item.assigned_to, Boolean(item.assigned_to_all));
    if (item.assigned_to_all) {
      return <View style={styles.assigneeGroup}><View style={styles.avatarStack}>{avatarIds.map((id, index) => <View key={id} style={[styles.stackAvatar, { marginLeft: index ? -8 : 0 }]}><ProfileAvatar profile={memberFor(id)?.profile} userId={id} size={25} /></View>)}</View><Text numberOfLines={1} style={styles.assignee}>所有人</Text></View>;
    }
    const assignedId = avatarIds[0] ?? null;
    return <><ProfileAvatar profile={memberFor(assignedId)?.profile} userId={assignedId ?? undefined} size={26} /><Text numberOfLines={1} style={styles.assignee}>{label(assignedId)}</Text></>;
  }

  return <View style={[styles.root, { backgroundColor: theme.colors.background }]}><View style={[styles.container, { backgroundColor: theme.colors.background }] }>
    <View style={styles.progressCard}><View style={styles.progressHeader}><Text style={styles.progressTitle}>準備進度</Text><Text style={styles.progressValue}>{progress.completed}/{progress.total} ({progress.percentage}%)</Text></View><View accessibilityLabel={`打包爪印進度：${progress.completed} / ${progress.total}`} style={styles.pawProgress}>{Array.from({ length: pawProgress.total }, (_, index) => <Text key={index} accessible={false} style={[styles.progressPaw, index < pawProgress.filled && styles.progressPawFilled]}>🐾</Text>)}</View></View>
    <View style={styles.addRow}><TextInput style={styles.input} placeholder="新增項目，例如：行動電源" value={name} onChangeText={(value) => { setName(value); setNotice(null); }} onSubmitEditing={() => void add()} /><Pressable accessibilityRole="button" accessibilityLabel="新增項目分類" style={styles.categorySelect} onPress={() => setOpen((current) => ({ ...current, __categoryPicker: true }))}><Text numberOfLines={1} style={styles.categorySelectText}>{category}</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel="新增打包項目" accessibilityState={{ busy }} style={styles.addButton} onPress={() => void add()} disabled={busy || Boolean(mutatingItemId)}><Text style={styles.white}>{busy ? '新增中…' : '新增'}</Text></Pressable></View>
    {notice ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.notice}>{notice}</Text> : null}
    <Text style={styles.sectionTitle}>行李清單　{progress.completed}/{progress.total}</Text>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryRow}>{[undefined, ...categories].map((value) => <Pressable key={value ?? 'all'} accessibilityRole="button" accessibilityLabel={`檢視分類：${value ?? '全部'}`} accessibilityState={{ selected: filters.category === value }} onPress={() => setFilters((current) => ({ ...current, category: value }))} style={[styles.category, filters.category === value && styles.categorySelected]}><Text style={filters.category === value ? styles.white : undefined}>{value ?? '全部'}</Text></Pressable>)}</ScrollView>
    <View style={styles.filterRow}>
      <Pressable {...selectionKeyboardProps(() => setFilters(current => ({ ...current, incompleteOnly: !current.incompleteOnly })))} accessibilityRole="checkbox" accessibilityLabel="只看未完成" accessibilityState={{ checked: Boolean(filters.incompleteOnly) }} style={[styles.category, filters.incompleteOnly && styles.categorySelected]} onPress={() => setFilters((current) => ({ ...current, incompleteOnly: !current.incompleteOnly }))}><Text style={filters.incompleteOnly ? styles.white : undefined}>未完成</Text></Pressable>
      <Pressable {...selectionKeyboardProps(() => setFilters(current => ({ ...current, mineOnly: !current.mineOnly })))} accessibilityRole="checkbox" accessibilityLabel="只看我的項目" accessibilityState={{ checked: Boolean(filters.mineOnly) }} style={[styles.category, filters.mineOnly && styles.categorySelected]} onPress={() => setFilters((current) => ({ ...current, mineOnly: !current.mineOnly }))}><Text style={filters.mineOnly ? styles.white : undefined}>我的項目</Text></Pressable>
      {filters.category || filters.incompleteOnly || filters.mineOnly ? <Pressable accessibilityRole="button" accessibilityLabel="清除打包篩選" style={styles.category} onPress={() => setFilters({})}><Text>清除篩選</Text></Pressable> : null}
    </View>
    {filters.mineOnly ? <Text style={styles.filterHint}>包含指派給我與所有人的共用項目；勾選仍為共用確認。</Text> : null}
    {!visibleItems.length ? <View style={styles.empty}><Text style={styles.filterHint}>{items.length ? '沒有符合篩選的項目，試試清除篩選。' : '還沒有打包項目，可新增或匯入範本。'}</Text></View> : null}
    {categories.filter((value) => groups[value]?.length).map((value) => <View key={value} style={styles.group}>
      <Pressable accessibilityRole="button" accessibilityLabel={`打包分類：${value}`} accessibilityState={{ expanded: open[value] !== false }} style={styles.groupHeader} onPress={() => setOpen((current) => ({ ...current, [value]: !(current[value] ?? true) }))}><Text style={styles.groupTitle}>{value}</Text><Text style={styles.groupCount}>{groups[value].filter((item) => item.is_checked).length}/{groups[value].length} {open[value] === false ? '展開' : '收合'}</Text></Pressable>
      {open[value] === false ? null : groups[value].map((item) => <View key={item.id} testID={highlightedId === item.id ? `packing-highlight-${item.id}` : undefined} style={[styles.item, highlightedId === item.id && styles.highlighted]}>
        <Pressable {...selectionKeyboardProps(() => void toggle(item), Boolean(mutatingItemId))} accessibilityRole="checkbox" accessibilityLabel={`打包：${item.name}`} accessibilityHint="與旅伴共用的打包確認" accessibilityState={{ checked: item.is_checked, disabled: Boolean(mutatingItemId), busy: mutatingItemId === item.id }} style={styles.itemToggle} disabled={Boolean(mutatingItemId)} onPress={() => void toggle(item)}>
          <View accessible={false} importantForAccessibility="no-hide-descendants" style={[styles.checkbox, item.is_checked && styles.checked]}><Text style={styles.checkText}>{item.is_checked ? '🐾' : ''}</Text></View>
          <Text numberOfLines={2} style={[styles.itemName, item.is_checked && styles.done]}>{item.name}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={`指派攜帶人：${item.name}，目前：${item.assigned_to_all ? '所有人' : label(item.assigned_to)}`} accessibilityState={{ disabled: Boolean(mutatingItemId), expanded: assignmentItem?.id === item.id }} style={[styles.assigneeButton, item.assigned_to_all && styles.allMembersAssignee]} disabled={Boolean(mutatingItemId)} onPress={() => setAssignmentItem(item)}>{renderAssignee(item)}</Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={`刪除打包項目：${item.name}`} accessibilityState={{ disabled: Boolean(mutatingItemId) }} style={styles.deleteButton} disabled={Boolean(mutatingItemId)} onPress={() => void removeItem(item)}><Text style={styles.delete}>×</Text></Pressable>
      </View>)}
    </View>)}
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: toolsOpen }} onPress={() => setToolsOpen((value) => !value)} style={styles.toolsToggle}><Text style={styles.toolsToggleText}>{toolsOpen ? '收起準備工具' : '更多準備工具'}　{toolsOpen ? '⌃' : '⌄'}</Text></Pressable>
    {toolsOpen ? <View style={styles.toolsPanel}>
      <Pressable accessibilityRole="button" accessibilityLabel="加入 AI 打包建議" accessibilityState={{ disabled: busy, busy }} style={styles.aiButton} onPress={() => void suggestItems()} disabled={busy}><Text style={styles.aiText}>🪄 AI 打包建議</Text><Text style={styles.aiHint}>依目的地與預報補上常用必帶物品</Text></Pressable>
      <Text style={styles.sectionTitle}>快速匯入範本</Text><View style={styles.templates}>{templates.map((value) => <Pressable key={value} accessibilityRole="button" accessibilityLabel={`匯入打包範本：${value}`} accessibilityState={{ disabled: busy }} style={styles.template} onPress={() => void importTemplate(value)} disabled={busy}><Text style={styles.templateText}>📋 {value}</Text></Pressable>)}</View>
    </View> : null}
    <Modal visible={Boolean(open.__categoryPicker)} transparent animationType="fade" onRequestClose={() => setOpen((current) => ({ ...current, __categoryPicker: false }))}>
      <View style={styles.modalBackdrop}><View style={styles.assignmentCard}><Text style={styles.celebrateTitle}>選擇分類</Text>{categories.map((value) => <Pressable key={value} {...selectionKeyboardProps(() => { setCategory(value); setOpen(current => ({ ...current, __categoryPicker: false })); })} accessibilityRole="radio" accessibilityLabel={`新增分類：${value}`} accessibilityState={{ checked: value === category }} style={styles.assignmentOption} onPress={() => { setCategory(value); setOpen((current) => ({ ...current, __categoryPicker: false })); }}><Text style={value === category ? styles.assignmentSelected : undefined}>{value}</Text></Pressable>)}</View></View>
    </Modal>
    <Modal visible={Boolean(assignmentItem)} transparent animationType="fade" onRequestClose={() => { if (!mutatingItemId) setAssignmentItem(null); }}>
      <View style={styles.modalBackdrop}><View style={styles.assignmentCard}><Text style={styles.celebrateTitle}>指派攜帶人</Text>{assignmentItem ? getPackingAssignmentOptions(members.map((member) => member.user_id)).map((option, index) => <Pressable key={`${option.assignedTo ?? (option.allMembers ? 'all' : 'none')}-${index}`} {...selectionKeyboardProps(() => void assignItemTo(assignmentItem, option.assignedTo, option.allMembers), Boolean(mutatingItemId))} accessibilityRole="radio" accessibilityLabel={`指派選項：${option.allMembers ? '所有人' : label(option.assignedTo)}`} accessibilityState={{ checked: Boolean(assignmentItem.assigned_to_all) === option.allMembers && (assignmentItem.assigned_to ?? null) === option.assignedTo, disabled: Boolean(mutatingItemId) }} disabled={Boolean(mutatingItemId)} style={styles.assignmentOption} onPress={() => void assignItemTo(assignmentItem, option.assignedTo, option.allMembers)}><Text>{option.allMembers ? '👥 所有人' : option.assignedTo ? getProfileDisplayName(memberFor(option.assignedTo)?.profile, option.assignedTo.slice(0, 8)) : '未指派'}</Text></Pressable>) : null}<Pressable style={styles.closeButton} onPress={() => setAssignmentItem(null)}><Text style={styles.white}>取消</Text></Pressable></View></View>
    </Modal>
    <Modal visible={celebrateVisible} transparent animationType="fade" onRequestClose={() => setCelebrateVisible(false)}>
      <View style={styles.modalBackdrop}>
        <View style={styles.celebrateCard}>
          <PuppyMascot puppy="-4" size={220} accessibilityLabel="打包完成" />
          <Text style={styles.celebrateTitle}>全部打包完成！</Text>
          <Text style={styles.celebrateText}>行李準備好了，祝你旅途愉快。</Text>
          <Pressable style={styles.closeButton} onPress={() => setCelebrateVisible(false)}><Text style={styles.white}>太棒了</Text></Pressable>
        </View>
      </View>
    </Modal>
  </View></View>;
}

const styles = StyleSheet.create({
  notice: { color: EDITORIAL_COLORS.terracotta, backgroundColor: EDITORIAL_COLORS.terracottaSoft, padding: 12, borderRadius: 10 },
  highlighted: { backgroundColor: EDITORIAL_COLORS.terracottaSoft },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  filterHint: { color: EDITORIAL_COLORS.taupe, fontSize: 12, lineHeight: 18 },
  empty: { padding: 18, alignItems: 'center' },
  root: { width: '100%', maxWidth: '100%', minHeight: 0 },
  container: { width: '100%', maxWidth: '100%', minHeight: 0, boxSizing: 'border-box', padding: 0, paddingBottom: 100, gap: 15 },
  progressCard: { width: '100%', maxWidth: '100%', overflow: 'hidden', boxSizing: 'border-box', backgroundColor: EDITORIAL_COLORS.paper, borderWidth: 1, borderColor: EDITORIAL_COLORS.line, borderRadius: 19, padding: 17, gap: 13, boxShadow: '0px 3px 12px rgba(53,39,27,0.05)' },
  progressHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  progressTitle: { color: EDITORIAL_COLORS.charcoal, fontWeight: '800', flexShrink: 1 },
  progressValue: { color: EDITORIAL_COLORS.terracotta, fontSize: 13, fontWeight: '800', flexShrink: 0 },
  pawProgress: { minHeight: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 2 },
  progressPaw: { fontSize: 19, opacity: 0.2 },
  progressPawFilled: { opacity: 1 },
  aiButton: { width: '100%', maxWidth: '100%', overflow: 'hidden', boxSizing: 'border-box', backgroundColor: EDITORIAL_COLORS.terracottaSoft, borderColor: EDITORIAL_COLORS.line, borderWidth: 1, borderRadius: 12, minHeight: 44, padding: 14, gap: 3 },
  toolsToggle: { minHeight: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 11, backgroundColor: EDITORIAL_COLORS.sand },
  toolsToggleText: { color: EDITORIAL_COLORS.terracotta, fontSize: 12, fontWeight: '800' },
  toolsPanel: { gap: 9, padding: 10, borderRadius: 13, backgroundColor: EDITORIAL_COLORS.paper, borderWidth: 1, borderColor: EDITORIAL_COLORS.line },
  aiText: { color: EDITORIAL_COLORS.terracotta, fontSize: 16, fontWeight: '800' },
  aiHint: { color: EDITORIAL_COLORS.taupe, fontSize: 12 },
  sectionTitle: { color: EDITORIAL_COLORS.charcoal, fontSize: 16, fontWeight: '800', marginTop: 4 },
  templates: { flexDirection: 'row', flexWrap: 'wrap', width: '100%', gap: 8 },
  template: { maxWidth: '100%', minHeight: 44, justifyContent: 'center', paddingHorizontal: 10, paddingVertical: 9, backgroundColor: EDITORIAL_COLORS.paper, borderRadius: 10, borderWidth: 1, borderColor: EDITORIAL_COLORS.line },
  templateText: { fontSize: 13 },
  addRow: { width: '100%', maxWidth: '100%', flexDirection: 'row', gap: 8 },
  categorySelect: { width: 104, minHeight: 44, justifyContent: 'center', paddingHorizontal: 9, backgroundColor: EDITORIAL_COLORS.sand, borderRadius: 10 },
  categorySelectText: { fontSize: 12, fontWeight: '700' },
  input: { flex: 1, minWidth: 0, minHeight: 44, backgroundColor: EDITORIAL_COLORS.paper, borderWidth: 1, borderColor: EDITORIAL_COLORS.line, borderRadius: 10, padding: 12 },
  addButton: { flexShrink: 0, minHeight: 44, backgroundColor: EDITORIAL_COLORS.terracotta, borderRadius: 10, justifyContent: 'center', paddingHorizontal: 14 },
  white: { color: EDITORIAL_COLORS.paper, fontWeight: '800' },
  categoryRow: { gap: 8 },
  category: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, backgroundColor: EDITORIAL_COLORS.sand },
  categorySelected: { backgroundColor: EDITORIAL_COLORS.terracotta },
  group: { width: '100%', maxWidth: '100%', boxSizing: 'border-box', backgroundColor: EDITORIAL_COLORS.paper, borderWidth: 1, borderColor: EDITORIAL_COLORS.line, borderRadius: 18, overflow: 'hidden' },
  groupHeader: { width: '100%', minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, backgroundColor: EDITORIAL_COLORS.sand, boxSizing: 'border-box' },
  groupTitle: { fontWeight: '800' },
  groupCount: { color: EDITORIAL_COLORS.taupe },
  item: { width: '100%', maxWidth: '100%', boxSizing: 'border-box', minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 13, paddingVertical: 8, borderTopWidth: 1, borderTopColor: EDITORIAL_COLORS.line },
  checkbox: { width: 28, height: 28, borderRadius: 7, borderWidth: 2, borderColor: '#A9A397', alignItems: 'center', justifyContent: 'center' },
  itemToggle: { flex: 1, minWidth: 44, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10 },
  deleteButton: { minWidth: 44, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  checked: { backgroundColor: EDITORIAL_COLORS.terracotta, borderColor: EDITORIAL_COLORS.terracotta },
  checkText: { color: EDITORIAL_COLORS.paper, fontSize: 12, fontWeight: '800' },
  itemName: { flex: 1, minWidth: 0, flexShrink: 1, fontSize: 14 },
  done: { textDecorationLine: 'line-through', color: '#94a3b8' },
  assigneeButton: { flexShrink: 1, minWidth: 44, maxWidth: '34%', minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 4 },
  allMembersAssignee: { maxWidth: '55%' },
  assigneeGroup: { flexShrink: 1, maxWidth: '100%', minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 5 },
  avatarStack: { flexDirection: 'row', alignItems: 'center', paddingLeft: 1 },
  stackAvatar: { borderRadius: 14, borderWidth: 2, borderColor: EDITORIAL_COLORS.paper },
  assignee: { color: EDITORIAL_COLORS.terracotta, fontSize: 11 },
  delete: { color: EDITORIAL_COLORS.dangerText, fontSize: 22, minHeight: 44, paddingVertical: 10 },
  modalBackdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: 'rgba(31,31,31,.45)' },
  celebrateCard: { width: '100%', maxWidth: 360, alignItems: 'center', gap: 8, padding: 24, borderRadius: 14, borderWidth: 1, borderColor: EDITORIAL_COLORS.line, backgroundColor: EDITORIAL_COLORS.paper },
  assignmentCard: { width: '100%', maxWidth: 360, gap: 8, padding: 20, borderRadius: 14, borderWidth: 1, borderColor: EDITORIAL_COLORS.line, backgroundColor: EDITORIAL_COLORS.paper },
  assignmentOption: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 9, backgroundColor: EDITORIAL_COLORS.sand },
  assignmentSelected: { color: EDITORIAL_COLORS.terracotta, fontWeight: '800' },
  celebrateTitle: { color: EDITORIAL_COLORS.charcoal, fontSize: 22, fontWeight: '800' },
  celebrateText: { color: EDITORIAL_COLORS.taupe, textAlign: 'center' },
  closeButton: { marginTop: 8, minHeight: 44, justifyContent: 'center', borderRadius: 10, backgroundColor: EDITORIAL_COLORS.terracotta, paddingHorizontal: 24, paddingVertical: 10 },
});
