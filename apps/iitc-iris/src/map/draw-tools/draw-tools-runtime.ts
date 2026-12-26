import {
  IITC_DRAW_TOOLS_DEFAULT_COLOR, IITC_DRAW_TOOLS_KEY_STORAGE,
  parseIitcDrawToolsLayer, serializeIitcDrawToolsLayer, importIitcDrawToolsItems, normalizeIitcDrawToolsLabel, testPolyLine,
  type IitcDrawToolsItem, type IitcDrawToolsPolyline,
} from '@iris/iitc-core';
import {IITC_IRIS_MESSAGES, type IitcIrisMessage, type IitcIrisLayerSettings, type IitcIrisRenderEntities, type IitcIrisRenderLink} from '../../messages';
import type {DrawToolsCommand, IitcIrisDrawToolsItem} from '../../messages/draw-tools';
import {isSameDrawToolsPoint} from './draw-tools';
import type {DrawToolsMap, DrawToolsOverlay} from '../map-backend';

interface DrawToolsRuntimeOptions {
  getMap: () => DrawToolsMap | undefined;
  getEntities: () => IitcIrisRenderEntities | undefined;
  getLayerSettings: () => IitcIrisLayerSettings;
  hasIncompletePortalData: () => boolean;
  isLinkVisible: (link: IitcIrisRenderLink) => boolean;
  overlay: DrawToolsOverlay;
}

interface DrawToolsRuntime {
  applyIitcDrawToolsAction: (message: DrawToolsCommand) => void;
  renderIitcDrawTools: () => void;
  postIitcDrawToolsStatus: (statusText?: string, error?: string) => void;
}

