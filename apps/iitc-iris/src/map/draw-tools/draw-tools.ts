import {
  parseIitcDrawToolsLayer,
  serializeIitcDrawToolsLayer,
  type IitcPortalsListEntry,
  type IitcDrawToolsItem,
} from '@iris/iitc-core';
import type {IitcIrisDrawToolsItem, IitcIrisDrawToolsLatLng} from '../../messages';

type DrawToolsMarkerItem = Extract<IitcIrisDrawToolsItem, {type: 'marker'}>;

export interface DrawToolsTarget {
  lat: number;
  lng: number;
  label: string;
}

export interface DrawToolsMarkerPortalInfo {
  title: string;
  team: IitcPortalsListEntry['team'];
  level: number;
}

export type DrawToolsMarkerPortalInfoCache = Record<string, DrawToolsMarkerPortalInfo>;

export interface DrawToolsLinkEndpointLabels {
  from: string;
  to: string;
}

export type DrawToolsMarkerSort = 'nearby' | 'created' | 'team' | 'level' | 'name';

export const DRAW_TOOLS_MARKER_PRESETS = [
  {id: 'white', color: '#ffffff', title: 'Add white marker'},
  {id: 'red', color: '#c34a4a', title: 'Add red marker'},
  {id: 'blue', color: '#4aa8c3', title: 'Add blue marker'},
  {id: 'green', color: '#51c34a', title: 'Add green marker'},
] as const;

export const DRAW_TOOLS_DEFAULT_COLOR = '#a24ac3';

export function getDrawToolsMarkerColor(item: Pick<DrawToolsMarkerItem, 'color'>): string {
  const color = (item.color ?? DRAW_TOOLS_DEFAULT_COLOR).toLowerCase();
  if (/^#[0-9a-f]{3,4}$/.test(color)) {
    return '#' + [...color.slice(1)].map((digit) => digit + digit).join('');
  }
  return color;
}

export function getDrawToolsMarkerColorOptions(items: readonly DrawToolsMarkerItem[]): {value: string; label: string}[] {
  const colors = new Map<string, string>(DRAW_TOOLS_MARKER_PRESETS.map((preset) => [
    preset.color, preset.id.charAt(0).toUpperCase() + preset.id.slice(1),
  ]));
  colors.set(DRAW_TOOLS_DEFAULT_COLOR, 'Purple');
  for (const color of [...new Set(items.map(getDrawToolsMarkerColor))].sort()) {
    if (!colors.has(color)) colors.set(color, color);
  }
  return [...colors].map(([value, label]) => ({value, label}));
}

export function isSupportedDrawToolsItem(item: IitcDrawToolsItem): item is Extract<IitcDrawToolsItem, {type: 'polyline' | 'marker'}> {
  return item.type === 'polyline' || item.type === 'marker';
}

export function getDrawToolsItemCenter(item: IitcIrisDrawToolsItem): IitcIrisDrawToolsLatLng {
  if (item.type === 'marker') return item.latLng;
  const total = item.latLngs.reduce((sum, latLng) => ({
    lat: sum.lat + latLng.lat,
    lng: sum.lng + latLng.lng,
  }), {lat: 0, lng: 0});
  return {
    lat: total.lat / item.latLngs.length,
    lng: total.lng / item.latLngs.length,
  };
}

export function getDrawToolsItemDistanceMeters(
  item: IitcIrisDrawToolsItem,
  origin: IitcIrisDrawToolsLatLng,
): number {
  const center = getDrawToolsItemCenter(item);
  const toRadians = (value: number): number => value * Math.PI / 180;
  const radiusMeters = 6_371_000;
  const lat1 = toRadians(origin.lat);
  const lat2 = toRadians(center.lat);
  const deltaLat = toRadians(center.lat - origin.lat);
  const deltaLng = toRadians(center.lng - origin.lng);
  const haversine = Math.sin(deltaLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLng / 2) ** 2;
  return radiusMeters * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
}

export function sortDrawToolsItemsByDistance<T extends IitcIrisDrawToolsItem>(
  items: readonly T[],
  origin: IitcIrisDrawToolsLatLng,
): T[] {
  return [...items].sort((left, right) => (
    getDrawToolsItemDistanceMeters(left, origin) - getDrawToolsItemDistanceMeters(right, origin)
  ));
}

