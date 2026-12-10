import { useEffect, useMemo, useRef, useState } from 'react';
import { SymbolView } from 'expo-symbols';
import { ActivityIndicator, Alert, Image, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { TripModuleLayout, type TripModuleContext } from '@/components/TripModuleLayout';
import { EDITORIAL_COLORS } from '@/lib/theme';
import { createTripPlace, scheduleTripPlace, type TripPlace } from '@/lib/trip-places-api';
import { filterGlobalRecommendationsByDestination, searchDynamicRecommendationsPage, searchGlobalPlaces, type GlobalPlaceSearchResult, type RecommendationThemeId } from '@/lib/global-recommendations';

type GuideCategory = '景點' | '美食' | '逛街' | '交通' | '收藏';
type GuideFilter = '全部' | '自然' | '文化歷史' | '城市景觀' | '休閒';
const GUIDE_CATEGORIES: GuideCategory[] = ['景點', '美食', '逛街', '交通', '收藏'];
const GUIDE_CATEGORY_ICONS = [
  { ios: 'mappin.and.ellipse', android: 'place' },
  { ios: 'fork.knife', android: 'restaurant' },
  { ios: 'bag', android: 'shopping_bag' },
  { ios: 'airplane', android: 'flight' },
  { ios: 'bookmark', android: 'bookmark' },
] as const;
const GUIDE_FILTERS: GuideFilter[] = ['全部', '自然', '文化歷史', '城市景觀', '休閒'];
const CATEGORY_THEME: Partial<Record<Exclude<GuideCategory, '收藏'>, RecommendationThemeId>> = {
  景點: 'must-see', 美食: 'food',
};
const CATEGORY_QUERIES: Partial<Record<Exclude<GuideCategory, '收藏'>, string[]>> = {
  逛街: ['shopping mall', 'shopping street', 'ショッピング'],
  交通: ['train station', 'transit station', 'airport', 'bus terminal'],
};

function localizedGuideSearchQueries(query: string, destination: string): string[] {
  if (!/日本|japan|\bjp\b/i.test(destination)) return [];
  const term = query.toLocaleLowerCase();
  if (/燒烤|烤肉|燒肉|焼肉/.test(term)) return ['焼肉 Japan', 'yakiniku Japan'];
  if (/火鍋|鍋物/.test(term)) return ['鍋料理 Japan', 'しゃぶしゃぶ Japan'];
  if (/咖啡|咖啡廳/.test(term)) return ['カフェ Japan', 'coffee shop Japan'];
  if (/購物|商店|購物中心/.test(term)) return ['ショッピング Japan', 'shopping Japan'];
  if (/步道|健行|登山/.test(term)) return ['ハイキング Japan', 'hiking trail Japan'];
  return [];
}

const GUIDE_SEARCH_INTENTS = [
  { pattern: /火鍋|鍋物/, terms: ['火鍋', '鍋料理', '鍋', 'しゃぶしゃぶ', 'すき焼き', 'sukiyaki', 'shabu', 'hot pot', 'hotpot', 'nabe'], types: /hot.?pot|shabu|sukiyaki|nabe/i },
  { pattern: /燒烤|烤肉|燒肉|焼肉/, terms: ['燒烤', '烤肉', '燒肉', '焼肉', '焼き肉', 'やきにく', 'yakiniku', 'bbq', 'barbecue'], types: /barbecue|bbq|yakiniku|grill/i },
  { pattern: /咖啡|咖啡廳/, terms: ['咖啡', '咖啡廳', 'カフェ', '喫茶店', 'coffee', 'cafe'], types: /cafe|coffee|restaurant|food/i },
  { pattern: /購物|商店|購物中心/, terms: ['購物', '商店', '市場', 'ショッピング', '百貨店', 'shopping', 'store', 'mall', 'market'], types: /shopping|store|market|mall/i },
  { pattern: /步道|健行|登山/, terms: ['步道', '健行', '登山', '遊歩道', 'ハイキング', 'トレイル', 'hiking', 'trail'], types: /park|trail|path|hiking|nature/i },
];

function matchesGuideSearchIntent(place: GlobalPlaceSearchResult, query: string): boolean {
  const text = `${place.title} ${place.address} ${(place.types ?? []).join(' ')}`.toLocaleLowerCase();
  const intent = GUIDE_SEARCH_INTENTS.find((candidate) => candidate.pattern.test(query));
  if (intent) {
    const typeMatches = (place.types ?? []).some((type) => intent.types.test(type));
    const explicitlyWrongType = (place.types ?? []).some((type) => /university|museum|library|school|hospital/i.test(type));
    if (explicitlyWrongType && !typeMatches) return false;
    const nameMatches = intent.terms.some((term) => text.includes(term.toLocaleLowerCase()));
    return nameMatches || typeMatches;
  }
  return text.includes(query.trim().toLocaleLowerCase());
}

function matchesGuideCategory(place: GlobalPlaceSearchResult, category: Exclude<GuideCategory, '收藏'>) {
  const text = `${place.title} ${(place.types ?? []).join(' ')}`.toLocaleLowerCase();
  const patterns: Record<Exclude<GuideCategory, '收藏'>, RegExp> = {
    景點: /tourist_attraction|point_of_interest|landmark|temple|shrine|castle|museum|公園|神社|寺|城|展望/i,
    美食: /restaurant|food|cafe|coffee|meal|餐廳|咖啡|食堂/i,
    逛街: /shopping_mall|department_store|market|store|shopping|百貨|商店|市場|商圈|購物/i,
    交通: /transit_station|train_station|bus_station|airport|railway|station|terminal|車站|機場|巴士/i,
  };
  return patterns[category].test(text);
}

function matchesFilter(place: GlobalPlaceSearchResult, filter: GuideFilter) {
  if (filter === '全部') return true;
  const searchable = `${place.title} ${place.address} ${(place.types ?? []).join(' ')}`.toLocaleLowerCase();
  const terms: Record<Exclude<GuideFilter, '全部'>, RegExp> = {
    自然: /nature|park|garden|mountain|lake|beach|自然|公園|山|湖|海岸/i,
    文化歷史: /museum|historic|shrine|temple|castle|文化|歷史|神社|寺|城|博物館/i,
    城市景觀: /tower|skyline|observation|landmark|城市|景觀|塔|展望/i,
    休閒: /leisure|cafe|shopping|amusement|休閒|咖啡|購物|遊樂/i,
  };
  return terms[filter].test(searchable);
}

function GuidePanel({ context }: { context: TripModuleContext }) {
  const [category, setCategory] = useState<GuideCategory>('景點');
  const [filter, setFilter] = useState<GuideFilter>('全部');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GlobalPlaceSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [manualTitle, setManualTitle] = useState('');
  const [message, setMessage] = useState('');
  const searchRequestId = useRef(0);
  const savedPlaces = useMemo(() => context.data.places.filter((place) => place.status === 'saved'), [context.data.places]);

  useEffect(() => {
    const requestId = ++searchRequestId.current;
    if (category === '收藏') { setResults([]); return; }
    const categoryForSearch = category;
    setSearching(true); setMessage('');
    const destination = context.trip.destination || '日本';
    const theme = CATEGORY_THEME[categoryForSearch];
    const categoryQueries = CATEGORY_QUERIES[categoryForSearch];
    const load = theme
      ? searchDynamicRecommendationsPage(destination, theme).then((page) => page.results)
      : Promise.all((categoryQueries ?? []).map((term) => searchGlobalPlaces(`${destination} ${term}`)))
          .then((pages) => pages.flat().filter((place) => matchesGuideCategory(place, categoryForSearch) && filterGlobalRecommendationsByDestination([place], destination).length > 0));
    void load
      .then((places) => { if (requestId === searchRequestId.current) setResults(places); })
      .catch((error: unknown) => { if (requestId === searchRequestId.current) setMessage(error instanceof Error ? error.message : '推薦暫時無法載入。'); })
      .finally(() => { if (requestId === searchRequestId.current) setSearching(false); });
  }, [category, context.trip.destination]);

  async function search() {
    const value = query.trim();
    if (value.length < 2) return;
    if (category === '收藏') { setMessage('先選擇一個地點分類，再搜尋目的地推薦。'); return; }
    const requestId = ++searchRequestId.current;
    const destination = context.trip.destination?.trim() ?? '';
    const queryIncludesDestination = destination && value.toLocaleLowerCase().includes(destination.toLocaleLowerCase());
    const locationQuery = destination && !queryIncludesDestination ? `${value} ${destination}` : value;
    const searchQueries = [...new Set([...localizedGuideSearchQueries(value, destination), locationQuery])];
    setSearching(true); setMessage('');
    try {
      const unique: GlobalPlaceSearchResult[] = [];
      const seen = new Set<string>();
      for (const searchQuery of searchQueries) {
        const places = await searchGlobalPlaces(searchQuery);
        const inDestination = filterGlobalRecommendationsByDestination(places, destination)
          .filter((place) => matchesGuideSearchIntent(place, value) && matchesGuideCategory(place, category));
        for (const place of inDestination) {
          const identity = `${place.title.trim().toLocaleLowerCase()}|${place.latitude.toFixed(4)},${place.longitude.toFixed(4)}`;
          if (seen.has(identity)) continue;
          seen.add(identity);
          unique.push(place);
        }
      }
      if (requestId === searchRequestId.current) setResults(unique);
    }
    catch (error) {
      if (requestId === searchRequestId.current) {
        setResults([]);
        setMessage(error instanceof Error ? error.message : '搜尋失敗，請稍後再試。');
      }
    }
    finally { if (requestId === searchRequestId.current) setSearching(false); }
  }

  async function savePlace(place: GlobalPlaceSearchResult) {
    if (savedPlaces.some((item) => item.title.trim().toLocaleLowerCase() === place.title.trim().toLocaleLowerCase())) {
      setMessage('這個地點已收藏到目前行程。'); return;
    }
    setBusyId(place.id); setMessage('');
    try {
      await createTripPlace({ trip_id: context.tripId, title: place.title, address: place.address || null, lat: place.latitude, lng: place.longitude, category: place.category, notes: null, created_by: context.data.userId, ...(place.source.photoReference ? { photo_reference: place.source.photoReference } : {}) });
      await context.data.reloadPlaces();
      setMessage(`已收藏「${place.title}」。`);
    } catch (error) { setMessage(error instanceof Error ? error.message : '收藏失敗，請稍後再試。'); }
    finally { setBusyId(null); }
  }

  async function schedulePlace(place: GlobalPlaceSearchResult) {
    setBusyId(place.id); setMessage('');
    try {
      let saved = savedPlaces.find((item) => item.title.trim().toLocaleLowerCase() === place.title.trim().toLocaleLowerCase());
      if (!saved) saved = await createTripPlace({ trip_id: context.tripId, title: place.title, address: place.address || null, lat: place.latitude, lng: place.longitude, category: place.category, notes: null, created_by: context.data.userId, ...(place.source.photoReference ? { photo_reference: place.source.photoReference } : {}) });
      await scheduleTripPlace(saved.id, { dayNumber: context.days[0] ?? 1, startTime: '10:00', createdBy: context.data.userId });
      await Promise.all([context.data.reloadPlaces(), context.data.reload()]);
      setMessage(`已排入 Day ${context.days[0] ?? 1}：${place.title}`);
    } catch (error) { setMessage(error instanceof Error ? error.message : '排入行程失敗。'); }
    finally { setBusyId(null); }
  }

  async function addManualPlace() {
    if (manualTitle.trim().length < 2) return;
    setBusyId('manual');
    try {
      await createTripPlace({ trip_id: context.tripId, title: manualTitle.trim(), address: null, lat: null, lng: null, category: 'spot', notes: null, created_by: context.data.userId });
      await context.data.reloadPlaces(); setMessage(`已收藏「${manualTitle.trim()}」。`); setManualTitle('');
    } catch (error) { setMessage(error instanceof Error ? error.message : '新增失敗。'); }
    finally { setBusyId(null); }
  }

  const visibleResults = results.filter((place) => filter === '全部' || matchesFilter(place, filter));
  return <View style={styles.content}>
    <View style={styles.categories}>{GUIDE_CATEGORIES.map((value, index) => {
      const icon = GUIDE_CATEGORY_ICONS[index];
      return <Pressable key={value} accessibilityRole="tab" accessibilityState={{ selected: category === value }} onPress={() => { setCategory(value); setFilter('全部'); }} style={[styles.category, category === value && styles.categoryActive]}><SymbolView name={{ ios: icon.ios, android: icon.android, web: icon.android }} size={21} tintColor={category === value ? EDITORIAL_COLORS.paper : EDITORIAL_COLORS.taupe} fallback={<Text style={[styles.categoryIcon, category === value && styles.categoryTextActive]}>{['⌖', '♨', '▱', '✈', '♡'][index]}</Text>} /><Text style={[styles.categoryText, category === value && styles.categoryTextActive]}>{value}</Text></Pressable>;
    })}</View>
    <View style={styles.searchRow}><TextInput style={styles.searchInput} value={query} onChangeText={setQuery} onSubmitEditing={() => void search()} placeholder="地點、區域或關鍵字" placeholderTextColor={EDITORIAL_COLORS.taupe} returnKeyType="search" /><Pressable accessibilityRole="button" style={styles.searchButton} onPress={() => void search()}><Text style={styles.searchButtonText}>{searching ? '…' : '搜尋'}</Text></Pressable></View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>{GUIDE_FILTERS.map((value) => <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: filter === value }} onPress={() => setFilter(value)} style={[styles.filter, filter === value && styles.filterActive]}><Text style={[styles.filterText, filter === value && styles.filterTextActive]}>{value}</Text></Pressable>)}</ScrollView>
    {category === '收藏' ? <>
      <Text style={styles.sectionTitle}>已收藏地點　{savedPlaces.length}</Text>
      {savedPlaces.length === 0 ? <View style={styles.empty}><Text style={styles.emptyTitle}>收藏你的旅行靈感</Text><Text style={styles.muted}>先搜尋地點，收藏後就能排進行程。</Text></View> : savedPlaces.map((place) => <SavedGuideCard key={place.id} place={place} />)}
    </> : <>
      <Text style={styles.sectionTitle}>{query.trim() ? '搜尋結果' : `${context.trip.destination || '目的地'}・${category}`}</Text>
      {searching ? <View style={styles.loading}><ActivityIndicator color={EDITORIAL_COLORS.terracotta} /><Text style={styles.muted}>小狗正在找好去處…</Text></View> : null}
      {message ? <Text accessibilityRole="alert" style={styles.notice}>{message}</Text> : null}
      {!searching && visibleResults.length === 0 ? <View style={styles.empty}><Text style={styles.emptyTitle}>目前沒有符合的地點</Text><Text style={styles.muted}>可調整分類或條件，也可以新增自己的靈感。</Text><View style={styles.manualRow}><TextInput value={manualTitle} onChangeText={setManualTitle} placeholder="輸入地點名稱" style={styles.manualInput} /><Pressable style={styles.smallPrimary} disabled={busyId === 'manual'} onPress={() => void addManualPlace()}><Text style={styles.primaryText}>新增收藏</Text></Pressable></View></View> : null}
      {visibleResults.map((place) => <GuideCard key={place.id} place={place} busy={busyId === place.id} onSave={() => void savePlace(place)} onSchedule={() => void schedulePlace(place)} />)}
    </>}
    <Pressable style={styles.addButton} onPress={() => { setCategory('收藏'); setManualTitle(''); }}><Text style={styles.addButtonText}>＋ 新增靈感地點</Text></Pressable>
  </View>;
}