/** Own Draw Tools persistence, mutations, highlighting and rendering together. */
export function createDrawToolsRuntime({
  getMap, getEntities, getLayerSettings, hasIncompletePortalData, isLinkVisible, overlay,
}: DrawToolsRuntimeOptions): DrawToolsRuntime {
  let highlightedDrawToolsIndex: number | undefined;
  let preview: {index: number; item: string} | undefined;
  let previewTimeout: ReturnType<typeof setTimeout> | undefined;

  function loadIitcDrawToolsItems(): IitcDrawToolsItem[] {
    try {
      const stored = window.localStorage.getItem(IITC_DRAW_TOOLS_KEY_STORAGE);
      return stored ? parseIitcDrawToolsLayer(stored) : [];
    } catch (error) {
      console.warn(`draw-tools: failed to load data from localStorage: ${error instanceof Error ? error.message : String(error)}`);
      return [];
    }
  }

  function saveIitcDrawToolsItems(items: readonly IitcDrawToolsItem[]): void {
    window.localStorage.setItem(IITC_DRAW_TOOLS_KEY_STORAGE, serializeIitcDrawToolsLayer(items));
  }

  function getIitcDrawToolsSupportedItems(items = loadIitcDrawToolsItems()): NonNullable<IitcIrisMessage['drawToolsItems']> {
    const supportedItems: NonNullable<IitcIrisMessage['drawToolsItems']> = [];
    items.forEach((item, storageIndex) => {
      if (item.type === 'polyline') supportedItems.push({...item, storageIndex});
      if (item.type === 'marker') supportedItems.push({...item, storageIndex});
    });
    return supportedItems;
  }

  function matchesExpectedItem(item: IitcDrawToolsItem, expected: IitcIrisDrawToolsItem | undefined): boolean {
    if (!expected) return true;
    try {
      return JSON.stringify(item) === JSON.stringify(parseIitcDrawToolsLayer([expected])[0]);
    } catch {
      return false;
    }
  }

  function postIitcDrawToolsStatus(statusText?: string, error?: string): void {
    window.postMessage({
      type: IITC_IRIS_MESSAGES.drawToolsStatus,
      drawToolsItems: getIitcDrawToolsSupportedItems(),
      drawToolsStatusText: statusText,
      drawToolsError: error,
    } satisfies IitcIrisMessage, '*');
  }

  function clearPreview(): void {
    clearTimeout(previewTimeout);
    previewTimeout = undefined;
    preview = undefined;
    renderIitcDrawTools();
  }

  function distanceToSegmentMeters(
    point: {lat: number; lng: number},
    start: {lat: number; lng: number},
    end: {lat: number; lng: number},
  ): number {
    const map = getMap();
    if (!map) return Infinity;
    const pointLayer = map.project(point);
    const startLayer = map.project(start);
    const endLayer = map.project(end);
    const segmentX = endLayer.x - startLayer.x;
    const segmentY = endLayer.y - startLayer.y;
    const segmentLengthSquared = segmentX * segmentX + segmentY * segmentY;
    const t = segmentLengthSquared === 0 ? 0 : Math.max(0, Math.min(1, ((pointLayer.x - startLayer.x) * segmentX + (pointLayer.y - startLayer.y) * segmentY) / segmentLengthSquared));
    const closest = map.unproject({x: startLayer.x + segmentX * t, y: startLayer.y + segmentY * t});
    return map.distance(point, closest);
  }

  function getIitcDrawToolsItemDistanceMeters(item: IitcDrawToolsItem, lat: number, lng: number): number {
    const map = getMap();
    if (!map) return Infinity;
    const point = {lat, lng};

    if (item.type === 'marker') return map.distance(point, item.latLng);
    if (item.type !== 'polyline') return Infinity;

    let closest = Infinity;
    for (let index = 1; index < item.latLngs.length; index += 1) {
      closest = Math.min(closest, distanceToSegmentMeters(point, item.latLngs[index - 1], item.latLngs[index]));
    }
    return closest;
  }

  function snapIitcDrawToolsToPortals(): void {
    const latestEntities = getEntities();
    const map = getMap();
    if (!map || !latestEntities) {
      postIitcDrawToolsStatus(undefined, 'snap unavailable');
      return;
    }

    const visiblePortals = latestEntities.portals
      .filter((portal) => !portal.isPlaceholder)
      .map((portal) => ({lat: portal.latE6 / 1_000_000, lng: portal.lngE6 / 1_000_000}))
      .filter((latLng) => map.contains(latLng))
      .map((latLng) => ({latLng, point: map.project(latLng)}));

    if (visiblePortals.length === 0) {
      postIitcDrawToolsStatus('snap tested 0, moved 0', 'no visible portals');
      return;
    }

    const findClosestPortalLatLng = (latLng: {lat: number; lng: number}): {lat: number; lng: number} | undefined => {
      const point = map.project(latLng);
      let bestPortal: typeof visiblePortals[number] | undefined;
      let bestDistanceSquared = Infinity;

      for (const portal of visiblePortals) {
        const distanceSquared = Math.hypot(point.x - portal.point.x, point.y - portal.point.y) ** 2;
        if (distanceSquared < bestDistanceSquared) {
          bestDistanceSquared = distanceSquared;
          bestPortal = portal;
        }
      }

      if (!bestPortal || (bestPortal.latLng.lat === latLng.lat && bestPortal.latLng.lng === latLng.lng)) return undefined;
      return bestPortal.latLng;
    };

    let testedCount = 0;
    let changedCount = 0;
    let anyChanged = false;

    const snapLatLng = (latLng: {lat: number; lng: number}): {lat: number; lng: number} => {
      if (!map.contains(latLng)) return latLng;
      testedCount += 1;
      const snapped = findClosestPortalLatLng(latLng);
      if (!snapped) return latLng;
      changedCount += 1;
      anyChanged = true;
      return snapped;
    };

    const items = loadIitcDrawToolsItems().map((item): IitcDrawToolsItem => {
      if (item.type === 'marker') return {...item, latLng: snapLatLng(item.latLng)};
      if (item.type === 'circle') return {...item, latLng: snapLatLng(item.latLng)};
      if (item.type === 'polyline') return {...item, latLngs: item.latLngs.map(snapLatLng)};
      if (item.type === 'polygon') return {...item, latLngs: item.latLngs.map(snapLatLng)};
      return item;
    });

    if (anyChanged) {
      saveIitcDrawToolsItems(items);
      renderIitcDrawTools();
    }

    const incompleteWarning = hasIncompletePortalData() ? '; portal data may be incomplete' : '';
    postIitcDrawToolsStatus(`snap tested ${testedCount}, moved ${changedCount}${incompleteWarning}`);
  }

  function deleteIitcDrawToolsItemAt(lat: number, lng: number, itemType?: 'polyline' | 'marker'): boolean {
    const items = loadIitcDrawToolsItems();
    let bestIndex = -1;
    let bestDistance = Infinity;

    items.forEach((item, index) => {
      if (itemType && item.type !== itemType) return;
      const distance = getIitcDrawToolsItemDistanceMeters(item, lat, lng);
      if (distance < bestDistance) {
        bestDistance = distance;
        bestIndex = index;
      }
    });

    if (bestIndex === -1 || bestDistance > 100) return false;
    saveIitcDrawToolsItems(items.filter((_, index) => index !== bestIndex));
    renderIitcDrawTools();
    postIitcDrawToolsStatus();
    return true;
  }

  function applyIitcDrawToolsAction(message: DrawToolsCommand): void {
    const action = message.drawToolsAction;

    if (action === 'requestStatus') {
      postIitcDrawToolsStatus();
      return;
    }

    if (action === 'highlightIndex') {
      highlightedDrawToolsIndex = message.drawToolsIndex;
      renderIitcDrawTools();
      return;
    }

    if (action === 'previewIndex' || action === 'clearPreview') {
      clearTimeout(previewTimeout);
      preview = undefined;
      if (action === 'previewIndex') {
        const index = message.drawToolsIndex;
        const item = loadIitcDrawToolsItems()[index];
        if (item) {
          preview = {index, item: JSON.stringify(item)};
          previewTimeout = setTimeout(clearPreview, 5000);
        }
      }
      renderIitcDrawTools();
      return;
    }

    if (action === 'clear') {
      highlightedDrawToolsIndex = undefined;
      saveIitcDrawToolsItems(message.drawToolsItemType
        ? loadIitcDrawToolsItems().filter((item) => item.type !== message.drawToolsItemType)
        : []);
      renderIitcDrawTools();
      postIitcDrawToolsStatus();
      return;
    }

    if (action === 'deleteAt') {
      highlightedDrawToolsIndex = undefined;
      const [point] = message.drawToolsLatLngs;
      deleteIitcDrawToolsItemAt(point.lat, point.lng, message.drawToolsItemType);
      return;
    }

    if (action === 'deleteIndex' || action === 'rename' || action === 'recolorLink') {
      const items = loadIitcDrawToolsItems();
      const index = message.drawToolsIndex;
      const item = items[index];
      if (!item || !matchesExpectedItem(item, message.drawToolsExpectedItem)) {
        postIitcDrawToolsStatus(undefined, 'This drawing changed. Choose it again.');
        return;
      }
      if (action === 'deleteIndex') {
        highlightedDrawToolsIndex = undefined;
        items.splice(index, 1);
      } else if (action === 'rename' && item.type === 'marker') {
        items[index] = {...item, label: normalizeIitcDrawToolsLabel(message.drawToolsLabel)};
      } else if (action === 'recolorLink' && item.type === 'polyline' &&
        /^#[0-9a-f]{6}$/i.test(message.drawToolsColor)) {
        items[index] = {...item, color: message.drawToolsColor};
      } else {
        return;
      }
      saveIitcDrawToolsItems(items);
      renderIitcDrawTools();
      postIitcDrawToolsStatus();
      return;
    }

    if (action === 'undo') {
      highlightedDrawToolsIndex = undefined;
      const items = loadIitcDrawToolsItems();
      const index = [...items].reverse().findIndex((item) => !message.drawToolsItemType || item.type === message.drawToolsItemType);
      if (index >= 0) {
        const storageIndex = items.length - 1 - index;
        saveIitcDrawToolsItems(items.filter((_, itemIndex) => itemIndex !== storageIndex));
        renderIitcDrawTools();
      }
      postIitcDrawToolsStatus();
      return;
    }

    if (action === 'import') {
      highlightedDrawToolsIndex = undefined;
      try {
        const itemType = message.drawToolsItemType;
        const importedItems = parseIitcDrawToolsLayer(message.drawToolsJson)
          .filter(item => (item.type === 'polyline' || item.type === 'marker') && (!itemType || item.type === itemType));
        const merge = message.drawToolsMerge !== false;
        const currentItems = loadIitcDrawToolsItems();
        const nextItems = !merge && itemType
          ? [...currentItems.filter(item => item.type !== itemType), ...importedItems]
          : importIitcDrawToolsItems(currentItems, importedItems, {merge});
        saveIitcDrawToolsItems(nextItems);
        renderIitcDrawTools();
        postIitcDrawToolsStatus();
      } catch (error) {
        postIitcDrawToolsStatus(undefined, error instanceof Error ? error.message : String(error));
      }
      return;
    }

    if (action === 'snapToPortals') {
      highlightedDrawToolsIndex = undefined;
      snapIitcDrawToolsToPortals();
      return;
    }

    const items = loadIitcDrawToolsItems();
    if (action === 'addMarker') {
      const latLng = message.drawToolsLatLngs[0];
      saveIitcDrawToolsItems([...items, {
        type: 'marker',
        latLng,
        color: message.drawToolsColor ?? IITC_DRAW_TOOLS_DEFAULT_COLOR,
        label: normalizeIitcDrawToolsLabel(message.drawToolsLabel),
      }]);
      renderIitcDrawTools();
      postIitcDrawToolsStatus();
      return;
    }

    if (action === 'addPolyline') {
      const [first, ...remaining] = message.drawToolsLatLngs;
      if (remaining.every(point => isSameDrawToolsPoint(first, point))) return;
      saveIitcDrawToolsItems([...items, {
        type: 'polyline',
        latLngs: message.drawToolsLatLngs,
        color: message.drawToolsColor ?? IITC_DRAW_TOOLS_DEFAULT_COLOR,
      }]);
      renderIitcDrawTools();
      postIitcDrawToolsStatus();
    }
  }

  function renderIitcDrawToolsCrossings(items: readonly IitcDrawToolsItem[]): void {
    const latestEntities = getEntities();
    const layerSettings = getLayerSettings();
    if (!latestEntities || !layerSettings.drawnLinks || !layerSettings.links) return;

    const polylines = items.filter((item): item is IitcDrawToolsPolyline => item.type === 'polyline');
    if (polylines.length === 0) return;

    const crossingLinkGuids = new Set<string>();
    for (const link of latestEntities.links) {
      if (!isLinkVisible(link)) continue;
      if (polylines.some((item) => testPolyLine(item.latLngs, [
        {lat: link.oLatE6 / 1_000_000, lng: link.oLngE6 / 1_000_000},
        {lat: link.dLatE6 / 1_000_000, lng: link.dLngE6 / 1_000_000},
      ]))) {
        crossingLinkGuids.add(link.guid);
      }
    }

    for (const link of latestEntities.links) {
      if (crossingLinkGuids.has(link.guid)) overlay.drawCrossing(link);
    }
  }

  function renderIitcDrawTools(): void {
    const layerSettings = getLayerSettings();
    overlay.clear();
    const items = loadIitcDrawToolsItems();
    let highlightedItem: IitcDrawToolsItem | undefined;
    let previewedItem: IitcDrawToolsItem | undefined;
    for (const [index, item] of items.entries()) {
      if (highlightedDrawToolsIndex === index) highlightedItem = item;
      if (preview?.index === index && preview.item === JSON.stringify(item)) previewedItem = item;
      if (item.type === 'polyline' && layerSettings.drawnLinks) {
        overlay.drawLine(item);
      } else if (item.type === 'marker' && layerSettings.drawnMarkers) {
        overlay.drawMarker(item);
      }
    }
    renderIitcDrawToolsCrossings(items);
    if (previewedItem?.type === 'polyline') overlay.highlightLine(previewedItem);
    if (previewedItem?.type === 'marker') overlay.highlightMarker(previewedItem);
    if (previewedItem !== highlightedItem) {
      if (highlightedItem?.type === 'polyline' && layerSettings.drawnLinks) overlay.highlightLine(highlightedItem);
      if (highlightedItem?.type === 'marker' && layerSettings.drawnMarkers) overlay.highlightMarker(highlightedItem);
    }
    overlay.finish?.();
  }

  return {applyIitcDrawToolsAction, renderIitcDrawTools, postIitcDrawToolsStatus};
}