function toLatLngE6(latLng: IitcIrisDrawToolsLatLng): {latE6: number; lngE6: number} {
  return {
    latE6: Math.round(latLng.lat * 1_000_000),
    lngE6: Math.round(latLng.lng * 1_000_000),
  };
}

export type DrawToolsLinkStart = IitcIrisDrawToolsLatLng & {label?: string};

export function isSameDrawToolsPoint(first: IitcIrisDrawToolsLatLng, second: IitcIrisDrawToolsLatLng): boolean {
  const a = toLatLngE6(first);
  const b = toLatLngE6(second);
  return a.latE6 === b.latE6 && (a.lngE6 - b.lngE6) % 360_000_000 === 0;
}

export function getPortalDrawToolsItems(items: readonly IitcIrisDrawToolsItem[],
  portal: {latE6: number; lngE6: number}): IitcIrisDrawToolsItem[] {
  const isPortalPoint = (point: IitcIrisDrawToolsLatLng): boolean => {
    const {latE6, lngE6} = toLatLngE6(point);
    return latE6 === portal.latE6 && (lngE6 - portal.lngE6) % 360_000_000 === 0;
  };
  return items.filter(item => item.type === 'marker' ? isPortalPoint(item.latLng) : item.latLngs.some(isPortalPoint));
}

function formatDrawToolsLatLngCacheKey(latE6: number, lngE6: number): string {
  return `${latE6},${lngE6}`;
}

function formatDrawToolsLatLngLabel(latLng: IitcIrisDrawToolsLatLng): string {
  return `${latLng.lat.toFixed(6)}, ${latLng.lng.toFixed(6)}`;
}

export function getDrawToolsMarkerPortalInfoCacheKey(marker: Extract<IitcIrisDrawToolsItem, {type: 'marker'}>): string {
  const markerLatLng = toLatLngE6(marker.latLng);
  return formatDrawToolsLatLngCacheKey(markerLatLng.latE6, markerLatLng.lngE6);
}

function getDrawToolsPortalInfo(portal: IitcPortalsListEntry): DrawToolsMarkerPortalInfo {
  return {
    title: portal.title,
    team: portal.team,
    level: portal.level,
  };
}

function getDrawToolsPortalInfoForLatLng(
  latLng: IitcIrisDrawToolsLatLng,
  portals: readonly IitcPortalsListEntry[],
  cache: DrawToolsMarkerPortalInfoCache,
): DrawToolsMarkerPortalInfo | null {
  const e6 = toLatLngE6(latLng);
  const portal = portals.find((candidate) => (
    candidate.latE6 === e6.latE6 &&
    candidate.lngE6 === e6.lngE6
  ));
  return portal ? getDrawToolsPortalInfo(portal) : cache[formatDrawToolsLatLngCacheKey(e6.latE6, e6.lngE6)] ?? null;
}

export function mergeDrawToolsMarkerPortalInfoCache(
  current: DrawToolsMarkerPortalInfoCache,
  portals: readonly IitcPortalsListEntry[],
): DrawToolsMarkerPortalInfoCache {
  let changed = false;
  const next: DrawToolsMarkerPortalInfoCache = {...current};
  for (const portal of portals) {
    const key = formatDrawToolsLatLngCacheKey(portal.latE6, portal.lngE6);
    const info = getDrawToolsPortalInfo(portal);
    const existing = current[key];
    if (existing?.title === info.title && existing.team === info.team && existing.level === info.level) continue;
    next[key] = info;
    changed = true;
  }
  return changed ? next : current;
}

export function getDrawToolsMarkerPortalInfo(
  marker: Extract<IitcIrisDrawToolsItem, {type: 'marker'}>,
  portals: readonly IitcPortalsListEntry[],
  cache: DrawToolsMarkerPortalInfoCache = {},
): DrawToolsMarkerPortalInfo | null {
  return getDrawToolsPortalInfoForLatLng(marker.latLng, portals, cache);
}

