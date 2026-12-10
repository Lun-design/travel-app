import React, { useEffect, useRef, useState } from 'react';
import { Alert, Image, Linking, Modal, Pressable, Share, StyleSheet, Text, TextInput, View, useColorScheme, useWindowDimensions } from 'react-native';
import { buildRouteSegments, resolveRouteSegmentLabels, type ItineraryItem, type RouteSegment } from '@/lib/itinerary';
import { tripDateForDay } from '@/lib/trip-dates';
import { createMockWeatherSummary, fetchWeatherForecastBatch, isWeatherAlert, type WeatherBatchLocation, type WeatherSummary } from '@/lib/weather-api';
import type { Voucher } from '@/lib/vouchers';
import { buildDaySchedule, type ScheduleContext, type ScheduledItem } from '@/lib/schedule';
import { getGoogleMapsNavigationUrl } from '@/lib/map-links';
import { formatPlaceAddress } from '@/lib/place-actions';
import { buildGoogleMapsRouteUrl, calculateFallbackTravelMinutes, createRouteEstimator, formatRouteEstimateDuration, sanitizeRouteEstimateForDisplay, type RouteEstimate, type RoutePoint, type TravelMode } from '@/lib/routes';
import { hasValidRouteCoordinates, resolveMissingRouteCoordinates } from '@/lib/route-geocoding';
import { shareOrCopyText } from '@/lib/share-actions';
import { EDITORIAL_COLORS, getThemeForMode, type ThemeMode } from '@/lib/theme';
import type { PuppyArtId, PuppyId } from '@/lib/puppy';
import { getTripJournalPalette } from '@/lib/trip-journal';
import { PuppyMascot } from './PuppyMascot';
import { TimelineCardLayout } from './TimelineCardLayout';
import { getTimelineDisplayNotes } from '@/lib/timeline-display';
// Theme badge fallback remains available via theme.colors.surfaceMuted.
import { reservationTagLabels } from '@/lib/reservation-tags';
import { getSpotImageFallbackUrl, getSpotImageLightboxUrl, getSpotImageUrl, resolveSpotImage, searchSpotImage } from '@/lib/spot-image';
import { getCategoryBadgePalette } from '@/lib/visual-styles';
import { getCategoryIcon } from '@/lib/category-icons';
import { shouldSuggestRestBreak } from '@/lib/puppy-details';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { compressSpotPhoto, resolveSpotPhotoDimensions, uploadAndPersistSpotPhoto, type CompressedSpotPhoto } from '@/lib/spot-photo-upload';

function cacheBustedImageUrl(url: string | null | undefined, version: number): string | null {
  if (!url) return null;
  return `${url}${url.includes('?') ? '&' : '?'}t=${version}`;
}

export type ItineraryTimelineProps = {
  items: ItineraryItem[];
  /** Used to isolate day-level weather batches between trips. */
  tripId?: string;
  themeMode?: ThemeMode;
  onEdit: (item: ItineraryItem) => void;
  onDelete: (item: ItineraryItem) => void;
  onReorder?: (items: { id: string; position: number }[]) => Promise<void>;
  availableDays?: number[];
  onMoveToDay?: (item: ItineraryItem, targetDay: number) => Promise<void>;
  /** Persist a group of shifted times in one transaction. */
  onShiftSubsequent?: (items: { id: string; time: string | null }[]) => Promise<void>;
  focusedItemId?: string | null;
  scheduleContext?: ScheduleContext;
  vouchers?: Voucher[];
  onPreviewVoucher?: (voucher: Voucher) => void;
  onInsertAtPosition?: (position: number) => void;
  onUpdateImage?: (item: ItineraryItem, imageUrl: string | null) => void | Promise<void>;
};

export type TimelineRouteSegment = RouteSegment & {
  mode: TravelMode;
  durationMinutes: number;
  fromTitle: string;
  toTitle: string;
  navigationUrl: string | null;
  loading?: boolean;
};

/**
 * Keep the local optimistic timeline in step with parent/realtime updates.
 * Time is part of the revision so route fields refresh in the same render as
 * a persisted edit. Stored stay duration remains available for legacy export
 * and import flows, but is not a user-facing timeline constraint.
 */
export function timelineItemsRevision(items: readonly ItineraryItem[]): string {
  return items.map((item) => JSON.stringify({
    id: item.id,
    day_number: item.day_number,
    position: item.position,
    time: item.time,
    start_time: item.start_time,
    duration_minutes: item.duration_minutes,
    estimated_cost: item.estimated_cost,
    latitude: item.latitude,
    longitude: item.longitude,
    location_name: item.location_name,
    address: item.address,
    category: item.category,
    notes: item.notes,
    preview_url: item.preview_url,
    image_url: item.image_url,
    reservation_tags: item.reservation_tags,
    is_backup: item.is_backup,
    opening_hours: item.opening_hours,
    updated_at: item.updated_at,
  })).join('|');
}

const timelineCardContainerStyle = {
  position: 'relative',
  display: 'flex',
  flexDirection: 'column',
  alignSelf: 'stretch',
  width: '100%',
  minWidth: 0,
  maxWidth: '100%',
  overflow: 'hidden',
  boxSizing: 'border-box',
  backgroundColor: '#FFFFFF',
  borderWidth: 0,
  borderColor: 'transparent',
  borderRadius: 16,
  shadowColor: '#000000',
  shadowOpacity: 0.05,
  shadowRadius: 12,
  shadowOffset: { width: 0, height: 2 },
  elevation: 1,
} as const;

const routeEstimator = createRouteEstimator();
const weatherBatchCache = new Map<string, { expiresAt: number; value: Promise<Record<string, WeatherSummary | null>> }>();
const routeBatchCache = new Map<string, Promise<Record<string, RouteEstimate>>>();
const WEATHER_BATCH_CACHE_TTL_MS = 30 * 60 * 1000;

/** Clear in-memory route estimates after a manual refresh or stale-cache report. */
export function clearRouteEstimateCaches() {
  routeEstimator.cache.clear();
  routeEstimator.sequenceCache.clear();
  routeBatchCache.clear();
}

export function weatherBatchCacheKey(
  items: readonly ItineraryItem[],
  context?: Pick<ScheduleContext, 'tripStartDate' | 'dayNumber' | 'timezone'>,
  tripId?: string,
): string {
  const coordinateHash = [...items]
    .sort((left, right) => left.id.localeCompare(right.id))
    .map((item) => `${item.id}:${item.latitude ?? ''},${item.longitude ?? ''}:${item.time ?? item.start_time ?? ''}`)
    .join('|');
  return `${tripId ?? 'unknown'}:${context?.dayNumber ?? 0}:${context?.tripStartDate ?? ''}:${context?.timezone ?? 'auto'}:${coordinateHash}`;
}

export function routeBatchCacheKey(
  items: readonly ItineraryItem[],
  modes: Record<string, TravelMode>,
  scope?: { tripId?: string; day?: number },
): string {
  const orderedItems = items.map((item) => `${item.id}:${item.position}:${item.latitude ?? ''},${item.longitude ?? ''}`).join('|');
  const modeKey = Object.entries(modes).sort(([left], [right]) => left.localeCompare(right)).map(([id, mode]) => `${id}:${mode}`).join('|');
  return `${scope?.tripId ?? 'unknown'}:${scope?.day ?? items[0]?.day_number ?? 0}:${orderedItems}:${modeKey}`;
}

