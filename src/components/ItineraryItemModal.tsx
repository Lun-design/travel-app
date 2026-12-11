import React, { useEffect, useRef, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { saveItineraryItem } from '@/lib/itinerary-api';
import { supabase } from '@/lib/supabase';
import { resolveItineraryContext } from '@/lib/itinerary';
import { useActiveTripId } from '@/contexts/ActiveTripContext';
import { ActivityIndicator, Alert, Linking, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { canSaveItineraryItem, submitItineraryItem, type ItineraryItem, type OpeningHours } from '@/lib/itinerary';
import { canAutocompletePlaces, createDebouncedGeocodingSearch, fetchOverpassOpeningHours, getGeocodingAttribution, searchPlaces, type GeocodingResult } from '@/lib/geocoding';
import { fetchGooglePlaceDetails, hasGooglePlacesApiKey, searchGooglePlaces } from '@/lib/google-places';
import { formatFlightTitle, formatTimeHHmm, getFlightDestinationAddress, parseFlightText, parseItineraryNote } from '@/lib/ai-parser';
import { tripDayNumberForDate, tripDayNumbers } from '@/lib/trip-dates';
import { ManualLocationMap } from './ManualLocationMap';
import { OpeningHoursEditor } from './OpeningHoursEditor';
import { EDITORIAL_COLORS } from '@/lib/theme';
import { RESERVATION_TAG_OPTIONS, normalizeReservationTags, type ReservationTag } from '@/lib/reservation-tags';
import { TimePickerField } from './FormPickers';
import { useFormDraft } from '../hooks/useFormDraft';
import { FormDraftNotice } from './FormDraftNotice';
import { FormModalLayout } from './FormModalLayout';
import { getTimeContextLabel } from '@/lib/time-context';
import { resolveGoogleMapsShortUrl } from '@/lib/google-maps-link';

const categories = ['spot', 'food', 'hotel', 'flight', 'trail', 'outdoor'];
type AutoHoursStatus = 'idle' | 'loading' | 'found' | 'missing';

type PastedMapsPlace = { title: string; address: string; latitude?: number; longitude?: number };

/** Extract a useful place query from a pasted Google Maps URL or address. */
function parsePastedPlaceInput(value: string): { query: string; looksLikeAddress: boolean } {
  const input = value.trim();
  if (!input) return { query: '', looksLikeAddress: false };
  if (/^https?:\/\//iu.test(input)) {
    try {
      const url = new URL(input);
      const query = url.searchParams.get('q')
        ?? url.searchParams.get('query')
        ?? url.pathname.match(/\/place\/([^/]+)/iu)?.[1]
        ?? '';
      const decoded = decodeURIComponent(query.replace(/\+/gu, ' ')).trim();
      return { query: decoded, looksLikeAddress: Boolean(decoded) };
    } catch {
      return { query: input, looksLikeAddress: true };
    }
  }
  const looksLikeAddress = /\d.{0,18}(?:路|街|段|巷|弄|號|号|丁目|番地|町)|\b\d{3,6}\b/iu.test(input);
  return { query: input, looksLikeAddress };
}

function parseGoogleMapsPlaceUrl(value: string): PastedMapsPlace | null {
  try {
    const url = new URL(value.trim());
    if (!/(?:^|\.)google\.[a-z.]+$/iu.test(url.hostname)) return null;
    const placePath = url.pathname.match(/\/place\/([^/]+)/iu)?.[1];
    const searchPath = url.pathname.match(/\/maps\/search\/([^/]+)/iu)?.[1];
    const queryText = url.searchParams.get('query') ?? url.searchParams.get('q') ?? '';
    const decode = (text: string) => decodeURIComponent(text.replace(/\+/gu, ' ')).trim();
    const pathText = placePath ?? searchPath ?? '';
    const pathValue = pathText ? decode(pathText) : '';
    const queryValue = queryText ? decode(queryText) : '';
    const isAddress = (text: string) => /\d.{0,18}(?:路|街|段|巷|弄|號|号|丁目|番地|町)|\b\d{3,6}\b/iu.test(text);
    const candidates = [pathValue, queryValue].filter(Boolean);
    const splitAddress = (text: string) => {
      const match = text.match(/^(.+?\d{1,4}\s*[號号])\s*(.+)$/u);
      const possibleTitle = match?.[2]?.trim();
      // Google Maps sometimes joins the address and venue name into one slug
      // (for example, "...思源街16號公館新僑園"). Keep them separate so the
      // required itinerary title is populated instead of leaving Save disabled.
      if (match && possibleTitle && /[A-Za-z\u4e00-\u9fff\u3040-\u30ff]/u.test(possibleTitle)) {
        return { address: match[1].trim(), title: possibleTitle };
      }
      return { address: text, title: '' };
    };
    const splitCandidates = candidates.map(splitAddress);
    const title = candidates.find((text) => !isAddress(text)) ?? splitCandidates.find((part) => part.title)?.title ?? '';
    const address = splitCandidates.find((part) => part.title)?.address
      ?? candidates.find((text) => isAddress(text))
      ?? '';
    const coordinatesText = `${url.pathname}${url.search}${url.hash}`;
    const coordinateMatch = coordinatesText.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/u)
      ?? coordinatesText.match(/!3d(-?\d+(?:\.\d+)?).*?!4d(-?\d+(?:\.\d+)?)/u);
    const latitude = coordinateMatch ? Number(coordinateMatch[1]) : undefined;
    const longitude = coordinateMatch ? Number(coordinateMatch[2]) : undefined;
    const validCoordinates = Number.isFinite(latitude) && Number.isFinite(longitude)
      && Math.abs(latitude!) <= 90 && Math.abs(longitude!) <= 180;
    if (!title && !address && !validCoordinates) return null;
    return { title, address, ...(validCoordinates ? { latitude, longitude } : {}) };
  } catch {
    return null;
  }
}

function isGoogleMapsShortUrl(value: string): boolean {
  try {
    const url = new URL(value.trim());
    return url.hostname.toLocaleLowerCase() === 'maps.app.goo.gl'
      || (url.hostname.toLocaleLowerCase() === 'goo.gl' && url.pathname.toLocaleLowerCase().startsWith('/maps/'));
  } catch {
    return false;
  }
}

type Props = {
  visible: boolean;
  item?: ItineraryItem | null;
  day?: number | null;
  dayIndex?: number | null;
  insertPosition?: number | null;
  tripStartDate?: string;
  tripEndDate?: string;
  tripId?: string;
  userId?: string;
  timezone?: string;
  onClose: () => void;
  onSave?: (data: any) => Promise<void>;
  onSaveAndContinue?: (data: any) => Promise<void>;
  /** Force a full trip read after the mutation so mobile/web clients see the persisted row. */
  onRefresh?: () => Promise<void>;
  onDelete?: () => Promise<void>;
};

export function ItineraryItemModal({ visible, item, day: dayProp, dayIndex, insertPosition, tripStartDate, tripEndDate, tripId, userId, timezone, onClose, onSave, onSaveAndContinue, onRefresh, onDelete }: Props) {
  const route = useLocalSearchParams<{ id?: string | string[]; tripId?: string | string[] }>();
  const activeTripId = useActiveTripId();
  const contextInput = { tripId, itemTripId: item?.trip_id, routeId: route.id, routeTripId: route.tripId, activeTripId, day: dayProp, dayIndex };
  const context = resolveItineraryContext(contextInput);
  const day = context.day;
  const [name, setName] = useState('');
  const [savedAndClosed, setSavedAndClosed] = useState(false);
  useEffect(() => { if (visible) setSavedAndClosed(false); }, [visible]);
  const [address, setAddress] = useState('');
  const [time, setTime] = useState('');
  const [category, setCategory] = useState('spot');
  const [estimatedCost, setEstimatedCost] = useState('');
  const [openingHours, setOpeningHours] = useState<OpeningHours | null>(null);
  const [autoHoursStatus, setAutoHoursStatus] = useState<AutoHoursStatus>('idle');
  const [difficulty, setDifficulty] = useState('');
  const [notes, setNotes] = useState('');
  const [reservationTags, setReservationTags] = useState<ReservationTag[]>([]);
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [photoReference, setPhotoReference] = useState<string | null>(null);
  const [results, setResults] = useState<GeocodingResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchMessage, setSearchMessage] = useState('');
  const [mapsUrlImported, setMapsUrlImported] = useState(false);
  const [mapsShortLink, setMapsShortLink] = useState(false);
  const [mapsResolving, setMapsResolving] = useState(false);
  const [showMore, setShowMore] = useState(false);
  const [showOpeningHours, setShowOpeningHours] = useState(false);
  const [showAiInput, setShowAiInput] = useState(false);
  const [aiInput, setAiInput] = useState('');
  const [aiParsing, setAiParsing] = useState(false);
  const [aiMessage, setAiMessage] = useState('');
  const [parsedDate, setParsedDate] = useState<string | null>(null);
  const [selectedDay, setSelectedDay] = useState(day);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const [saveHovered, setSaveHovered] = useState(false);
  const suppressNextSearch = useRef(false);
  const savingRef = useRef(false);
  const formVersion = useRef(0);
  const searchVersion = useRef(0);
  const nextInsertPosition = useRef<number | null | undefined>(insertPosition);
  const insertionDay = useRef(day);
  const searchController = useRef(createDebouncedGeocodingSearch(searchPlaces, 400));
  const mapsResolveController = useRef<AbortController | null>(null);
  const autocompleteEnabled = canAutocompletePlaces();
  const titleValid = canSaveItineraryItem(name);

  useEffect(() => {
    formVersion.current++;
    searchVersion.current++;
    savingRef.current = false;
    if (!visible) return;
    setName(item?.location_name ?? '');
    setAddress(item?.address ?? '');
    setTime(formatTimeHHmm(item?.time) ?? item?.time ?? '');
    setCategory(item?.category ?? 'spot');
    setEstimatedCost(item?.estimated_cost != null ? String(item.estimated_cost) : '');
    setOpeningHours(item?.opening_hours ?? null);
    setAutoHoursStatus(item?.opening_hours ? 'found' : 'idle');
    setDifficulty(item?.difficulty ?? '');
    setNotes(item?.notes ?? '');
    setReservationTags(normalizeReservationTags(item?.reservation_tags));
    setLat(item?.latitude ?? null);
    setLng(item?.longitude ?? null);
    setPhotoReference(item?.photo_reference ?? item?.photoReference ?? null);
    setResults([]);
    setSearchMessage('');
    setMapsUrlImported(false);
    setMapsShortLink(false);
    setMapsResolving(false);
    setShowMore(Boolean(item));
    setShowOpeningHours(false);
    setShowAiInput(false);
    setAiInput('');
    setAiParsing(false);
    setAiMessage('');
    setParsedDate(null);
    setSelectedDay(item?.day_number ?? day);
    setSaving(false);
    setSaveMessage('');
    setSaveHovered(false);
    nextInsertPosition.current = insertPosition;
    insertionDay.current = day;
    searchController.current.cancel();
    mapsResolveController.current?.abort();
    return () => { formVersion.current++; searchVersion.current++; searchController.current.cancel(); mapsResolveController.current?.abort(); };
    // Day changes after a confirmed save must not erase a continued draft.
  }, [visible, item?.id, context.tripId]);

  useEffect(() => {
    if (!visible) return;
    if (isGoogleMapsShortUrl(name)) {
      const request = ++searchVersion.current;
      searchController.current.cancel();
      mapsResolveController.current?.abort();
      const controller = new AbortController();
      mapsResolveController.current = controller;
      setResults([]);
      setSearching(false);
      setMapsShortLink(true);
      setMapsResolving(true);
      setSearchMessage('正在自動解析 Google Maps 網址…');
      const timer = setTimeout(() => {
        void resolveGoogleMapsShortUrl(name.trim(), controller.signal).then((expandedUrl) => {
          if (request !== searchVersion.current) return;
          setMapsResolving(false);
          if (!applyPastedGoogleMapsUrl(expandedUrl)) {
            setMapsShortLink(true);
            setSearchMessage('已展開網址，但沒有取得可帶入的地點資料。你可以開啟地圖確認地點。');
          } else {
            setMapsShortLink(false);
          }
        }).catch((error: unknown) => {
          if (request !== searchVersion.current || controller.signal.aborted) return;
          setMapsResolving(false);
          setMapsShortLink(true);
          setSearchMessage(error instanceof Error && error.message === 'resolution_timeout'
            ? 'Google Maps 網址解析逾時，請稍後重試或開啟地圖查看。'
            : 'Google Maps 網址暫時無法自動解析，請稍後重試或開啟地圖查看。');
        });
      }, 350);
      return () => { clearTimeout(timer); controller.abort(); };
    }
    if (mapsUrlImported || !autocompleteEnabled) return;
    if (suppressNextSearch.current) {
      suppressNextSearch.current = false;
      return;
    }
    if (name.trim().length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    setSearchMessage('');
    const request = ++searchVersion.current;
    searchController.current.schedule(name, (nextResults) => {
      if (request !== searchVersion.current) return;
      setResults(nextResults);
      setSearching(false);
      setSearchMessage(nextResults.length ? '' : '找不到結果，請確認名稱或手動調整地圖位置。');
    }, (error) => {
      if (request !== searchVersion.current) return;
      setSearching(false);
      setSearchMessage(error instanceof Error ? error.message : '搜尋失敗，請稍後再試。');
    });
    return () => searchController.current.cancel();
  }, [autocompleteEnabled, mapsUrlImported, name, visible]);

  const initialDraft = { name: item?.location_name ?? '', address: item?.address ?? '', time: formatTimeHHmm(item?.time) ?? item?.time ?? '', category: item?.category ?? 'spot', estimatedCost: item?.estimated_cost != null ? String(item.estimated_cost) : '', openingHours: item?.opening_hours ?? null, difficulty: item?.difficulty ?? '', notes: item?.notes ?? '', reservationTags: normalizeReservationTags(item?.reservation_tags), lat: item?.latitude ?? null, lng: item?.longitude ?? null, photoReference: item?.photo_reference ?? item?.photoReference ?? null, selectedDay: item?.day_number ?? day };
  const draftValue = { name, address, time, category, estimatedCost, openingHours, difficulty, notes, reservationTags, lat, lng, photoReference, selectedDay };
  const protection = useFormDraft({ visible: visible && !savedAndClosed, scope: { userId: userId ?? item?.created_by ?? '', tripId: context.tripId, form: 'item', recordId: item?.id ?? 'new' }, initial: initialDraft, value: draftValue, busy: saving, onClose,
    validate: (v) => ['name', 'address', 'time', 'category', 'estimatedCost', 'difficulty', 'notes'].every((k) => typeof v[k] === 'string') && categories.includes(String(v.category)) && Array.isArray(v.reservationTags) && v.reservationTags.every((t) => typeof t === 'string') && typeof v.selectedDay === 'number' && Number.isInteger(v.selectedDay) && v.selectedDay > 0 && (v.lat === null || typeof v.lat === 'number') && (v.lng === null || typeof v.lng === 'number') && (v.photoReference === null || typeof v.photoReference === 'string') && (v.openingHours === null || (typeof v.openingHours === 'object' && !Array.isArray(v.openingHours))),
    onRestore: (data) => {
      const v = data as typeof draftValue;
      searchVersion.current++; searchController.current.cancel(); suppressNextSearch.current = true;
      setName(v.name); setAddress(v.address); setTime(v.time); setCategory(v.category); setEstimatedCost(v.estimatedCost); setOpeningHours(v.openingHours); setDifficulty(v.difficulty); setNotes(v.notes); setReservationTags(normalizeReservationTags(v.reservationTags)); setLat(v.lat); setLng(v.lng); setPhotoReference(v.photoReference); setSelectedDay(v.selectedDay); setShowMore(true); setSearching(false); setResults([]);
    },
  });

  async function search() {
    if (savingRef.current || protection.recovery) return;
    const pasted = parsePastedPlaceInput(name);
    const query = pasted.query;
    if (query.length < 2) {
      setSearchMessage('請輸入至少 2 個字元再搜尋。');
      return;
    }
    if (query !== name.trim()) setName(query);
    searchController.current.cancel();
    const request = ++searchVersion.current;
    setSearching(true);
    setSearchMessage('');
    try {
      // searchPlaces owns provider fallback and request caching. Calling Google
      // directly here would duplicate the debounced request and burn quota.
      const nextResults = await searchPlaces(query);
      if (request !== searchVersion.current) return;
      if (pasted.looksLikeAddress && nextResults[0]?.provider === 'google') {
        await chooseResult(nextResults[0]);
        return;
      }
      setResults(nextResults);
      setSearchMessage(nextResults.length ? '' : '找不到結果，請確認名稱或手動調整地圖位置。');
    } catch (error) {
      if (request !== searchVersion.current) return;
      setSearchMessage(error instanceof Error ? error.message : '搜尋失敗，請稍後再試。');
    } finally {
      if (request === searchVersion.current) setSearching(false);
    }
  }

  function applyPastedGoogleMapsUrl(value: string): boolean {
    const place = parseGoogleMapsPlaceUrl(value);
    if (!place) return false;
    searchVersion.current++;
    searchController.current.cancel();
    setSearching(false);
    setResults([]);
    setName(place.title);
    if (place.address) setAddress(place.address);
    if (place.latitude !== undefined && place.longitude !== undefined) {
      setLat(place.latitude);
      setLng(place.longitude);
    }
    setShowMore(true);
    setMapsUrlImported(true);
    setSearchMessage(place.title
      ? '已從 Google Maps 網址帶入景點名稱與可取得的地點資料。'
      : '已從 Google Maps 網址帶入地址或座標，請補上景點名稱。');
    return true;
  }

  async function openAddressInMaps() {
    const rawInput = name.trim();
    if (/^https?:\/\//iu.test(rawInput)) {
      try {
        await Linking.openURL(rawInput);
      } catch {
        setSearchMessage('無法開啟 Google Maps，請稍後再試；你的輸入內容已保留。');
      }
      return;
    }
    const query = parsePastedPlaceInput(name).query.trim();
    if (!query) return;
    try {
      await Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`);
    } catch {
      setSearchMessage('無法開啟 Google Maps，請稍後再試；你的輸入內容已保留。');
    }
  }

  function useSearchTextAsAddress() {
    const query = parsePastedPlaceInput(name).query.trim();
    if (!query) return;
    searchVersion.current++;
    searchController.current.cancel();
    setSearching(false);
    setResults([]);
    setName('');
    setAddress(query);
    setShowMore(true);
    setSearchMessage('地址已帶入，請輸入景點名稱後儲存。');
  }

  async function chooseResult(result: GeocodingResult): Promise<boolean> {
    if (savingRef.current) return false;
    const request = ++searchVersion.current;
    let selectedResult = result;
    if (result.provider === 'google' && result.googlePlaceId) {
      setSearching(true);
      setSearchMessage('正在載入 Google Places 詳細資料…');
      try {
        selectedResult = await fetchGooglePlaceDetails(result.googlePlaceId);
        if (request !== searchVersion.current) return false;
      } catch (error) {
        if (request !== searchVersion.current) return false;
        console.error('[ItineraryItemModal] Google Place details lookup failed', error);
        setSearching(false);
        setSearchMessage('Google 景點詳細資料取得失敗，請稍後再試或改用其他結果。');
        return false;
      }
      setSearching(false);
    }
    suppressNextSearch.current = true;
    setName(selectedResult.title);
    setAddress(selectedResult.displayName);
    setLat(Number.isFinite(selectedResult.latitude) ? selectedResult.latitude : null);
    setLng(Number.isFinite(selectedResult.longitude) ? selectedResult.longitude : null);
    setPhotoReference(selectedResult.photoReference ?? null);
    setOpeningHours(selectedResult.openingHours ?? null);
    setAutoHoursStatus(selectedResult.openingHours ? 'found' : 'idle');
    setResults([]);
    if (selectedResult.openingHours) {
      setSearchMessage('已自動帶入地圖與營業時間。');
      return true;
    }
    if (selectedResult.provider === 'google') {
      setAutoHoursStatus('missing');
      setSearchMessage('Google 尚未提供營業時間，您可以在下方手動設定。');
      return true;
    }
    try {
      const overpassHours = await fetchOverpassOpeningHours(selectedResult);
      if (request !== searchVersion.current) return false;
      if (overpassHours) {
        setOpeningHours(overpassHours);
        setAutoHoursStatus('found');
        setSearchMessage('已透過 OSM 補充帶入營業時間。');
      } else {
        setAutoHoursStatus('missing');
        setSearchMessage('已自動帶入地圖位置；未找到營業時間，可手動設定。');
      }
    } catch (error) {
      if (request !== searchVersion.current) return false;
      console.error('[ItineraryItemModal] Overpass opening-hours lookup skipped', error);
      setAutoHoursStatus('missing');
      setSearchMessage('已帶入地圖位置；營業時間查詢暫時不可用，可手動設定。');
    }
    return true;
  }

  async function save(keepOpen = false) {
    if (savingRef.current || protection.recovery) return;
    const operation = formVersion.current;
    if (!titleValid) {
      setSaveMessage('請先輸入景點名稱再儲存');
      Alert.alert('欄位未完成', '請輸入景點名稱。');
      return;
    }
    const safeDay = Number.isFinite(selectedDay) && selectedDay > 0 ? Math.trunc(selectedDay) : 1;
    const payload = {
      ...(item?.id ? { id: item.id } : {}),
      trip_id: resolveItineraryContext(contextInput).tripId,
      created_by: item?.created_by || userId || '',
      day_number: safeDay,
      position: item?.position ?? (safeDay === insertionDay.current ? nextInsertPosition.current ?? undefined : undefined),
      location_name: name.trim(),
      address: address.trim() || null,
      time: formatTimeHHmm(time) ?? (time.trim() || null),
      category,
      // Stay duration is intentionally no longer user-editable. Clearing the
      // legacy column keeps existing rows from reappearing as constraints in
      // other clients while preserving the column for old imports/exports.
      duration_minutes: null,
      ...(estimatedCost.trim() ? { estimated_cost: Number(estimatedCost.replace(/,/g, '')) } : {}),
      opening_hours: openingHours,
      difficulty: category === 'trail' ? difficulty || null : null,
      notes: notes.trim() || null,
      latitude: lat,
      longitude: lng,
      photo_reference: photoReference,
      reservation_tags: reservationTags,
    };

    savingRef.current = true;
    searchVersion.current++; searchController.current.cancel(); setSearching(false); setAiParsing(false);
    setSaving(true);
    try {
      const persist = keepOpen && onSaveAndContinue ? onSaveAndContinue : onSave;
      const submitted = await submitItineraryItem(payload, persist, async (safePayload) => {
        if (!safePayload.trip_id) throw new Error('找不到行程 ID (Trip ID missing)');
        const { data, error } = await supabase.auth.getUser();
        if (error) throw error;
        if (!data.user) throw new Error('請先登入再儲存景點。');
        await saveItineraryItem({ ...safePayload, created_by: item?.created_by || data.user.id }, { offlineScope: { tripId: safePayload.trip_id, userId: data.user.id } });
      });
      if (!submitted) { setSaveMessage('請輸入景點名稱。'); return; }
      protection.markSaved(keepOpen ? { ...initialDraft, name: '', address: '', time: '', category: 'spot', estimatedCost: '', openingHours: null, difficulty: '', notes: '', reservationTags: [], lat: null, lng: null, photoReference: null, selectedDay: safeDay } : undefined);
      if (operation !== formVersion.current) return;
      let refreshFailed = false;
      try { await onRefresh?.(); }
      catch (error) { refreshFailed = true; console.error('[ItineraryItemModal] refresh failed after confirmed save', error); }
      if (operation !== formVersion.current) return;
      if (keepOpen && !item) {
        if (safeDay === insertionDay.current && nextInsertPosition.current != null) nextInsertPosition.current++;
        searchController.current.cancel();
        searchVersion.current++;
        setSearching(false); setAiParsing(false);
        setName(''); setAddress(''); setTime(''); setCategory('spot'); setEstimatedCost('');
        setOpeningHours(null); setAutoHoursStatus('idle'); setDifficulty(''); setNotes('');
        setReservationTags([]); setLat(null); setLng(null); setPhotoReference(null);
        setResults([]); setSearchMessage(''); setParsedDate(null); setAiInput(''); setAiMessage('');
        setShowAiInput(false); setShowOpeningHours(false); setShowMore(false);
        setSaveMessage(`已儲存，可繼續新增${refreshFailed ? '（清單同步稍後重試）' : ''}`);
        return;
      }
      setSavedAndClosed(true);
      if (typeof onClose === 'function') {
        try { onClose(); } catch (closeError) { console.error('[ItineraryItemModal] close failed after save', closeError); }
      }
    } catch (error) {
      if (operation !== formVersion.current) return;
      console.error('[ItineraryItemModal] save failed', error);
      setSaveMessage(error instanceof Error && error.message ? error.message : '景點儲存失敗，請稍後再試');
      const message = error instanceof Error && error.message ? error.message : '景點儲存失敗，請稍後再試。';
      Alert.alert('儲存失敗', message);
    } finally {
      if (operation === formVersion.current) { savingRef.current = false; setSaving(false); }
    }
  }

  function syncParsedDate(date: string | null): { status: 'none' | 'mapped' | 'unavailable' | 'outside'; day: number | null } {
    if (!date) return { status: 'none', day: null };
    setParsedDate(date);
    if (!tripStartDate) return { status: 'unavailable', day: null };
    const mappedDay = tripDayNumberForDate(date, tripStartDate, tripEndDate);
    if (!mappedDay) return { status: 'outside', day: null };
    setSelectedDay(mappedDay);
    return { status: 'mapped', day: mappedDay };
  }

  async function parseAiInput() {
    if (savingRef.current) return;
    const text = aiInput.trim();
    if (!text) {
      setAiMessage('請先貼上航班簡訊或輸入行程速記');
      return;
    }

    setAiParsing(true);
    setAiMessage('');
    setParsedDate(null);
    const flight = parseFlightText(text);
    if (flight) {
      const dateResult = syncParsedDate(flight.departureDate);
      suppressNextSearch.current = true;
      setCategory('flight');
      setSearchMessage('');
      setResults([]);
      setName(formatFlightTitle(flight));
      setTime(formatTimeHHmm(flight.departureTime) ?? '');
      setAddress(getFlightDestinationAddress(flight) ?? '');
      if (flight.confirmationCode) setNotes(`確認碼：${flight.confirmationCode}`);
      const dateLabel = flight.departureDate ? `（${flight.departureDate}）` : '';
      const dateWarning = dateResult.status === 'outside' ? '；日期不在目前行程範圍，請確認 Day' : dateResult.status === 'unavailable' ? '；請確認此日期對應的 Day' : '';
      setAiMessage(`已解析航班 ${flight.flightNumber}${dateLabel}${flight.confirmationCode ? '，確認碼已寫入備註' : ''}${dateWarning}`);
      setAiParsing(false);
      return;
    }

    const note = parseItineraryNote(text);
    if (!note) {
      setAiMessage('無法辨識這段內容，請輸入包含日期、時間或景點的自然語句');
      setAiParsing(false);
      return;
    }

    const dateResult = syncParsedDate(note.date);
    if (note.time) setTime(formatTimeHHmm(note.time) ?? '');
    const locationName = note.locationName?.trim();
    if (!locationName) {
      const dateLabel = note.date ? `（日期：${note.date}）` : '';
      setAiMessage(note.time ? `已解析時間 ${note.time}${dateLabel}，但找不到景點名稱` : (note.date ? `已解析日期 ${note.date}，但找不到景點名稱` : '找不到可用的景點名稱'));
      setAiParsing(false);
      return;
    }

    suppressNextSearch.current = true;
    setName(locationName);
    setResults([]);
    setSearching(true);
    let request = ++searchVersion.current;
    try {
      const choices = hasGooglePlacesApiKey() ? await searchGooglePlaces(locationName) : await searchPlaces(locationName);
      if (request !== searchVersion.current) return;
      if (!choices.length) {
        setAiMessage(`找不到「${locationName}」，請手動調整地點或重新輸入`);
        return;
      }
      const applying = chooseResult(choices[0]);
      request = searchVersion.current;
      const applied = await applying;
      if (request !== searchVersion.current) return;
      if (applied) {
        const dateLabel = note.date ? `（${note.date}${dateResult.status === 'mapped' && dateResult.day ? `，已套用 Day ${dateResult.day}` : dateResult.status === 'outside' ? '，不在目前行程範圍' : '，請確認對應 Day'}）` : '';
        setAiMessage(`已帶入「${locationName}」的地址、座標與營業時間${dateLabel}`);
      } else {
        setAiMessage(`已解析「${locationName}」，但無法取得地點詳細資料`);
      }
    } catch (error) {
      if (request !== searchVersion.current) return;
      console.error('[ItineraryItemModal] AI place lookup failed', error);
      setAiMessage('景點搜尋失敗，請檢查網路或改用手動搜尋');
    } finally {
      if (request === searchVersion.current) { setSearching(false); setAiParsing(false); }
    }
  }

  const attribution = getGeocodingAttribution(results);

  const footer = <View pointerEvents="auto" style={styles.actions}>
    <Pressable accessibilityRole="button" accessibilityLabel="取消景點編輯" disabled={saving} onPress={protection.requestClose}><Text style={styles.cancel}>取消</Text></Pressable>
    {!item && onSaveAndContinue ? <Pressable accessibilityRole="button" accessibilityLabel="儲存並新增下一筆" disabled={!titleValid || saving || !!protection.recovery} onPress={() => void save(true)} style={[styles.chip, saving && styles.saveDisabled]}><Text style={styles.moreText}>儲存並新增下一筆</Text></Pressable> : null}
    {item && onDelete ? <Pressable disabled={saving} onPress={() => Alert.alert('刪除景點', '確定要刪除這個景點嗎？', [{ text: '取消' }, { text: '刪除', style: 'destructive', onPress: onDelete }])}><Text style={styles.delete}>刪除</Text></Pressable> : null}
    <Pressable accessibilityRole="button" accessibilityLabel="儲存景點" onHoverIn={() => setSaveHovered(true)} onHoverOut={() => setSaveHovered(false)} style={({ pressed }) => [styles.save, saveHovered && styles.saveHover, pressed && styles.savePressed, (!titleValid || saving || !!protection.recovery) && styles.saveDisabled]} onPress={() => void save()} disabled={!titleValid || saving || !!protection.recovery}>{saving ? <ActivityIndicator color="white" /> : <Text style={styles.white}>儲存</Text>}</Pressable>
  </View>;
  return <Modal visible={visible && !savedAndClosed} animationType="slide" onRequestClose={protection.requestClose}>
    <FormModalLayout contentStyle={styles.container} footer={footer} blocked={saving || !!protection.recovery} notice={<FormDraftNotice protection={protection} />}>
      <Text style={styles.kicker}>DAY {selectedDay}</Text>
      <Text style={styles.title}>{item ? '編輯景點／活動' : '新增景點／活動'}</Text>
      {!item ? <Text style={styles.hoursHint}>先填名稱與天數即可儲存，其他資料可稍後補上。</Text> : null}
      {!item ? <><Text style={styles.label}>安排天數</Text><ScrollView horizontal showsHorizontalScrollIndicator={false}><View style={styles.chips}>{tripDayNumbers(tripStartDate ?? '', tripEndDate ?? '').map((value) => <Pressable key={value} accessibilityRole="button" accessibilityLabel={`選擇 Day ${value}`} accessibilityState={{ selected: selectedDay === value }} disabled={saving} onPress={() => setSelectedDay(value)} style={[styles.chip, selectedDay === value && styles.selected]}><Text style={selectedDay === value ? styles.white : styles.chipText}>{`Day ${value}`}</Text></Pressable>)}</View></ScrollView></> : null}

      <Text style={styles.label}>景點名稱</Text>
      <Pressable accessibilityRole="button" style={styles.aiToggle} onPress={() => { setShowAiInput((current) => !current); setAiMessage(''); }}>
        <Text style={styles.aiToggleText}>{showAiInput ? '收起 AI 快捷輸入' : '✨ AI 快捷輸入'}</Text>
      </Pressable>
      {showAiInput ? <View style={styles.aiPanel}>
        <Text style={styles.aiHint}>貼上航班簡訊、預訂單或行程速記</Text>
        <TextInput
          multiline
          value={aiInput}
          onChangeText={setAiInput}
          placeholder="例如：明天下午2點去吃饗食天堂"
          style={[styles.input, styles.aiInput]}
          textAlignVertical="top"
        />
        <Pressable accessibilityRole="button" style={[styles.aiParseButton, aiParsing && styles.aiParseButtonDisabled]} onPress={() => void parseAiInput()} disabled={aiParsing}>
          {aiParsing ? <ActivityIndicator color="white" /> : <Text style={styles.white}>解析並帶入</Text>}
        </Pressable>
        {aiMessage ? <Text style={styles.aiMessage}>{aiMessage}</Text> : null}
      </View> : null}
      <View style={styles.searchRow}>
      <TextInput editable={!saving} style={[styles.input, styles.flex]} placeholder="例如：台北 101 或 Google Maps 網址" value={name} onChangeText={(value) => { searchVersion.current++; searchController.current.cancel(); mapsResolveController.current?.abort(); setMapsResolving(false); setSearching(false); setAiParsing(false); setResults([]); setSearchMessage(''); setMapsUrlImported(false); setMapsShortLink(isGoogleMapsShortUrl(value)); if (!applyPastedGoogleMapsUrl(value)) setName(value); }} onSubmitEditing={() => { if (!mapsUrlImported && !mapsShortLink && !mapsResolving) void search(); }} returnKeyType="search" />
        <Pressable accessibilityRole="button" accessibilityLabel={mapsResolving ? '正在解析 Google Maps 網址' : mapsShortLink ? '開啟 Google Maps 短網址' : mapsUrlImported ? '已從 Google Maps 網址帶入' : '搜尋景點'} style={[styles.search, (mapsUrlImported || mapsShortLink) && styles.searchImported]} onPress={() => { if (mapsShortLink && !mapsResolving) void openAddressInMaps(); else if (!mapsUrlImported && !mapsResolving) void search(); }} disabled={searching || mapsUrlImported || mapsResolving}>{searching || mapsResolving ? <ActivityIndicator color="white" /> : <Text style={styles.white}>{mapsShortLink ? '開啟地圖' : mapsUrlImported ? '已帶入' : '搜尋'}</Text>}</Pressable>
      </View>
      {category !== 'flight' ? <Text style={styles.searchHint}>{mapsResolving ? '正在展開短網址並帶入地點資訊…' : mapsShortLink ? '網址解析失敗時可直接開啟 Google Maps 查看。' : mapsUrlImported ? '已從網址帶入地點資料，不需要再搜尋。' : autocompleteEnabled ? '停止輸入 400ms 後會自動搜尋；也可按搜尋。' : '可按 Enter 或搜尋按鈕查詢 OpenStreetMap。'}</Text> : null}
      {category !== 'flight' && results.length ? <View style={styles.results}>{results.map((result) => <Pressable key={result.id} style={styles.result} onPress={() => chooseResult(result)}><Text style={styles.resultTitle}>{result.title}</Text><Text style={styles.resultAddress} numberOfLines={2}>{result.displayName}</Text>{result.openingHours ? <Text style={styles.resultHours}>✓ 找到營業時間</Text> : null}</Pressable>)}<Text style={styles.attribution}>{attribution}</Text></View> : null}
      {category !== 'flight' && searchMessage ? <Text style={styles.searchMessage}>{searchMessage}</Text> : null}
      {category !== 'flight' && !searching && !mapsResolving && !results.length && searchMessage && (mapsShortLink || parsePastedPlaceInput(name).looksLikeAddress) ? <View style={styles.addressFallback}>
        <Text style={styles.fallbackHint}>{mapsShortLink ? '這個短網址目前無法讀取可帶入的地點資料，你仍可直接開啟 Google Maps 查看。' : '免費地圖資料沒有找到這個地點。你可以到 Google Maps 查看名稱，再回來手動新增。'}</Text>
        <View style={styles.fallbackActions}>
          <Pressable accessibilityRole="button" style={styles.fallbackSecondary} onPress={() => void openAddressInMaps()}><Text style={styles.fallbackSecondaryText}>{mapsShortLink ? '開啟 Google Maps' : '在 Google Maps 查看'}</Text></Pressable>
          {!mapsShortLink ? <Pressable accessibilityRole="button" style={styles.fallbackPrimary} onPress={useSearchTextAsAddress}><Text style={styles.white}>將文字帶入地址</Text></Pressable> : null}
        </View>
      </View> : null}

      <Pressable accessibilityRole="button" accessibilityLabel="更多景點設定" accessibilityState={{ expanded: showMore }} style={styles.moreButton} onPress={() => setShowMore((current) => !current)}><Text style={styles.moreText}>{showMore ? '收合更多設定' : '更多設定（地址、時間、費用、營業時間）'}</Text></Pressable>
      {showMore ? <View style={styles.morePanel}>
      <Text style={styles.label}>地址</Text>
      <TextInput style={styles.input} placeholder="可由搜尋結果自動帶入" value={address} onChangeText={setAddress} />
      <Text style={styles.label}>開始時間（可選）</Text>
      <TimePickerField label="開始時間" value={time} onChange={setTime} placeholder="09:30" style={styles.input} />
      <Text style={styles.hoursHint}>{getTimeContextLabel({ location_name: name }, timezone)} · 僅標示，不自動換算時間</Text>
      {parsedDate ? <Text style={styles.parsedDateHint}>解析日期：{parsedDate}（儲存時將使用 Day {selectedDay}）</Text> : null}

        <View style={styles.compactFieldRow}>
          <View style={styles.compactField}>
            <Text style={styles.label}>景點類型</Text>
            <View style={styles.chips}>{categories.map((value) => <Pressable key={value} onPress={() => setCategory(value)} style={[styles.chip, category === value && styles.selected]}><Text style={category === value ? styles.white : styles.chipText}>{value}</Text></Pressable>)}</View>
          </View>
          <View style={[styles.compactField, styles.costField]}>
            <Text style={styles.label}>預估費用（TWD）</Text>
            <TextInput style={styles.input} placeholder="例如 300" keyboardType="decimal-pad" value={estimatedCost} onChangeText={setEstimatedCost} />
          </View>
        </View>
        {category === 'trail' ? <><Text style={styles.label}>步道難度</Text><View style={styles.chips}>{['easy', 'moderate', 'hard'].map((value) => <Pressable key={value} onPress={() => setDifficulty(value)} style={[styles.chip, difficulty === value && styles.selected]}><Text style={difficulty === value ? styles.white : styles.chipText}>{value}</Text></Pressable>)}</View></> : null}
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: showOpeningHours }} style={styles.hoursToggle} onPress={() => setShowOpeningHours((current) => !current)}>
          <View style={styles.hoursHeading}><Text style={styles.label}>每週營業時間</Text>{autoHoursStatus === 'loading' ? <Text style={styles.hoursLoading}>正在查詢 OSM 營業時間…</Text> : null}{autoHoursStatus === 'missing' ? <Text style={styles.hoursHint}>ℹ️ 該景點未登錄營業時間，可手動設定</Text> : null}</View>
          <Text style={styles.hoursToggleText}>{showOpeningHours ? '收合' : '展開'}</Text>
        </Pressable>
        {showOpeningHours ? <OpeningHoursEditor value={openingHours} onChange={setOpeningHours} /> : null}
        <Text style={styles.label}>備註</Text>
        <TextInput style={[styles.input, styles.notes]} placeholder="例如：需要預約" multiline value={notes} onChangeText={setNotes} />
        <Text style={styles.label}>預約與景點狀態</Text>
        <View style={styles.chips}>{RESERVATION_TAG_OPTIONS.map((option) => {
          const selected = reservationTags.includes(option.key);
          return <Pressable key={option.key} accessibilityRole="checkbox" accessibilityState={{ checked: selected }} onPress={() => setReservationTags((current) => selected ? current.filter((tag) => tag !== option.key) : [...current, option.key])} style={[styles.chip, selected && styles.selected]}><Text style={selected ? styles.white : styles.chipText}>{option.label}</Text></Pressable>;
        })}</View>
        <Text style={styles.label}>地圖座標</Text>
        <ManualLocationMap latitude={lat} longitude={lng} onChange={(latitude, longitude) => { setLat(latitude); setLng(longitude); }} />
      </View> : null}

      {saveMessage ? <View pointerEvents="none" style={[styles.saveToast, saveMessage.startsWith('已儲存') && { backgroundColor: EDITORIAL_COLORS.terracottaSoft }]}><Text accessibilityLiveRegion="polite" style={[styles.saveToastText, saveMessage.startsWith('已儲存') && { color: EDITORIAL_COLORS.terracotta }]}>{saveMessage}</Text></View> : null}
    </FormModalLayout>
  </Modal>;
}

const styles = StyleSheet.create({
  container: { padding: 24, gap: 10, paddingBottom: 42 },
  kicker: { color: EDITORIAL_COLORS.terracotta, letterSpacing: 1.5, fontWeight: '800' },
  title: { fontSize: 28, fontWeight: '800', color: EDITORIAL_COLORS.charcoal, marginBottom: 5 },
  label: { color: EDITORIAL_COLORS.charcoal, fontSize: 13, fontWeight: '700', marginTop: 6 },
  aiToggle: { minHeight: 44, justifyContent: 'center', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: EDITORIAL_COLORS.terracottaSoft, borderWidth: 1, borderColor: EDITORIAL_COLORS.line, alignSelf: 'flex-start' },
  aiToggleText: { color: EDITORIAL_COLORS.terracotta, fontSize: 13, fontWeight: '800' },
  aiPanel: { borderWidth: 1, borderColor: EDITORIAL_COLORS.line, borderRadius: 12, padding: 12, gap: 9, backgroundColor: EDITORIAL_COLORS.sand },
  aiHint: { color: EDITORIAL_COLORS.taupe, fontSize: 12 },
  aiInput: { minHeight: 88, textAlignVertical: 'top' },
  aiParseButton: { minHeight: 44, justifyContent: 'center', borderRadius: 10, paddingVertical: 11, alignItems: 'center', backgroundColor: EDITORIAL_COLORS.terracotta },
  aiParseButtonDisabled: { opacity: 0.65 },
  aiMessage: { color: EDITORIAL_COLORS.charcoal, fontSize: 12, lineHeight: 17 },
  parsedDateHint: { color: EDITORIAL_COLORS.terracotta, fontSize: 12, fontWeight: '700' },
  input: { minHeight: 48, borderWidth: 1, borderColor: EDITORIAL_COLORS.line, borderRadius: 10, padding: 13, backgroundColor: EDITORIAL_COLORS.paper, fontSize: 15 },
  flex: { flex: 1 },
  searchRow: { flexDirection: 'row', gap: 8 },
  search: { minWidth: 66, minHeight: 48, backgroundColor: EDITORIAL_COLORS.charcoal, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 15 },
  searchImported: { backgroundColor: EDITORIAL_COLORS.terracotta },
  searchHint: { color: EDITORIAL_COLORS.taupe, fontSize: 12 },
  results: { borderWidth: 1, borderColor: EDITORIAL_COLORS.line, borderRadius: 10, overflow: 'hidden', backgroundColor: EDITORIAL_COLORS.paper },
  result: { minHeight: 52, justifyContent: 'center', padding: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: EDITORIAL_COLORS.line },
  resultTitle: { color: EDITORIAL_COLORS.charcoal, fontWeight: '800', marginBottom: 2 },
  resultAddress: { color: EDITORIAL_COLORS.taupe, fontSize: 12, lineHeight: 17 },
  resultHours: { color: '#16a34a', fontSize: 12, fontWeight: '700', marginTop: 4 },
  attribution: { color: '#94a3b8', fontSize: 10, padding: 8, textAlign: 'right' },
  searchMessage: { color: '#475569', fontSize: 12 },
  addressFallback: { gap: 9, padding: 12, borderRadius: 10, backgroundColor: EDITORIAL_COLORS.sand, borderWidth: 1, borderColor: EDITORIAL_COLORS.line },
  fallbackHint: { color: EDITORIAL_COLORS.taupe, fontSize: 12, lineHeight: 18 },
  fallbackActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  fallbackSecondary: { minHeight: 42, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 12, borderRadius: 9, backgroundColor: EDITORIAL_COLORS.paper, borderWidth: 1, borderColor: EDITORIAL_COLORS.line },
  fallbackSecondaryText: { color: EDITORIAL_COLORS.charcoal, fontSize: 12, fontWeight: '700' },
  fallbackPrimary: { minHeight: 42, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 12, borderRadius: 9, backgroundColor: EDITORIAL_COLORS.terracotta },
  moreButton: { minHeight: 44, justifyContent: 'center', marginTop: 5, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 10, backgroundColor: EDITORIAL_COLORS.sand, borderWidth: 1, borderColor: EDITORIAL_COLORS.line },
  moreText: { color: EDITORIAL_COLORS.terracotta, fontWeight: '800' },
  morePanel: { gap: 10, paddingTop: 2 },
  compactFieldRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, width: '100%' },
  compactField: { flex: 1, minWidth: 0, gap: 6 },
  costField: { flexGrow: 0, flexBasis: 132 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 44, justifyContent: 'center', borderRadius: 10, paddingHorizontal: 13, paddingVertical: 9, backgroundColor: EDITORIAL_COLORS.sand },
  selected: { backgroundColor: EDITORIAL_COLORS.terracotta },
  chipText: { color: EDITORIAL_COLORS.charcoal },
  notes: { minHeight: 90, textAlignVertical: 'top' },
  hoursToggle: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, backgroundColor: EDITORIAL_COLORS.sand, borderWidth: 1, borderColor: EDITORIAL_COLORS.line },
  hoursHeading: { flex: 1, minWidth: 0, gap: 4 },
  hoursToggleText: { color: EDITORIAL_COLORS.terracotta, fontSize: 12, fontWeight: '800' },
  hoursLoading: { color: EDITORIAL_COLORS.terracotta, fontSize: 12 },
  hoursHint: { color: EDITORIAL_COLORS.taupe, fontSize: 12, lineHeight: 17 },
  actions: { position: 'relative', zIndex: 9999, elevation: 9999, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: 12, marginTop: 12, paddingTop: 8, backgroundColor: EDITORIAL_COLORS.paper, width: '100%', minHeight: 64 },
  cancel: { color: EDITORIAL_COLORS.taupe, fontWeight: '600', minHeight: 44, paddingVertical: 12 },
  delete: { color: EDITORIAL_COLORS.dangerText, fontWeight: '700', minHeight: 44, paddingVertical: 12 },
  save: { minHeight: 48, justifyContent: 'center', backgroundColor: EDITORIAL_COLORS.terracotta, borderRadius: 10, paddingHorizontal: 20, paddingVertical: 13 },
  saveHover: { backgroundColor: '#815535' },
  savePressed: { opacity: 0.82, transform: [{ scale: 0.98 }] },
  saveDisabled: { opacity: 0.65 },
  saveToast: { alignSelf: 'stretch', marginTop: 8, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 8, backgroundColor: EDITORIAL_COLORS.dangerSoft, borderWidth: 1, borderColor: EDITORIAL_COLORS.line },
  saveToastText: { color: EDITORIAL_COLORS.dangerText, fontSize: 12, fontWeight: '700' },
  white: { color: EDITORIAL_COLORS.paper, fontWeight: '800' },
});