function GuideCard({ place, busy, onSave, onSchedule }: { place: GlobalPlaceSearchResult; busy: boolean; onSave: () => void; onSchedule: () => void }) {
  const image = place.imageUrl ?? place.photoUrl ?? null;
  const mapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${place.title} ${place.address}`)}`;
  const guideUrl = `https://www.google.com/search?q=${encodeURIComponent(`${place.title} 官方網站 旅遊攻略`)}`;
  return <View style={styles.placeCard}>
    <View style={styles.placeTitleRow}><Text numberOfLines={2} style={styles.placeTitle}>{place.title}</Text><Pressable accessibilityRole="button" accessibilityLabel={`收藏${place.title}`} onPress={onSave} disabled={busy}><Text style={styles.bookmark}>♧</Text></Pressable></View>
    <View style={styles.placeMain}>{image ? <Image source={{ uri: image }} style={styles.placeImage} /> : <View style={[styles.placeImage, styles.noPhoto]}><Text style={styles.noPhotoIcon}>⌖</Text><Text style={styles.noPhotoText}>暫無照片</Text></View>}<View style={styles.metrics}><Metric label="開放時間" value="待確認" /><Metric label="門票費用" value="待確認" /><Metric label="建議停留" value={place.estimatedDurationMinutes ? `${Math.round(place.estimatedDurationMinutes / 30) / 2} 小時` : '—'} /></View></View>
    <Text numberOfLines={2} style={styles.address}>{place.address || '地址待補充'}</Text>
    <View style={styles.placeActions}><Pressable style={styles.cardAction} onPress={() => void Linking.openURL(mapUrl)}><Text style={styles.actionText}>⌖ 開啟地圖</Text></Pressable><Pressable style={styles.cardAction} onPress={() => void Linking.openURL(guideUrl)}><Text style={styles.actionText}>◎ 官方資訊</Text></Pressable><Pressable style={[styles.cardAction, styles.primaryCardAction]} onPress={onSchedule} disabled={busy}><Text style={styles.primaryText}>{busy ? '處理中…' : '＋ 排入行程'}</Text></Pressable></View>
  </View>;
}