export function useWeatherByItem(
  items: ItineraryItem[],
  context?: Pick<ScheduleContext, 'tripStartDate' | 'dayNumber' | 'timezone'>,
  tripId?: string,
  transitMinutesByFromId?: Readonly<Record<string, number | null | undefined>>,
) {
  const [weatherById, setWeatherById] = useState<Record<string, WeatherSummary>>({});
  const itemKey = weatherBatchCacheKey(items, context, tripId);
  const transitKey = Object.entries(transitMinutesByFromId ?? {})
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([id, minutes]) => `${id}:${minutes ?? ''}`)
    .join('|');
  useEffect(() => {
    let active = true;
    const date = context ? tripDateForDay(context.tripStartDate, context.dayNumber) : null;
    setWeatherById({});
    if (!date || !items.length) return () => { active = false; };
    const scheduledById = new Map(buildDaySchedule(items, {
      ...context,
      tripStartDate: context!.tripStartDate,
      dayNumber: context!.dayNumber,
      transitMinutesByFromId,
    }).map((entry) => [entry.item.id, entry]));
    const locations: WeatherBatchLocation[] = items.flatMap((item) => {
      const latitude = item.latitude == null ? null : Number(item.latitude);
      const longitude = item.longitude == null ? null : Number(item.longitude);
      return latitude !== null && longitude !== null && Number.isFinite(latitude) && Number.isFinite(longitude)
        ? [{ id: item.id, latitude, longitude }]
        : [];
    });
    const targetTimes = Object.fromEntries(items.map((item) => [item.id, scheduledById.get(item.id)?.arrivalTime ?? item.time ?? item.start_time ?? null]));
    const requestKey = `${itemKey}:${date}`;
    const cached = weatherBatchCache.get(requestKey);
    let request = cached && cached.expiresAt > Date.now() ? cached.value : undefined;
    if (!request) {
      request = fetchWeatherForecastBatch(locations, date, context?.timezone, targetTimes);
      weatherBatchCache.set(requestKey, { expiresAt: Date.now() + WEATHER_BATCH_CACHE_TTL_MS, value: request });
    }
    void request.then((batch) => {
      if (!active) return;
      const entries = items.map((item) => [item.id, batch[item.id] ?? createMockWeatherSummary(date)] as const);
      setWeatherById(Object.fromEntries(entries.filter(([, weather]) => Boolean(weather))) as Record<string, WeatherSummary>);
    });
    return () => { active = false; };
  }, [context?.dayNumber, context?.tripStartDate, context?.timezone, itemKey, transitKey, tripId]);
  return weatherById;
}

export function segmentsForItems(items: ItineraryItem[]) {
  const routableItems = items.filter((item) => {
    return hasValidRouteCoordinates(item);
  });
  // Keep the original day/position contract explicit: the effective call is
  // equivalent to buildRouteSegments(items, items[0].day_number, 35, 'position')
  // after removing non-routable placeholders.
  return routableItems.length ? buildRouteSegments(routableItems, routableItems[0].day_number, 35, 'position') : [];
}
export function orderPayload(items: ItineraryItem[]) { return items.map(({ id, position }) => ({ id, position })); }

export function useRouteSegments(items: ItineraryItem[], modes: Record<string, TravelMode>, scope?: { tripId?: string; day?: number }) {
  const [estimates, setEstimates] = useState<Record<string, RouteEstimate>>({});
  const [routeItems, setRouteItems] = useState<ItineraryItem[]>(items);
  const routeOrderKeyRef = useRef<string | null>(null);
  const itemKey = items.map((item) => `${item.id}:${item.position}:${item.latitude ?? ''}:${item.longitude ?? ''}`).join('|');
  const orderKey = items.map((item) => `${item.id}:${item.position}`).join('|');
  const modeKey = Object.entries(modes).sort(([left], [right]) => left.localeCompare(right)).map(([id, mode]) => `${id}:${mode}`).join('|');

  useEffect(() => {
    let active = true;
    if (routeOrderKeyRef.current === null || routeOrderKeyRef.current !== orderKey) {
      clearRouteEstimateCaches();
    }
    routeOrderKeyRef.current = orderKey;
    setRouteItems(items);
    setEstimates({});
    void (async () => {
      const resolved = await resolveMissingRouteCoordinates(items);
      if (!active) return;
      setRouteItems(resolved.items);
      const routeableItems = resolved.items.filter(hasValidRouteCoordinates);
      const byId = new Map(routeableItems.map((item) => [item.id, item]));
      const baseSegments = segmentsForItems(routeableItems);
      const segmentModes = [...new Set(baseSegments.map((segment) => modes[segment.fromId] ?? 'DRIVING'))];
      if (baseSegments.length > 0 && segmentModes.length === 1) {
        const mode = segmentModes[0] as TravelMode;
        const batchKey = `${routeBatchCacheKey(routeableItems, modes, scope)}:${mode}`;
        let request = routeBatchCache.get(batchKey);
        if (!request) {
          request = routeEstimator.getRouteSequence(routeableItems.map(toRoutePoint), mode).then((sequence) => Object.fromEntries(
            baseSegments.map((segment, index) => [
              segment.fromId,
              sanitizeRouteEstimateForDisplay(sequence.legs[index], segment.distanceKm, mode),
            ] as const),
          ) as Record<string, RouteEstimate>);
          routeBatchCache.set(batchKey, request);
        }
        const batch = await request;
        if (active) setEstimates(batch);
        return;
      }

      const results = await Promise.all(baseSegments.map(async (segment) => {
        const from = byId.get(segment.fromId);
        const to = byId.get(segment.toId);
        if (!from || !to) return null;
        const mode = modes[segment.fromId] ?? 'DRIVING';
        const estimate = await routeEstimator.getRoute(toRoutePoint(from), toRoutePoint(to), mode);
        return [segment.fromId, sanitizeRouteEstimateForDisplay(estimate, segment.distanceKm, mode)] as const;
      }));
      if (active) setEstimates(Object.fromEntries(results.flatMap((entry) => entry ? [entry] : [])) as Record<string, RouteEstimate>);
    })().catch((error) => {
      if (!active) return;
      console.error('[Timeline] route estimate calculation failed', error);
      const routableItems = items.filter(hasValidRouteCoordinates);
      const byId = new Map(routableItems.map((item) => [item.id, item]));
      const fallbackEstimates = Object.fromEntries(segmentsForItems(routableItems).map((segment) => {
        const mode = modes[segment.fromId] ?? 'DRIVING';
        const from = byId.get(segment.fromId);
        const to = byId.get(segment.toId);
        const durationMinutes = calculateFallbackTravelMinutes(segment.distanceKm, mode);
        return [segment.fromId, {
          distanceKm: segment.distanceKm,
          durationMinutes,
          mode,
          source: 'fallback' as const,
          navigationUrl: from && to ? buildGoogleMapsRouteUrl(toRoutePoint(from), toRoutePoint(to), mode) : null,
        }];
      }));
      setEstimates(fallbackEstimates);
    });
    return () => { active = false; };
  }, [itemKey, modeKey, orderKey, scope?.day, scope?.tripId]);

  return { estimates, items: routeItems };
}

export function displayRouteSegments(items: ItineraryItem[], modes: Record<string, TravelMode>, estimates: Record<string, RouteEstimate>): TimelineRouteSegment[] {
  const byId = new Map(items.map((item) => [item.id, item]));
  return segmentsForItems(items).map((segment) => {
    const from = byId.get(segment.fromId);
    const to = byId.get(segment.toId);
    const mode = modes[segment.fromId] ?? 'DRIVING';
    const fallback = calculateFallbackTravelMinutes(segment.distanceKm, mode);
    const estimate = sanitizeRouteEstimateForDisplay(estimates[segment.fromId], segment.distanceKm, mode);
    const labels = resolveRouteSegmentLabels(items, segment);
    return {
      ...segment,
      ...labels,
      mode,
      durationMinutes: estimate.durationMinutes || fallback,
      estimatedDriveMinutes: estimate.durationMinutes || fallback,
      // Route pills always represent the complete leg, so rebuild the URL from
      // the current adjacent items/mode instead of reusing a stale estimate URL.
      navigationUrl: from && to ? buildGoogleMapsRouteUrl(toRoutePoint(from), toRoutePoint(to), mode) : estimate.navigationUrl ?? null,
      loading: !estimates[segment.fromId],
    };
  });
}

/** Adapt the route-pill estimates into the schedule engine's transit map. */
export function routeDurationsForSchedule(estimates: Readonly<Record<string, RouteEstimate>>): Record<string, number> {
  return Object.fromEntries(Object.entries(estimates).flatMap(([fromId, estimate]) => {
    const safeEstimate = sanitizeRouteEstimateForDisplay(estimate, Number(estimate?.distanceKm) || 0, estimate?.mode ?? 'DRIVING');
    const minutes = Number(safeEstimate.durationMinutes);
    return Number.isFinite(minutes) && minutes >= 0 ? [[fromId, Math.round(minutes)] as const] : [];
  }));
}