export function getDrawToolsMarkerPortalInfoByStorageIndex(
  markers: readonly Extract<IitcIrisDrawToolsItem, {type: 'marker'}>[],
  portals: readonly IitcPortalsListEntry[],
  cache: DrawToolsMarkerPortalInfoCache = {},
): Record<number, DrawToolsMarkerPortalInfo> {
  const infoByStorageIndex: Record<number, DrawToolsMarkerPortalInfo> = {};
  for (const marker of markers) {
    const info = getDrawToolsMarkerPortalInfo(marker, portals, cache);
    if (info) infoByStorageIndex[marker.storageIndex] = info;
  }
  return infoByStorageIndex;
}

export function getDrawToolsLinkEndpointLabels(
  link: Extract<IitcIrisDrawToolsItem, {type: 'polyline'}>,
  portals: readonly IitcPortalsListEntry[],
  cache: DrawToolsMarkerPortalInfoCache = {},
): DrawToolsLinkEndpointLabels {
  const start = link.latLngs[0];
  const end = link.latLngs[link.latLngs.length - 1];
  const fromInfo = getDrawToolsPortalInfoForLatLng(start, portals, cache);
  const toInfo = getDrawToolsPortalInfoForLatLng(end, portals, cache);
  return {
    from: fromInfo?.title ?? formatDrawToolsLatLngLabel(start),
    to: toInfo?.title ?? formatDrawToolsLatLngLabel(end),
  };
}

export function getDrawToolsLinkEndpointLabelsByStorageIndex(
  links: readonly Extract<IitcIrisDrawToolsItem, {type: 'polyline'}>[],
  portals: readonly IitcPortalsListEntry[],
  cache: DrawToolsMarkerPortalInfoCache = {},
): Record<number, DrawToolsLinkEndpointLabels> {
  const labelsByStorageIndex: Record<number, DrawToolsLinkEndpointLabels> = {};
  for (const link of links) {
    labelsByStorageIndex[link.storageIndex] = getDrawToolsLinkEndpointLabels(link, portals, cache);
  }
  return labelsByStorageIndex;
}

export function getDrawToolsItemLabel(item: IitcIrisDrawToolsItem, displayIndex: number): string {
  if (item.type === 'marker') return item.label ?? `Marker ${displayIndex + 1}`;
  return `Link ${displayIndex + 1}`;
}

function getDrawToolsMarkerTeamSortValue(team: IitcPortalsListEntry['team'] | 'unknown'): number {
  if (team === 'R') return 0;
  if (team === 'E') return 1;
  if (team === 'M') return 2;
  if (team === 'N') return 3;
  return 4;
}

function getDrawToolsMarkerTeam(
  item: DrawToolsMarkerItem,
  portalInfoByStorageIndex: Record<number, DrawToolsMarkerPortalInfo>,
): IitcPortalsListEntry['team'] | 'unknown' {
  return portalInfoByStorageIndex[item.storageIndex]?.team ?? 'unknown';
}

function getDrawToolsMarkerNameSortValue(
  item: DrawToolsMarkerItem,
  portalInfoByStorageIndex: Record<number, DrawToolsMarkerPortalInfo>,
): string {
  return (item.label ?? portalInfoByStorageIndex[item.storageIndex]?.title ?? '').toLowerCase();
}

export function getDrawToolsMarkerCreatedIndexByStorageIndex(
  items: readonly DrawToolsMarkerItem[],
): Record<number, number> {
  const createdIndexByStorageIndex: Record<number, number> = {};
  [...items]
    .sort((left, right) => left.storageIndex - right.storageIndex)
    .forEach((item, index) => {
      createdIndexByStorageIndex[item.storageIndex] = index;
    });
  return createdIndexByStorageIndex;
}

export function filterDrawToolsMarkersByColor(
  items: readonly DrawToolsMarkerItem[],
  colorFilter: string,
): DrawToolsMarkerItem[] {
  if (colorFilter === 'all') return [...items];
  const color = getDrawToolsMarkerColor({color: colorFilter});
  return items.filter((item) => getDrawToolsMarkerColor(item) === color);
}