function SavedGuideCard({ place }: { place: TripPlace }) {
  const mapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${place.title} ${place.address ?? ''}`)}`;
  return <View style={styles.placeCard}><View style={styles.placeTitleRow}><Text style={styles.placeTitle}>{place.title}</Text><Text style={styles.bookmark}>♧</Text></View><Text style={styles.address}>{place.address || '地址待補充'}</Text><View style={styles.placeActions}><Pressable style={[styles.cardAction, styles.primaryCardAction]} onPress={() => void Linking.openURL(mapUrl)}><Text style={styles.primaryText}>⌖ 開啟地圖</Text></Pressable><Pressable style={styles.cardAction} onPress={() => Alert.alert('地點資訊', '可在行程頁的靈感收藏庫編輯或安排日期。')}><Text style={styles.actionText}>查看收藏</Text></Pressable></View></View>;
}

function Metric({ label, value }: { label: string; value: string }) { return <View style={styles.metric}><Text style={styles.metricValue}>{value}</Text><Text style={styles.metricLabel}>{label}</Text></View>; }

export default function GuideScreen() {
  return <TripModuleLayout active="guide" title="旅行攻略" eyebrow="EXPLORE TOGETHER">{(context) => <GuidePanel context={context} />}</TripModuleLayout>;
}

const styles = StyleSheet.create({
  content: { gap: 17 },
  categories: { flexDirection: 'row', gap: 8 },
  category: { flex: 1, minWidth: 0, minHeight: 68, alignItems: 'center', justifyContent: 'center', gap: 5, borderRadius: 18, borderWidth: 1, borderColor: EDITORIAL_COLORS.line, backgroundColor: EDITORIAL_COLORS.paper, boxShadow: '0px 3px 10px rgba(53,39,27,0.035)' },
  categoryActive: { backgroundColor: EDITORIAL_COLORS.terracotta, borderColor: EDITORIAL_COLORS.terracotta, boxShadow: '0px 5px 14px rgba(164,95,60,0.18)' },
  categoryIcon: { color: EDITORIAL_COLORS.taupe, fontSize: 19, lineHeight: 22 },
  categoryText: { color: EDITORIAL_COLORS.taupe, fontSize: 10, fontWeight: '700' },
  categoryTextActive: { color: EDITORIAL_COLORS.paper },
  searchRow: { flexDirection: 'row', gap: 9, alignItems: 'center', padding: 7, paddingLeft: 14, borderRadius: 19, borderWidth: 1, borderColor: EDITORIAL_COLORS.line, backgroundColor: EDITORIAL_COLORS.paper, boxShadow: '0px 5px 16px rgba(53,39,27,0.045)' },
  searchInput: { flex: 1, minWidth: 0, minHeight: 48, paddingHorizontal: 6, borderRadius: 13, color: EDITORIAL_COLORS.charcoal, fontSize: 16 },
  searchButton: { minWidth: 88, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: EDITORIAL_COLORS.terracotta },
  searchButtonText: { color: EDITORIAL_COLORS.paper, fontWeight: '800' },
  filterRow: { gap: 6, paddingVertical: 2 },
  filter: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 13, borderRadius: 999, backgroundColor: EDITORIAL_COLORS.sand },
  filterActive: { backgroundColor: EDITORIAL_COLORS.terracottaSoft },
  filterText: { color: EDITORIAL_COLORS.taupe, fontSize: 11, fontWeight: '700' },
  filterTextActive: { color: EDITORIAL_COLORS.charcoal },
  sectionTitle: { color: EDITORIAL_COLORS.charcoal, fontSize: 20, lineHeight: 27, fontWeight: '900', marginTop: 4, letterSpacing: -0.35 },
  placeCard: { padding: 18, borderRadius: 24, borderWidth: 1, borderColor: EDITORIAL_COLORS.line, backgroundColor: EDITORIAL_COLORS.paper, gap: 13, boxShadow: '0px 8px 22px rgba(53,39,27,0.06)' },
  placeTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  placeTitle: { flex: 1, color: EDITORIAL_COLORS.charcoal, fontSize: 18, lineHeight: 24, fontWeight: '900', letterSpacing: -0.2 },
  bookmark: { fontSize: 20, color: EDITORIAL_COLORS.charcoal, paddingHorizontal: 5 },
  placeMain: { flexDirection: 'row', gap: 12 },
  placeImage: { width: 112, minHeight: 122, borderRadius: 17, backgroundColor: EDITORIAL_COLORS.sand },
  noPhoto: { alignItems: 'center', justifyContent: 'center', gap: 3 },
  noPhotoIcon: { color: EDITORIAL_COLORS.taupe, fontSize: 22 },
  noPhotoText: { color: EDITORIAL_COLORS.taupe, fontSize: 9 },
  metrics: { flex: 1, flexDirection: 'row', borderRadius: 16, backgroundColor: EDITORIAL_COLORS.oat, overflow: 'hidden' },
  metric: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 5, paddingHorizontal: 2, borderRightWidth: 1, borderRightColor: EDITORIAL_COLORS.line },
  metricValue: { color: EDITORIAL_COLORS.charcoal, fontSize: 11, fontWeight: '800', textAlign: 'center' },
  metricLabel: { color: EDITORIAL_COLORS.taupe, fontSize: 9, textAlign: 'center' },
  address: { color: EDITORIAL_COLORS.taupe, fontSize: 11, lineHeight: 16 },
  placeActions: { flexDirection: 'row', alignItems: 'center', gap: 7, borderTopWidth: 1, borderTopColor: EDITORIAL_COLORS.line, paddingTop: 11 },
  cardAction: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: EDITORIAL_COLORS.oat },
  primaryCardAction: { backgroundColor: EDITORIAL_COLORS.terracotta },
  actionText: { color: EDITORIAL_COLORS.charcoal, fontSize: 10, fontWeight: '700' },
  primaryText: { color: EDITORIAL_COLORS.paper, fontSize: 10, fontWeight: '800' },
  loading: { minHeight: 100, alignItems: 'center', justifyContent: 'center', gap: 8 },
  muted: { color: EDITORIAL_COLORS.taupe, textAlign: 'center', fontSize: 12 },
  notice: { color: EDITORIAL_COLORS.terracotta, fontSize: 12, backgroundColor: EDITORIAL_COLORS.terracottaSoft, padding: 9, borderRadius: 9 },
  empty: { alignItems: 'center', gap: 7, padding: 16, borderRadius: 14, borderWidth: 1, borderColor: EDITORIAL_COLORS.line, backgroundColor: EDITORIAL_COLORS.paper },
  emptyTitle: { color: EDITORIAL_COLORS.charcoal, fontWeight: '800' },
  manualRow: { width: '100%', flexDirection: 'row', gap: 6 },
  manualInput: { flex: 1, minWidth: 0, minHeight: 42, borderRadius: 9, borderWidth: 1, borderColor: EDITORIAL_COLORS.line, paddingHorizontal: 10, color: EDITORIAL_COLORS.charcoal },
  smallPrimary: { minHeight: 42, justifyContent: 'center', paddingHorizontal: 10, borderRadius: 9, backgroundColor: EDITORIAL_COLORS.terracotta },
  addButton: { minHeight: 50, alignItems: 'center', justifyContent: 'center', borderRadius: 17, borderWidth: 1, borderStyle: 'dashed', borderColor: EDITORIAL_COLORS.terracotta, backgroundColor: 'rgba(240,226,210,0.32)' },
  addButtonText: { color: EDITORIAL_COLORS.terracotta, fontWeight: '800' },
});