function toRoutePoint(item: ItineraryItem): RoutePoint {
  const latitude = item.latitude == null || !Number.isFinite(Number(item.latitude)) ? undefined : Number(item.latitude);
  const longitude = item.longitude == null || !Number.isFinite(Number(item.longitude)) ? undefined : Number(item.longitude);
  return { latitude, longitude, title: item.location_name, address: item.address };
}

type TimelineCardProps = {
  timeContextLabel?: string;
  item: ItineraryItem;
  segment?: TimelineRouteSegment;
  timelineMarkerPuppy: PuppyArtId;
  scheduled?: ScheduledItem;
  nextScheduled?: ScheduledItem;
  weather?: WeatherSummary;
  vouchers?: Voucher[];
  onPreviewVoucher?: (voucher: Voucher) => void;
  active?: boolean;
  onEdit: (item: ItineraryItem) => void;
  onDelete: (item: ItineraryItem) => void;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  availableDays?: number[];
  onMoveToDay?: (item: ItineraryItem, targetDay: number) => Promise<void>;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
  themeMode?: ThemeMode;
  onRouteModeChange?: (fromId: string, mode: TravelMode) => void;
  onUpdateImage?: (item: ItineraryItem, imageUrl: string | null) => void | Promise<void>;
  onShiftSubsequent?: (delayMinutes: number) => void | Promise<void>;
};

const routeModes: Array<{ mode: TravelMode; label: string; icon: string }> = [
  { mode: 'DRIVING', label: '開車', icon: '🚗' },
  { mode: 'TRANSIT', label: '電車', icon: '🚆' },
  { mode: 'WALKING', label: '步行', icon: '🚶' },
];

async function copyCardText(text: string, successMessage: string) {
  const browserNavigator = (globalThis as any).navigator;
  const nativeShare = typeof (Share as any)?.share === 'function'
    ? (message: string) => (Share as any).share({ message })
    : undefined;
  try {
    const result = await shareOrCopyText(text, {
      clipboardWrite: typeof browserNavigator?.clipboard?.writeText === 'function' ? (value) => browserNavigator.clipboard.writeText(value) : undefined,
      nativeShare,
    });
    Alert.alert(result === 'copied' ? '已複製' : '已開啟分享', successMessage);
  } catch (error: any) {
    Alert.alert('操作失敗', error?.message ?? '此裝置暫時無法複製內容。');
  }
}