export function sortDrawToolsMarkersForDisplay(
  items: readonly DrawToolsMarkerItem[],
  portalInfoByStorageIndex: Record<number, DrawToolsMarkerPortalInfo>,
  sortBy: DrawToolsMarkerSort,
): DrawToolsMarkerItem[] {
  const sortedItems = [...items];
  if (sortBy === 'nearby') return sortedItems;
  return sortedItems.sort((left, right) => {
    if (sortBy === 'created') return left.storageIndex - right.storageIndex;
    if (sortBy === 'team') {
      const teamDiff = getDrawToolsMarkerTeamSortValue(getDrawToolsMarkerTeam(left, portalInfoByStorageIndex)) -
        getDrawToolsMarkerTeamSortValue(getDrawToolsMarkerTeam(right, portalInfoByStorageIndex));
      if (teamDiff !== 0) return teamDiff;
    }
    if (sortBy === 'level') {
      const levelDiff = (portalInfoByStorageIndex[right.storageIndex]?.level ?? -1) -
        (portalInfoByStorageIndex[left.storageIndex]?.level ?? -1);
      if (levelDiff !== 0) return levelDiff;
    }
    if (sortBy === 'name') {
      const nameDiff = getDrawToolsMarkerNameSortValue(left, portalInfoByStorageIndex)
        .localeCompare(getDrawToolsMarkerNameSortValue(right, portalInfoByStorageIndex));
      if (nameDiff !== 0) return nameDiff;
    }
    return left.storageIndex - right.storageIndex;
  });
}

export function filterAndSortDrawToolsMarkersForDisplay(
  items: readonly DrawToolsMarkerItem[],
  portalInfoByStorageIndex: Record<number, DrawToolsMarkerPortalInfo>,
  colorFilter: string,
  sortBy: DrawToolsMarkerSort,
): DrawToolsMarkerItem[] {
  return sortDrawToolsMarkersForDisplay(
    filterDrawToolsMarkersByColor(items, colorFilter),
    portalInfoByStorageIndex,
    sortBy,
  );
}

export function getDrawToolsItemDetail(item: IitcIrisDrawToolsItem): string {
  if (item.type === 'marker') return `${item.latLng.lat.toFixed(6)}, ${item.latLng.lng.toFixed(6)}`;
  const start = item.latLngs[0];
  const end = item.latLngs[item.latLngs.length - 1];
  return `${start.lat.toFixed(6)}, ${start.lng.toFixed(6)} -> ${end.lat.toFixed(6)}, ${end.lng.toFixed(6)}`;
}

export function stripDrawToolsStorageIndex(item: IitcIrisDrawToolsItem): IitcDrawToolsItem {
  if (item.type === 'marker') {
    return {
      type: 'marker',
      latLng: item.latLng,
      color: item.color,
      label: item.label,
    };
  }
  return {
    type: 'polyline',
    latLngs: item.latLngs,
    color: item.color,
  };
}

export interface DrawToolsImportPreparation {
  supportedItems: Extract<IitcDrawToolsItem, {type: 'polyline' | 'marker'}>[];
  supportedJson: string;
  supportedCount: number;
  skippedCount: number;
}

export function prepareDrawToolsImport(jsonText: string, itemType?: IitcIrisDrawToolsItem['type']): DrawToolsImportPreparation {
  const parsedItems = parseIitcDrawToolsLayer(jsonText);
  const supportedItems = parsedItems.filter(isSupportedDrawToolsItem).filter(item => !itemType || item.type === itemType);
  const skippedCount = parsedItems.length - supportedItems.length;
  if (supportedItems.length === 0) {
    throw new Error(itemType === 'polyline' ? 'no drawn links to import' : itemType === 'marker'
      ? 'no drawn markers to import' : 'no supported links or markers');
  }
  return {
    supportedItems,
    supportedJson: serializeIitcDrawToolsLayer(supportedItems),
    supportedCount: supportedItems.length,
    skippedCount,
  };
}

export function filterAndSerializeDrawToolsItems(
  items: readonly IitcIrisDrawToolsItem[],
  itemType?: 'polyline' | 'marker',
): string {
  const filtered = items
    .filter((item) => !itemType || item.type === itemType)
    .map(stripDrawToolsStorageIndex);
  return serializeIitcDrawToolsLayer(filtered);
}