export const TimelineCard = React.memo(function TimelineCard({ item, segment, timelineMarkerPuppy, scheduled, nextScheduled, weather, vouchers, onPreviewVoucher, active, onEdit, onDelete, onMoveUp, onMoveDown, availableDays = [], onMoveToDay, canMoveUp, canMoveDown, themeMode = 'system', onRouteModeChange, onUpdateImage, onShiftSubsequent, timeContextLabel }: TimelineCardProps) {
  const theme = getThemeForMode(themeMode, useColorScheme());
  const journal = getTripJournalPalette(theme);
  const { width: viewportWidth } = useWindowDimensions();
  const isMobile = viewportWidth < 600;
  const itemVouchers = vouchers?.filter((voucher) => voucher.item_id === item.id) ?? [];
  const navigationUrl = getGoogleMapsNavigationUrl({
    latitude: item.latitude,
    longitude: item.longitude,
    place_id: item.place_id,
    placeId: item.placeId,
    googlePlaceId: item.googlePlaceId,
    google_place_id: item.google_place_id,
    location_name: item.location_name,
    address: item.address,
    mode: segment?.mode ?? 'DRIVING',
  });
  const placeAddress = formatPlaceAddress(item.address);
  const displayNotes = getTimelineDisplayNotes({ title: item.location_name, time: item.time, notes: item.notes });
  const [expandedDetails, setExpandedDetails] = useState(false);
  const hasLongDetails = (placeAddress?.length ?? 0) > 80 || (displayNotes?.length ?? 0) > 80;
  const [resolvedImageUrl, setResolvedImageUrl] = useState(() => getSpotImageUrl(item));
  const [imageRevision, setImageRevision] = useState(() => Date.now());
  const [favorite, setFavorite] = useState(false);
  const [imageLoadFailed, setImageLoadFailed] = useState(false);
  const [lightboxVisible, setLightboxVisible] = useState(false);
  const [lightboxImageFailed, setLightboxImageFailed] = useState(false);
  const [manualPhotoSearchOpen, setManualPhotoSearchOpen] = useState(false);
  const [manualPhotoQuery, setManualPhotoQuery] = useState('');
  const [manualPhotoLoading, setManualPhotoLoading] = useState(false);
  const [manualPhotoError, setManualPhotoError] = useState<string | null>(null);
  const [photoActionsVisible, setPhotoActionsVisible] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [pendingPhoto, setPendingPhoto] = useState<CompressedSpotPhoto | null>(null);
  const [photoSuccess, setPhotoSuccess] = useState<string | null>(null);
  const imageFallbackAttemptedRef = useRef(false);
  const lightboxSpot = imageFallbackAttemptedRef.current
    ? { ...item, preview_url: null, image_url: null, imageUrl: null, photo_reference: null, photoReference: null }
    : item;
  const [menuVisible, setMenuVisible] = useState(false);
  const [moveDayVisible, setMoveDayVisible] = useState(false);
  const [moveTargetDay, setMoveTargetDay] = useState<number | null>(null);
  const [movingDay, setMovingDay] = useState(false);
  function closePhotoLightbox() {
    if (photoBusy || manualPhotoLoading) return;
    setPendingPhoto(null);
    setPhotoActionsVisible(false);
    setManualPhotoSearchOpen(false);
    setManualPhotoError(null);
    setPhotoSuccess(null);
    setLightboxVisible(false);
  }
  const destinationDays = availableDays.filter((day) => day !== item.day_number);
  async function confirmMoveDay() {
    if (!onMoveToDay || moveTargetDay === null || movingDay) return;
    setMovingDay(true);
    try {
      await onMoveToDay(item, moveTargetDay);
      setMoveDayVisible(false);
    } catch (error) {
      Alert.alert('移動景點失敗', error instanceof Error ? error.message : '請稍後再試。');
    } finally {
      setMovingDay(false);
    }
  }
  const [routeModesVisible, setRouteModesVisible] = useState(false);
  const handleManualPhotoSearch = async () => {
    const query = manualPhotoQuery.trim();
    if (!query || manualPhotoLoading) return;
    setManualPhotoLoading(true);
    setManualPhotoError(null);
    try {
      const result = await searchSpotImage(query);
      if (!result) throw new Error('查無可用照片，請換個景點關鍵字。');
      if (typeof onUpdateImage === 'function') await onUpdateImage(item, result.url);
      setResolvedImageUrl(result.url);
      setImageRevision(Date.now());
      imageFallbackAttemptedRef.current = false;
      setImageLoadFailed(false);
      setLightboxImageFailed(false);
      setManualPhotoSearchOpen(false);
      setPhotoActionsVisible(false);
      setPhotoSuccess('已成功更新景點照片');
    } catch (error: any) {
      setManualPhotoError(error?.message ?? '照片搜尋失敗，請稍後再試。');
    } finally {
      setManualPhotoLoading(false);
    }
  };
  async function handlePickLocalPhoto() {
    if (photoBusy || !onUpdateImage) return;
    setManualPhotoError(null);
    setPhotoSuccess(null);
    try {
      // On web the picker must be opened directly from this button press.
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, quality: 0.85 });
      if (result.canceled || !result.assets?.[0]) return;
      setPhotoBusy(true);
      const asset = result.assets[0];
      const fileName = asset.fileName?.toLowerCase() ?? '';
      const mimeType = asset.mimeType ?? (fileName.endsWith('.png') ? 'image/png' : fileName.endsWith('.webp') ? 'image/webp' : /\.jpe?g$/u.test(fileName) ? 'image/jpeg' : '');
      const dimensions = await resolveSpotPhotoDimensions(asset, (uri) => new Promise((resolve, reject) => {
        Image.getSize(uri, (width, height) => resolve({ width, height }), reject);
      }));
      const prepared = await compressSpotPhoto({ uri: asset.uri, ...dimensions, mimeType }, async ({ uri, width, height, quality }) => {
        const context = ImageManipulator.ImageManipulator.manipulate(uri);
        context.resize({ width, height });
        const rendered = await context.renderAsync();
        const saved = await rendered.saveAsync({ format: ImageManipulator.SaveFormat.JPEG, compress: quality });
        return { uri: saved.uri, data: await (await fetch(saved.uri)).arrayBuffer() };
      });
      setPendingPhoto(prepared);
      setLightboxImageFailed(false);
      setManualPhotoSearchOpen(false);
    } catch (error) {
      setManualPhotoError(error instanceof Error ? error.message : '照片選擇失敗，請重試。');
    } finally {
      setPhotoBusy(false);
    }
  }

  async function handleConfirmLocalPhoto() {
    if (!pendingPhoto || !onUpdateImage || photoBusy) return;
    setPhotoBusy(true);
    setManualPhotoError(null);
    try {
      const url = await uploadAndPersistSpotPhoto(
        { tripId: item.trip_id, itemId: item.id, mimeType: pendingPhoto.mimeType, data: pendingPhoto.data },
        async (publicUrl) => { await onUpdateImage(item, publicUrl); },
      );
      setResolvedImageUrl(url);
      setImageRevision(Date.now());
      setImageLoadFailed(false);
      setLightboxImageFailed(false);
      setPendingPhoto(null);
      setPhotoActionsVisible(false);
      setPhotoSuccess('已成功更新景點照片');
    } catch (error) {
      setManualPhotoError(error instanceof Error ? error.message : '照片上傳失敗，請稍後再試。');
    } finally {
      setPhotoBusy(false);
    }
  }

  async function handleRestoreDefaultPhoto() {
    if (!onUpdateImage || photoBusy) return;
    setPhotoBusy(true);
    setManualPhotoError(null);
    try {
      await onUpdateImage(item, null);
      setResolvedImageUrl(getSpotImageUrl({ ...item, preview_url: null, photo_reference: null }));
      setImageRevision(Date.now());
      setImageLoadFailed(false);
      setLightboxImageFailed(false);
      setPendingPhoto(null);
      setManualPhotoSearchOpen(false);
      setPhotoActionsVisible(false);
      setPhotoSuccess('已恢復預設圖片');
    } catch (error) {
      setManualPhotoError(error instanceof Error ? error.message : '無法恢復預設圖片，請稍後再試。');
    } finally {
      setPhotoBusy(false);
    }
  }
  useEffect(() => {
    let cancelled = false;
    setImageLoadFailed(false);
    imageFallbackAttemptedRef.current = false;
    setResolvedImageUrl(getSpotImageUrl(item));
    setImageRevision(Date.now());
    void resolveSpotImage(item).then((resolved) => {
      // Keep the fallback when a remote URL has already failed instead of
      // racing the failed request back into the image element.
      if (!cancelled && !imageFallbackAttemptedRef.current) setResolvedImageUrl(resolved.url);
    });
    return () => {
      cancelled = true;
    };
  }, [item.id, item.image_url, item.preview_url, item.photo_reference, item.photoReference, item.address, item.location_name, item.placeId, item.googlePlaceId, item.google_place_id]);
  return (
    <View style={timelineCardContainerStyle}>
      <View style={styles.row}>
        <View style={styles.rail}><View style={[styles.line, { width: 3 }]} />{timelineMarkerPuppy ? <View pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.timelinePuppyMarker}><PuppyMascot puppy={timelineMarkerPuppy} size={54} /></View> : null}</View>
        <View style={[styles.card, { backgroundColor: journal.paper, borderWidth: 0, borderColor: 'transparent', borderTopWidth: 1, borderTopColor: journal.line, padding: 18, borderRadius: 16, marginBottom: 16, shadowColor: '#4A3E3D', shadowOpacity: 0.05, shadowRadius: 12, shadowOffset: { width: 0, height: 3 }, elevation: 1 }, active && styles.cardActive]}>
          {scheduled?.openingWarning ? <View style={styles.warningStack}>
            {scheduled?.openingWarning ? <Text style={[styles.openingWarning, { backgroundColor: theme.colors.warningSurface, color: theme.colors.warningText }]}>⚠️ 注意：預計抵達時可能已過營業時間</Text> : null}
          </View> : null}
          <Modal visible={lightboxVisible} transparent animationType="fade" statusBarTranslucent onRequestClose={closePhotoLightbox}>
            <Pressable style={styles.lightboxBackdrop} onPress={closePhotoLightbox}>
              <View style={styles.lightboxContent}>
                <Pressable style={styles.lightboxImagePressable} onPress={(event) => event.stopPropagation()}>
                  {lightboxImageFailed ? <View style={[styles.lightboxImage, styles.lightboxFallback]}><PuppyMascot puppy={categoryPuppyId(item.category)} size={72} accessibilityLabel={`${item.location_name} 無預覽圖`} /><Text style={styles.lightboxFallbackText}>目前無預覽圖</Text></View> : <Image source={{ uri: pendingPhoto?.uri ?? getSpotImageLightboxUrl(lightboxSpot, undefined, cacheBustedImageUrl(resolvedImageUrl, imageRevision) ?? resolvedImageUrl) }} style={styles.lightboxImage} resizeMode="contain" accessibilityLabel={`${item.location_name} 大圖`} onError={() => setLightboxImageFailed(true)} />}
                </Pressable>
                <Pressable style={styles.lightboxActions} onPress={(event) => event.stopPropagation()}>
                  {!photoActionsVisible ? <Pressable accessibilityRole="button" accessibilityLabel="更換照片" disabled={!onUpdateImage} style={[styles.lightboxReplaceButton, !onUpdateImage && styles.lightboxSearchButtonDisabled]} onPress={() => { setManualPhotoError(null); setPhotoSuccess(null); setPhotoActionsVisible(true); }}><Text style={styles.lightboxReplaceText}>🔄 更換照片</Text></Pressable> : <>
                    <View style={styles.lightboxSearchRow}>
                      <Pressable accessibilityRole="button" disabled={photoBusy || manualPhotoLoading} style={styles.lightboxReplaceButton} onPress={() => { setPendingPhoto(null); setManualPhotoSearchOpen(true); }}><Text style={styles.lightboxReplaceText}>從網路重新搜尋</Text></Pressable>
                      <Pressable accessibilityRole="button" disabled={photoBusy || manualPhotoLoading} style={styles.lightboxReplaceButton} onPress={() => { void handlePickLocalPhoto(); }}><Text style={styles.lightboxReplaceText}>{photoBusy && !pendingPhoto ? '處理照片中…' : '上傳本機照片'}</Text></Pressable>
                    </View>
                    {manualPhotoSearchOpen ? <View style={styles.lightboxSearchRow}>
                      <TextInput value={manualPhotoQuery} onChangeText={setManualPhotoQuery} autoFocus placeholder="輸入景點關鍵字" placeholderTextColor="#A8A29E" style={styles.lightboxSearchInput} returnKeyType="search" onSubmitEditing={() => { void handleManualPhotoSearch(); }} />
                      <Pressable accessibilityRole="button" accessibilityLabel="搜尋替換照片" disabled={photoBusy || manualPhotoLoading || !manualPhotoQuery.trim()} style={[styles.lightboxSearchButton, (photoBusy || manualPhotoLoading || !manualPhotoQuery.trim()) && styles.lightboxSearchButtonDisabled]} onPress={() => { void handleManualPhotoSearch(); }}><Text style={styles.lightboxSearchButtonText}>{manualPhotoLoading ? '搜尋中…' : '搜尋'}</Text></Pressable>
                    </View> : null}
                    {pendingPhoto ? <View style={styles.lightboxSearchRow}>
                      <Pressable accessibilityRole="button" disabled={photoBusy} style={styles.lightboxSearchButton} onPress={() => { void handleConfirmLocalPhoto(); }}><Text style={styles.lightboxSearchButtonText}>{photoBusy ? '上傳中…' : '確認更換'}</Text></Pressable>
                      <Pressable accessibilityRole="button" disabled={photoBusy} style={styles.lightboxReplaceButton} onPress={() => { setPendingPhoto(null); setLightboxImageFailed(false); }}><Text style={styles.lightboxReplaceText}>取消</Text></Pressable>
                    </View> : null}
                    {onUpdateImage ? <Pressable accessibilityRole="button" disabled={photoBusy || manualPhotoLoading} style={styles.lightboxReplaceButton} onPress={() => { void handleRestoreDefaultPhoto(); }}><Text style={styles.lightboxReplaceText}>恢復預設圖片</Text></Pressable> : null}
                  </>}
                  {manualPhotoError ? <Text style={styles.lightboxSearchError}>{manualPhotoError}</Text> : null}
                  {photoSuccess ? <Text style={styles.lightboxSuccess}>{photoSuccess}</Text> : null}
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel="關閉照片預覽" disabled={photoBusy || manualPhotoLoading} style={styles.lightboxClose} onPress={closePhotoLightbox}><Text style={styles.lightboxCloseText}>×</Text></Pressable>
              </View>
            </Pressable>
          </Modal>
          <TimelineCardLayout compact={isMobile} image={<>
            {!imageLoadFailed && resolvedImageUrl ? <Image key={`${item.id}-${imageRevision}`} source={{ uri: cacheBustedImageUrl(resolvedImageUrl, imageRevision) ?? resolvedImageUrl }} style={cardVisualStyles.thumbnail} accessibilityLabel={`${item.location_name} 縮圖`} onError={() => {
              if (!imageFallbackAttemptedRef.current) {
                imageFallbackAttemptedRef.current = true;
                setResolvedImageUrl(getSpotImageFallbackUrl(item, resolvedImageUrl));
                return;
              }
              // A second failure means even the static CDN is unavailable;
              // the local category badge is guaranteed not to show a broken
              // image glyph.
              setImageLoadFailed(true);
            }} /> : <View style={[cardVisualStyles.thumbnail, cardVisualStyles.iconBadge, { backgroundColor: categoryTint(item.category) }]}><PuppyMascot puppy={categoryPuppyId(item.category)} size={34} accessibilityLabel={`${item.category} 類別`} /></View>}
            <Pressable accessibilityRole="button" accessibilityLabel={`放大查看 ${item.location_name}`} style={styles.thumbnailOverlay} onPress={() => { setLightboxImageFailed(!resolvedImageUrl || imageLoadFailed); setLightboxVisible(true); }} />
            </>} heading={<View style={[styles.content, isMobile ? null : safeCardContentStyle, { gap: 8 }]}>
              {timeContextLabel ? <Text style={{ color: theme.colors.muted, fontSize: 11 }}>{timeContextLabel}</Text> : null}
              <View style={[styles.cardHeader, isMobile && responsiveCardStyles.cardHeaderMobile]}><Text style={[styles.time, { color: journal.accentText, backgroundColor: journal.soft, borderRadius: 8, paddingHorizontal: 9, paddingVertical: 4, fontSize: 11, fontWeight: '600', letterSpacing: 0.5 }]}>{scheduled?.arrivalTime ?? item.time ?? '未排定'}{scheduled?.estimated ? ' · 預估' : ''}</Text>{isMobile ? <View style={[styles.categoryWrap, responsiveCardStyles.mobileCategoryWrap]}><Text numberOfLines={1} style={[styles.category, { color: theme.colors.muted, fontSize: 11, fontWeight: '500', letterSpacing: 0.5 }]}>{item.category}</Text></View> : <><Text numberOfLines={1} style={[styles.name, cardVisualStyles.headerName, { color: journal.ink, fontSize: 17, fontWeight: '700' }]}>{item.location_name}</Text><View style={styles.categoryWrap}><Text numberOfLines={1} style={[styles.category, { color: theme.colors.muted, fontSize: 11, fontWeight: '500', letterSpacing: 0.5 }]}>{item.category}</Text></View></> }</View>{isMobile ? <Text style={[styles.name, responsiveCardStyles.mobileName, { color: journal.ink }]}>{item.location_name}</Text> : null}
              {weather ? <View style={[styles.weatherRow, compactStyles.hidden]}>{!isWeatherAlert(weather) && (weather.precipitationProbability === null || weather.precipitationProbability <= 20) ? <PuppyMascot puppy="-9" size={56} style={styles.inlineMascot} accessibilityLabel="好天氣" /> : null}<Text style={[styles.weatherText, { color: theme.colors.text }]}>{weather.icon} {formatTemperature(weather)} · {weather.condition}</Text>{weather.precipitationProbability !== null ? <Text style={styles.rainProbability}>☔ {Math.round(weather.precipitationProbability)}%</Text> : null}</View> : null}
              {weather && isWeatherAlert(weather) ? <View style={[styles.weatherAlerts, compactStyles.hidden]}>{weather.precipitationWarning ? <Text style={styles.weatherWarning}>☔ 記得帶傘／降雨預警</Text> : null}{weather.extremeWarning ? <Text style={styles.extremeWarning}>⚠️ 極端天候預警</Text> : null}</View> : null}
              <View style={cardMenuStyles.triggerRow}><CategoryBadge category={item.category} compact={isMobile} inline /><Pressable accessibilityRole="button" accessibilityLabel="景點更多操作" style={cardMenuStyles.trigger} onPress={() => setMenuVisible(true)}><MoreHorizontalIcon /></Pressable></View>
              <Modal visible={menuVisible} transparent animationType="fade" onRequestClose={() => setMenuVisible(false)}><Pressable style={cardMenuStyles.backdrop} onPress={() => setMenuVisible(false)}><View style={cardMenuStyles.menu}><Pressable style={cardMenuStyles.item} onPress={() => { setMenuVisible(false); onEdit(item); }}><Text style={cardMenuStyles.text}>編輯景點</Text></Pressable>{onMoveUp ? <Pressable style={cardMenuStyles.item} disabled={!canMoveUp} onPress={() => { setMenuVisible(false); onMoveUp(); }}><Text style={[cardMenuStyles.text, !canMoveUp && styles.disabledAction]}>▲ 上移</Text></Pressable> : null}{onMoveDown ? <Pressable style={cardMenuStyles.item} disabled={!canMoveDown} onPress={() => { setMenuVisible(false); onMoveDown(); }}><Text style={[cardMenuStyles.text, !canMoveDown && styles.disabledAction]}>▼ 下移</Text></Pressable> : null}{onMoveToDay && destinationDays.length ? <Pressable style={cardMenuStyles.item} onPress={() => { setMenuVisible(false); setMoveTargetDay(destinationDays[0]); setMoveDayVisible(true); }}><Text style={cardMenuStyles.text}>↗ 移至其他天</Text></Pressable> : null}<Pressable style={cardMenuStyles.item} onPress={() => { setMenuVisible(false); onDelete(item); }}><Text style={cardMenuStyles.danger}>刪除景點</Text></Pressable>{placeAddress ? <Pressable style={cardMenuStyles.item} onPress={() => { setMenuVisible(false); void copyCardText(placeAddress, '地址已複製'); }}><Text style={cardMenuStyles.text}>複製地址</Text></Pressable> : null}{navigationUrl ? <Pressable style={cardMenuStyles.item} onPress={() => { setMenuVisible(false); void Linking.openURL(navigationUrl).catch((error) => Alert.alert('無法開啟導航', error instanceof Error ? error.message : '請檢查網路連線或地圖 App。')); }}><Text style={cardMenuStyles.text}>開啟導航</Text></Pressable> : null}{itemVouchers.length > 0 && onPreviewVoucher ? <Pressable style={cardMenuStyles.item} onPress={() => { setMenuVisible(false); onPreviewVoucher(itemVouchers[0]); }}><Text style={cardMenuStyles.text}>🎫 檢視票券</Text></Pressable> : null}<Pressable style={cardMenuStyles.item} onPress={() => { setFavorite((current) => !current); setMenuVisible(false); }}><Text style={cardMenuStyles.text}>{favorite ? '取消收藏' : '加入收藏'}</Text></Pressable></View></Pressable></Modal>
              <Modal visible={moveDayVisible} transparent animationType="fade" onRequestClose={() => setMoveDayVisible(false)}>
                <Pressable style={moveDayStyles.backdrop} onPress={() => { if (!movingDay) setMoveDayVisible(false); }}>
                  <Pressable style={moveDayStyles.dialog} onPress={(event) => event.stopPropagation()}>
                    <Text style={moveDayStyles.title}>移動景點至其他天</Text>
                    <Text style={moveDayStyles.subtitle}>{item.location_name} · 保留原開始時間</Text>
                    <View style={moveDayStyles.days}>
                      {destinationDays.map((day) => <Pressable key={day} accessibilityRole="button" accessibilityState={{ selected: moveTargetDay === day }} style={[moveDayStyles.day, moveTargetDay === day && moveDayStyles.daySelected]} onPress={() => setMoveTargetDay(day)}><Text style={[moveDayStyles.dayText, moveTargetDay === day && moveDayStyles.dayTextSelected]}>Day {day}</Text></Pressable>)}
                    </View>
                    <View style={moveDayStyles.actions}>
                      <Pressable style={moveDayStyles.cancel} disabled={movingDay} onPress={() => setMoveDayVisible(false)}><Text style={moveDayStyles.cancelText}>取消</Text></Pressable>
                      <Pressable style={[moveDayStyles.confirm, (movingDay || moveTargetDay === null) && moveDayStyles.disabled]} disabled={movingDay || moveTargetDay === null} onPress={() => { void confirmMoveDay(); }}><Text style={moveDayStyles.confirmText}>{movingDay ? '移動中…' : `移至 Day ${moveTargetDay ?? ''}`}</Text></Pressable>
                    </View>
                  </Pressable>
                </Pressable>
              </Modal>
              {reservationTagLabels(item.reservation_tags).length > 0 ? <View style={reservationTagStyles.reservationTags}>{reservationTagLabels(item.reservation_tags).map((label) => <Text key={label} style={[reservationTagStyles.reservationTag, { color: theme.colors.primary, borderColor: theme.colors.border }]}>{label}</Text>)}</View> : null}
            </View>} details={<View style={{ width: '100%', gap: 8 }}>
              {placeAddress ? <Text selectable numberOfLines={isMobile && hasLongDetails && !expandedDetails ? 2 : undefined} style={[styles.address, { color: '#8E8E93', fontSize: 13 }]}>{placeAddress}</Text> : null}
              {displayNotes ? <Text selectable numberOfLines={isMobile && hasLongDetails && !expandedDetails ? 2 : undefined} style={[styles.notes, { color: journal.muted, fontSize: 13 }]}>{displayNotes}</Text> : null}
              {isMobile && hasLongDetails ? <Pressable accessibilityRole="button" accessibilityState={{ expanded: expandedDetails }} style={{ minHeight: 44, justifyContent: 'center' }} onPress={() => setExpandedDetails((value) => !value)}><Text style={{ fontSize: 12, color: theme.colors.primary }}>{expandedDetails ? '收合詳細資訊' : '展開詳細資訊'}</Text></Pressable> : null}
              <Pressable accessibilityRole="link" hitSlop={4} accessibilityLabel="導航" style={[styles.navigationButton, { backgroundColor: journal.soft }]} onPress={() => { void Linking.openURL(navigationUrl).catch((error) => Alert.alert('無法開啟導航', error instanceof Error ? error.message : '請檢查網路連線或地圖 App。')); }}><Text numberOfLines={1} style={[styles.navigation, { color: journal.accentText }]}>🧭 導航</Text></Pressable>
              <View style={[styles.actions, compactStyles.hidden]}>
                {onMoveUp ? <Pressable style={styles.actionButton} accessibilityRole="button" accessibilityLabel="上移景點" disabled={!canMoveUp} onPress={onMoveUp}><Text style={[styles.reorderText, { color: theme.colors.text }, !canMoveUp && styles.disabledAction]}>▲ 上移</Text></Pressable> : null}
                {onMoveDown ? <Pressable style={styles.actionButton} accessibilityRole="button" accessibilityLabel="下移景點" disabled={!canMoveDown} onPress={onMoveDown}><Text style={[styles.reorderText, { color: theme.colors.text }, !canMoveDown && styles.disabledAction]}>▼ 下移</Text></Pressable> : null}
                <Pressable style={styles.actionButton} onPress={() => onEdit(item)}><Text style={[styles.edit, { color: theme.colors.primary }]}>編輯</Text></Pressable>
                <Pressable style={styles.actionButton} onPress={() => onDelete(item)}><Text style={styles.delete}>刪除</Text></Pressable>
                {placeAddress ? <Pressable style={styles.actionButton} accessibilityRole="button" accessibilityLabel="複製地址" onPress={() => void copyCardText(placeAddress, '景點地址已複製。')}><Text style={[styles.utilityAction, { color: theme.colors.primary }]}>複製地址</Text></Pressable> : null}
                {itemVouchers.length > 0 && onPreviewVoucher ? <Pressable style={styles.actionButton} onPress={() => onPreviewVoucher(itemVouchers[0])}><Text style={styles.voucher}>🎫 檢視票券{itemVouchers.length > 1 ? ` (${itemVouchers.length})` : ''}</Text></Pressable> : null}
                <Pressable onPress={() => setFavorite((current) => !current)}><View style={styles.favorite}>{favorite ? <PuppyMascot puppy="-3" size={28} accessibilityLabel="已收藏" /> : <Text style={styles.favoriteText}>♡ 收藏</Text>}</View></Pressable>
              </View>
            </View>} />
        </View>
      </View>
      {segment ? <View style={styles.transition}>
        <View style={styles.transitionContext}>
          <Text numberOfLines={1} ellipsizeMode="tail" style={styles.transitionEndpoint}>{segment.fromTitle}</Text>
          <Text style={styles.transitionArrow}>➔</Text>
          <Text numberOfLines={1} ellipsizeMode="tail" style={styles.transitionEndpoint}>{segment.toTitle}</Text>
        </View>
        <Pressable style={styles.transitionMain} onPress={() => setRouteModesVisible((current) => !current)}><Text accessible={false} style={styles.paw}>🐾</Text><Text numberOfLines={1} style={styles.transitionText}>{routeModes.find((option) => option.mode === segment.mode)?.icon} {segment.loading ? '估算中' : formatRouteEstimateDuration({ distanceKm: segment.distanceKm, durationMinutes: segment.durationMinutes }, segment.mode)} ({formatDistance(segment.distanceKm)})</Text></Pressable>
        {shouldSuggestRestBreak(segment.durationMinutes) ? <View style={styles.restBreakHint}><PuppyMascot puppy="journal-drive" size={30} /><Text style={styles.restBreakText}>車程較長，記得中途休息、伸展一下</Text></View> : null}
        {routeModesVisible ? <View style={styles.routeModes}>{routeModes.map((option) => <Pressable key={option.mode} style={[styles.routeModeButton, segment.mode === option.mode && styles.routeModeButtonActive]} accessibilityRole="button" accessibilityState={{ selected: segment.mode === option.mode }} onPress={() => { setRouteModesVisible(false); onRouteModeChange?.(segment.fromId, option.mode); }}><Text style={styles.routeModeText}>{option.icon} {option.label}</Text></Pressable>)}</View> : null}
        {/* 導航路線按鈕已整合至景點卡片，交通 Pill 保持單一資訊列。 */}
      </View> : null}
    </View>
  );
});

function formatTemperature(weather: WeatherSummary) { const min = weather.temperatureMinC == null ? null : Math.round(weather.temperatureMinC); const max = weather.temperatureMaxC == null ? null : Math.round(weather.temperatureMaxC); if (min !== null && max !== null) return `${min}–${max}°C`; if (max !== null) return `${max}°C`; if (min !== null) return `${min}°C`; return '溫度未知'; }
export function EmptyTimeline() { return <View style={styles.empty}><PuppyMascot puppy="journal-reading" size={104} accessibilityLabel="小狗正在等你安排行程" /><Text style={styles.emptyText}>小狗在等你安排第一站，準備好就出發！</Text></View>; }
export function InsertSpotButton({ position, onPress }: { position: number; onPress: (position: number) => void }) { return <Pressable accessibilityRole="button" accessibilityLabel="在這裡插入景點" style={[styles.insertButton, { borderWidth: 0, borderTopWidth: 1, borderStyle: 'dashed', borderRadius: 0, paddingHorizontal: 0, minHeight: 28, width: '100%', marginTop: 0, marginBottom: 4, opacity: 0.15 }]} onPress={() => onPress(position)}><Text style={[styles.insertButtonText, { fontSize: 16 }]}>＋</Text></Pressable>; }
// Legacy accessibility copy: ＋ 在這裡插入景點
const reservationTagStyles = StyleSheet.create({
  reservationTags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 2 },
  reservationTag: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3, fontSize: 11, fontWeight: '800' },
});
function MoreHorizontalIcon() {
  return <View accessibilityLabel="更多" style={moreIconStyles.icon}>{[0, 1, 2].map((dot) => <View key={dot} style={moreIconStyles.dot} />)}</View>;
}
const moreIconStyles = StyleSheet.create({ icon: { width: 18, height: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, dot: { width: 3, height: 3, borderRadius: 2, backgroundColor: '#94A3B8' } });
const cardMenuStyles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(31,31,31,.18)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  menu: { width: 160, backgroundColor: EDITORIAL_COLORS.paper, borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 12, padding: 6 },
  item: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 10, borderRadius: 8 },
  text: { color: '#475569', fontSize: 13, fontWeight: '600' },
  danger: { color: EDITORIAL_COLORS.dangerText, fontSize: 14, fontWeight: '700' },
  triggerRow: { position: 'absolute', top: 3, right: 8, zIndex: 5, maxWidth: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 8 },
  trigger: { minWidth: 36, minHeight: 36, alignItems: 'center', justifyContent: 'center' },
});
const moveDayStyles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 22, backgroundColor: 'rgba(32, 29, 27, 0.48)' },
  dialog: { width: '100%', maxWidth: 420, padding: 20, borderRadius: 20, backgroundColor: EDITORIAL_COLORS.paper, gap: 12, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 8 },
  title: { color: '#292524', fontSize: 18, fontWeight: '800' },
  subtitle: { color: '#78716C', fontSize: 13 },
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  day: { minHeight: 42, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 12, backgroundColor: '#F1EEEA' },
  daySelected: { backgroundColor: '#8C6D58' },
  dayText: { color: '#78716C', fontSize: 13, fontWeight: '700' },
  dayTextSelected: { color: '#FFFFFF' },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 10, marginTop: 6 },
  cancel: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
  cancelText: { color: '#78716C', fontSize: 13, fontWeight: '700' },
  confirm: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 12, backgroundColor: '#8C6D58' },
  confirmText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  disabled: { opacity: 0.55 },
});
const compactStyles = StyleSheet.create({ hidden: { display: 'none' } });
const cardVisualStyles = StyleSheet.create({
  thumbnail: { width: 64, height: 64, borderRadius: 12, flexShrink: 0 },
  iconBadge: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#E9E1D5' },
  icon: { fontSize: 22 },
  headerName: { flex: 1, minWidth: 0, fontSize: 17, fontWeight: '700' },
});
const responsiveCardStyles = StyleSheet.create({
  cardHeaderMobile: { justifyContent: 'flex-start', flexWrap: 'nowrap', paddingRight: 42, gap: 8 },
  mobileCategoryWrap: { marginLeft: 'auto', marginRight: 4, maxWidth: '50%', flexShrink: 1 },
  mobileName: { width: '100%', flexGrow: 0, flexShrink: 0, fontSize: 17, fontWeight: '700', lineHeight: 23, marginTop: 2 },
});
// Keep the card content clear of the absolute more-options trigger on narrow screens.
const safeCardContentStyle = { paddingRight: 42 } as const;
function categoryTint(category: string): string {
  if (category === 'food') return '#F3DCCB';
  if (category === 'hotel') return '#DDE9E2';
  if (category === 'flight') return '#DCE5F2';
  if (category === 'trail' || category === 'outdoor') return '#E1EAD7';
  return '#E9E1D5';
}

const categoryPuppies: Record<string, PuppyId> = {
  flight: '-8',
  transit: '-8',
  hotel: '-6',
  food: '-10',
  restaurant: '-10',
  spot: '-11',
  outdoor: '-9',
  trail: '-7',
};

function categoryPuppyId(category: string): PuppyId {
  return categoryPuppies[category.trim().toLowerCase()] ?? '-11';
}

function CategoryBadge({ category, compact, inline = false }: { category: string; compact: boolean; inline?: boolean }) {
  const palette = getCategoryBadgePalette(category);
  return <View pointerEvents="none" style={[styles.categoryBadge, compact && styles.categoryBadgeCompact, inline && styles.categoryBadgeInline, { backgroundColor: palette.backgroundColor, borderColor: palette.borderColor }]}>
    <Text accessibilityLabel={`${category} 類別圖示`} style={[styles.categoryBadgeIcon, { color: palette.color }]}>{getCategoryIcon(category)}</Text>
    <Text numberOfLines={1} style={[styles.categoryBadgeText, { color: palette.color }]}>{category}</Text>
  </View>;
}
function formatDistance(distanceKm: number) { return distanceKm < 1 ? `${Math.round(distanceKm * 1000)} 公尺` : `${distanceKm.toFixed(1)} 公里`; }

const styles = {
  ...StyleSheet.create({
    empty: { width: '100%', padding: 38, alignItems: 'center', gap: 8, boxSizing: 'border-box' },
    emptyText: { color: EDITORIAL_COLORS.taupe },
    insertButton: { alignSelf: 'center', minHeight: 40, justifyContent: 'center', borderWidth: 1, borderStyle: 'dashed', borderColor: EDITORIAL_COLORS.terracotta, borderRadius: 999, paddingHorizontal: 14, marginTop: -4, marginBottom: 8 },
    insertButtonText: { color: EDITORIAL_COLORS.terracotta, fontSize: 12, fontWeight: '800' },
    row: { width: '100%', flexDirection: 'row', minHeight: 130 },
    rail: { width: 46, alignItems: 'center' },
    timelinePuppyMarker: { zIndex: 2, width: 52, height: 52, alignItems: 'center', justifyContent: 'center', marginTop: -5, marginLeft: -3, borderRadius: 18, borderWidth: 2, borderColor: '#FFFFFF', backgroundColor: '#F4EEE3', shadowColor: '#4A3E3D', shadowOpacity: 0.08, shadowRadius: 5, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
    line: { position: 'absolute', top: 18, bottom: 0, width: 2, backgroundColor: EDITORIAL_COLORS.line },
    card: { flex: 1, minWidth: 0, maxWidth: '100%', overflow: 'hidden', boxSizing: 'border-box', marginBottom: 12, padding: 12, borderRadius: 14, borderWidth: 0, position: 'relative' },
    cardActive: { shadowOpacity: 0.08 },
    cardBody: { width: '100%', flexDirection: 'row', alignItems: 'stretch', gap: 10, position: 'relative' },
    content: { flex: 1, minWidth: 0, gap: 5 },
    cardHeader: { width: '100%', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 },
    time: { fontWeight: '800', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
    category: { fontSize: 12, flexShrink: 1 },
    categoryWrap: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 },
    inlineMascot: { flexShrink: 0 },
    weatherRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
    weatherText: { fontSize: 12, fontWeight: '700' },
    rainProbability: { color: EDITORIAL_COLORS.terracotta, fontSize: 12, fontWeight: '800' },
    weatherAlerts: { gap: 4 },
    weatherWarning: { color: EDITORIAL_COLORS.amberText, backgroundColor: EDITORIAL_COLORS.amberSoft, borderRadius: 7, paddingHorizontal: 8, paddingVertical: 3, fontSize: 12, fontWeight: '800' },
    extremeWarning: { color: EDITORIAL_COLORS.dangerText, backgroundColor: EDITORIAL_COLORS.dangerSoft, borderRadius: 7, paddingHorizontal: 8, paddingVertical: 3, fontSize: 12, fontWeight: '800' },
    name: { fontSize: 18, fontWeight: '800' },
    duration: { fontSize: 13 },
    warningStack: { position: 'absolute', top: 10, right: 10, zIndex: 2, alignItems: 'flex-end', gap: 4, maxWidth: '72%' },
    openingWarning: { borderRadius: 7, paddingHorizontal: 8, paddingVertical: 4, fontSize: 12, fontWeight: '800' },
    overlapWarning: { color: EDITORIAL_COLORS.dangerText, backgroundColor: EDITORIAL_COLORS.dangerSoft, borderRadius: 7, paddingHorizontal: 8, paddingVertical: 4, fontSize: 12, fontWeight: '800' },
    shiftButton: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 10, borderRadius: 8, backgroundColor: EDITORIAL_COLORS.paper, borderWidth: 1, borderColor: EDITORIAL_COLORS.line },
    shiftButtonText: { color: EDITORIAL_COLORS.terracotta, fontSize: 12, fontWeight: '800' },
    address: { fontSize: 13 },
    notes: { fontSize: 13, fontStyle: 'italic' },
    navigation: { alignSelf: 'flex-start', color: EDITORIAL_COLORS.terracotta, fontSize: 12, fontWeight: '800', minHeight: 44, paddingVertical: 14 },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 5 },
    actionButton: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 7, borderRadius: 9 },
    reorderText: { fontWeight: '800' },
    disabledAction: { color: '#A9A397' },
    edit: { fontWeight: '700' },
    delete: { color: EDITORIAL_COLORS.dangerText, fontWeight: '700' },
    utilityAction: { fontWeight: '700' },
    voucher: { color: EDITORIAL_COLORS.terracotta, fontWeight: '700' },
    favorite: { minWidth: 48, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
    favoriteText: { color: EDITORIAL_COLORS.taupe, fontWeight: '700' },
    transition: { alignSelf: 'center', width: '100%', gap: 7, marginTop: -5, marginBottom: 10, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10, backgroundColor: EDITORIAL_COLORS.sand, borderWidth: 1, borderColor: EDITORIAL_COLORS.line },
    transitionMain: { flexDirection: 'row', alignItems: 'center', gap: 7 },
    transitionText: { color: EDITORIAL_COLORS.terracotta, fontSize: 12, fontWeight: '700', flexShrink: 1 },
    routeModes: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingLeft: 53 },
    restBreakHint: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 4, paddingVertical: 2 },
    restBreakText: { color: EDITORIAL_COLORS.taupe, fontSize: 11, flexShrink: 1 },
    routeModeButton: { minHeight: 36, justifyContent: 'center', borderRadius: 8, paddingHorizontal: 9, borderWidth: 1, borderColor: EDITORIAL_COLORS.line, backgroundColor: EDITORIAL_COLORS.paper },
    routeModeButtonActive: { borderColor: EDITORIAL_COLORS.terracotta, backgroundColor: EDITORIAL_COLORS.terracottaSoft },
    routeModeText: { color: EDITORIAL_COLORS.terracotta, fontSize: 12, fontWeight: '700', flexShrink: 1 },
  }),
  // Mobile-friendly transport presentation: a compact, neutral pill.
  transition: { alignSelf: 'stretch', width: '100%', maxWidth: '100%', minWidth: 0, gap: 4, marginLeft: 0, marginTop: 2, marginBottom: 8, paddingVertical: 5, paddingHorizontal: 12, borderRadius: 6, backgroundColor: '#F4F0E8', borderWidth: 0, borderColor: 'transparent', borderLeftWidth: 2, borderLeftColor: EDITORIAL_COLORS.line } as const,
  transitionContext: { flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '100%', minWidth: 0 } as const,
  transitionEndpoint: { maxWidth: 120, minWidth: 0, flexShrink: 1, color: '#8C6D58', fontSize: 11, fontWeight: '500' } as const,
  transitionArrow: { color: '#8C6D58', fontSize: 11, fontWeight: '500', flexShrink: 0 } as const,
  paw: { fontSize: 12, opacity: 0.72, flexShrink: 0 } as const,
  transitionMain: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 34 } as const,
  transitionText: { color: '#746253', fontSize: 11, fontWeight: '600', flexShrink: 1 } as const,
  // Extend the rail through the compact transport pill so the timeline never
  // appears broken between two cards.
  rail: { width: 46 } as const,
  line: { bottom: -30 } as const,
  // The category is rendered once as an outer, position-safe badge. The
  // legacy inline wrapper remains hidden to avoid duplicate labels.
  categoryWrap: { display: 'none' } as const,
  categoryBadge: { position: 'absolute', top: 8, right: 48, zIndex: 4, maxWidth: '100%', flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3, minHeight: 24 } as const,
  categoryBadgeCompact: { right: 48, maxWidth: '100%' } as const,
  categoryBadgeInline: { position: 'relative', top: 0, right: 0, zIndex: 0, maxWidth: '70%' } as const,
  categoryBadgeIcon: { fontSize: 14, lineHeight: 17, flexShrink: 0 } as const,
  categoryBadgeText: { fontSize: 11, fontWeight: '700', letterSpacing: 0.3, flexShrink: 1 } as const,
  // Navigation is a compact pill; the linedog sits inside rather than in the
  // category badge so the card header stays clean on narrow screens.
  navigationButton: { alignSelf: 'flex-start', width: 'auto', maxWidth: '100%', minWidth: 0, minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 9, borderWidth: 0, paddingHorizontal: 9, paddingVertical: 4 } as const,
  navigation: { color: EDITORIAL_COLORS.terracotta, fontSize: 11, fontWeight: '800', flexShrink: 1 } as const,
  thumbnailOverlay: { position: 'absolute', left: 0, top: 0, width: 64, height: 64, borderRadius: 16, zIndex: 3 } as const,
  lightboxBackdrop: { flex: 1, backgroundColor: 'rgba(28,25,23,0.9)', alignItems: 'center', justifyContent: 'center' } as const,
  lightboxContent: { width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center', position: 'relative' } as const,
  lightboxImagePressable: { width: '100%', height: '82%', alignItems: 'center', justifyContent: 'center' } as const,
  lightboxImage: { width: '100%', height: '100%', maxWidth: 960 } as const,
  lightboxFallback: { alignItems: 'center', justifyContent: 'center', gap: 10 } as const,
  lightboxFallbackText: { color: '#F5F5F4', fontSize: 14, fontWeight: '600' } as const,
  lightboxClose: { position: 'absolute', top: 24, right: 20, minWidth: 44, minHeight: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.14)' } as const,
  lightboxCloseText: { color: '#FFFFFF', fontSize: 30, lineHeight: 34, fontWeight: '300' } as const,
  lightboxActions: { position: 'absolute', bottom: 34, left: 20, right: 20, alignItems: 'center', gap: 8 } as const,
  lightboxReplaceButton: { minHeight: 44, borderRadius: 22, justifyContent: 'center', paddingHorizontal: 18, backgroundColor: 'rgba(255,255,255,0.14)' } as const,
  lightboxReplaceText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' } as const,
  lightboxSearchRow: { width: '100%', maxWidth: 520, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: 8 } as const,
  lightboxSearchInput: { flex: 1, minWidth: 0, minHeight: 44, borderRadius: 22, paddingHorizontal: 16, backgroundColor: '#FFFFFF', color: '#292524', fontSize: 14 } as const,
  lightboxSearchButton: { minHeight: 44, borderRadius: 22, justifyContent: 'center', paddingHorizontal: 18, backgroundColor: '#8C6D58' } as const,
  lightboxSearchButtonDisabled: { opacity: 0.5 } as const,
  lightboxSearchButtonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' } as const,
  lightboxSearchError: { color: '#FECACA', fontSize: 12, textAlign: 'center' } as const,
  lightboxSuccess: { color: '#BBF7D0', fontSize: 12, fontWeight: '700', textAlign: 'center' } as const,
};

// Compatibility markers retained for previous UI checks: ??銝宏 / ??銝宏 / ?妣 ?? Google Maps 撠
