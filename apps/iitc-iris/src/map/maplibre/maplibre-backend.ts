import {AttributionControl, Map as MapLibreMap, NavigationControl, setWorkerUrl, type GeoJSONSource, type LayerSpecification,
  type StyleSpecification} from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import type {FeatureCollection, Feature} from 'geojson';
import type {IitcIrisBaseLayerId} from '../../messages';
import type {MapBackend, MapViewport} from '../map-backend';
import type {StoredMapView} from '../map-view-settings';
import {installMapLibreLevelGlyphs} from './maplibre-level-labels';
import {createPortalBadgeGlyph} from '../entities/portal-badge-glyph';
import {isRasterBasemap, openFreeMapStyle, RASTER_BASEMAPS} from '../layers/base-layer-settings';
import {installMapLibreBuildings} from './maplibre-buildings';

const sources = ['fields', 'links', 'portals', 'selection', 'drawings', 'level-labels', 'portal-badges', 'search', 'missions',
  'user-location', 'tile-debug', 'player-traces'] as const;
export type IrisMapSource = typeof sources[number];
const layers: LayerSpecification[] = [
  {id: 'tile-debug-fill', source: 'tile-debug', type: 'fill', paint: {'fill-color': ['get', 'color'], 'fill-opacity': ['get', 'opacity']}},
  {id: 'tile-debug-outline', source: 'tile-debug', type: 'line', paint: {'line-color': ['get', 'color'], 'line-opacity': 0.75}},
  {id: 'fields', source: 'fields', type: 'fill', paint: {'fill-color': ['get', 'color'], 'fill-opacity': 0.17}},
  {id: 'links', source: 'links', type: 'line', paint: {'line-color': ['get', 'color'], 'line-width': 2}},
  {id: 'portals', source: 'portals', type: 'circle', paint: {
    'circle-radius': ['get', 'radius'], 'circle-pitch-scale': 'viewport',
    'circle-color': ['get', 'fillColor'], 'circle-opacity': ['get', 'fillOpacity'],
    'circle-stroke-color': ['get', 'color'], 'circle-stroke-width': ['get', 'weight'], 'circle-stroke-opacity': ['get', 'opacity'],
  }},
  {id: 'selection-ring', source: 'selection', type: 'circle', filter: ['==', ['geometry-type'], 'Point'], paint: {
    'circle-radius': ['get', 'radius'], 'circle-pitch-scale': 'viewport', 'circle-opacity': 0,
    'circle-stroke-width': ['get', 'weight'], 'circle-stroke-color': ['get', 'color'],
  }},
  {id: 'selection-lines', source: 'selection', type: 'line', filter: ['==', ['get', 'dashed'], false],
    layout: {'line-cap': 'round', 'line-join': 'round'},
    paint: {'line-color': ['get', 'color'], 'line-width': ['get', 'weight'], 'line-opacity': ['get', 'opacity']}},
  {id: 'selection-dashes', source: 'selection', type: 'line', filter: ['==', ['get', 'dashed'], true],
    layout: {'line-cap': 'round', 'line-join': 'round'},
    paint: {'line-color': ['get', 'color'], 'line-width': ['get', 'weight'], 'line-opacity': ['get', 'opacity'],
      'line-dasharray': [10 / 3, 10 / 3]}},
  {id: 'drawing-lines', source: 'drawings', type: 'line', filter: ['==', ['get', 'dashed'], false],
    layout: {'line-cap': 'round', 'line-join': 'round'},
    paint: {'line-color': ['get', 'color'], 'line-width': ['get', 'weight'], 'line-opacity': ['get', 'opacity']}},
  {id: 'drawing-dashes', source: 'drawings', type: 'line', filter: ['==', ['get', 'dashed'], true],
    layout: {'line-cap': 'round', 'line-join': 'round'},
    paint: {'line-color': ['get', 'color'], 'line-width': ['get', 'weight'], 'line-opacity': ['get', 'opacity'], 'line-dasharray': [1, 1]}},
  {id: 'drawing-marker-highlights', source: 'drawings', type: 'circle', filter: ['==', ['geometry-type'], 'Point'], paint: {
    'circle-radius': ['get', 'radius'], 'circle-opacity': 0, 'circle-stroke-opacity': ['get', 'opacity'],
    'circle-stroke-color': ['get', 'color'], 'circle-stroke-width': ['get', 'weight'],
  }},
  {id: 'search-point', source: 'search', type: 'circle', paint: {
    'circle-radius': ['get', 'radius'], 'circle-color': '#ff3b30', 'circle-opacity': ['get', 'fillOpacity'],
    'circle-stroke-width': 2, 'circle-stroke-color': '#ff3b30', 'circle-stroke-opacity': ['get', 'opacity'],
  }},
  {id: 'search-outline', source: 'search', type: 'line', paint: {'line-color': '#ff3b30', 'line-width': 2, 'line-opacity': 0.8}},
  {id: 'mission-route', source: 'missions', type: 'line', paint: {'line-color': '#404000', 'line-width': 2}},
  {id: 'mission-waypoints', source: 'missions', type: 'circle', paint: {
    'circle-radius': ['get', 'radius'], 'circle-opacity': 0, 'circle-stroke-color': ['get', 'color'],
    'circle-stroke-width': 3, 'circle-stroke-opacity': ['get', 'opacity'],
  }},
  {id: 'level-labels', source: 'level-labels', type: 'symbol', layout: {
    'icon-image': ['get', 'icon'], 'icon-allow-overlap': true, 'icon-ignore-placement': true,
  }},
  {id: 'portal-badges', source: 'portal-badges', type: 'symbol', layout: {
    'icon-image': ['get', 'icon'], 'icon-offset': ['get', 'offset'], 'icon-allow-overlap': true, 'icon-ignore-placement': true,
  }},
  {id: 'player-traces', source: 'player-traces', type: 'line', paint: {
    'line-color': ['get', 'color'], 'line-width': ['get', 'weight'], 'line-opacity': ['get', 'opacity'],
    'line-dasharray': [2.5, 4],
  }},
  {id: 'user-location-fill', source: 'user-location', type: 'fill', paint: {
    'fill-color': '#65d9ff', 'fill-opacity': 0.08,
  }},
  {id: 'user-location-outline', source: 'user-location', type: 'line', paint: {
    'line-color': '#65d9ff', 'line-opacity': 0.24, 'line-width': 1,
  }},
];

export interface MapLibreBackend extends MapBackend {
  map: MapLibreMap;
  setFeatures: (source: IrisMapSource, features: Feature[]) => void;
  setBasemap: (id: IitcIrisBaseLayerId) => void;
  setDrawingActive: (active: boolean) => void;
}

function styleFor(id: IitcIrisBaseLayerId): StyleSpecification | string {
  if (!isRasterBasemap(id)) return openFreeMapStyle(id);
  const {tiles, nativeMaxZoom, attribution} = RASTER_BASEMAPS[id];
  return {
    version: 8,
    sources: {[id]: {type: 'raster', tiles: [tiles], tileSize: 256, maxzoom: nativeMaxZoom, attribution}},
    layers: [{id, source: id, type: 'raster'}],
  };
}

/** IRIS zoom uses the Leaflet 256 px world convention. MapLibre's world is 512 px at zero. */
export function createMapLibreBackend(container: HTMLElement, view: StoredMapView, id: IitcIrisBaseLayerId,
  assetBase: string): MapLibreBackend {
  setWorkerUrl(new URL(workerUrl, assetBase || window.location.href).href);
  const map = new MapLibreMap({
    container, center: [view.lng, view.lat], zoom: view.zoom - 1, minZoom: 0, maxZoom: isRasterBasemap(id) ? 18 : 19,
    style: styleFor(id), attributionControl: false, maxPitch: 60, dragRotate: false, touchPitch: false,
  });
  map.addControl(new NavigationControl({showCompass: false}), 'top-right');
  let attribution = new AttributionControl({compact: id === 'topo' ? false : undefined});
  map.addControl(attribution, 'top-left');
  const snapshots = new Map<IrisMapSource, FeatureCollection>();
  const pending = new Set<IrisMapSource>();
  let frame = 0;
  let baseLayerId = id;
  const glyphPixelRatio = window.devicePixelRatio > 1 ? 2 : 1;
  let badgeFont: string | undefined;

  function updateBadgeImages(data?: FeatureCollection): void {
    const icons = new Map<string, number | string>();
    for (const feature of data?.features ?? []) {
      const {icon, label} = feature.properties ?? {};
      if (typeof icon === 'string' && (typeof label === 'number' || typeof label === 'string')) icons.set(icon, label);
    }
    for (const name of map.listImages()) {
      if (name.startsWith('iris-badge:') && !icons.has(name)) map.removeImage(name);
    }
    for (const [name, label] of icons) {
      if (map.hasImage(name)) continue;
      const {canvas, font} = createPortalBadgeGlyph(label, glyphPixelRatio, badgeFont);
      badgeFont = font;
      const pixels = canvas.getContext('2d')?.getImageData(0, 0, canvas.width, canvas.height);
      if (pixels) map.addImage(name, pixels, {pixelRatio: glyphPixelRatio});
    }
  }

  function flush(): void {
    frame = 0;
    for (const source of pending) {
      const data = snapshots.get(source);
      const liveSource = map.getSource(source) as GeoJSONSource | undefined;
      if (!data || !liveSource) continue;
      if (source === 'level-labels' && data.features.length) installMapLibreLevelGlyphs(map, glyphPixelRatio);
      if (source === 'portal-badges') updateBadgeImages(data);
      void liveSource.setData(data);
    }
    pending.clear();
  }

  map.on('style.load', () => {
    if (snapshots.get('level-labels')?.features.length) installMapLibreLevelGlyphs(map, glyphPixelRatio);
    updateBadgeImages(snapshots.get('portal-badges'));
    for (const source of sources) {
      if (!map.getSource(source)) map.addSource(source, {
        type: 'geojson', data: snapshots.get(source) ?? {type: 'FeatureCollection', features: []},
        ...(['fields', 'links', 'portals'].includes(source) ? {promoteId: 'guid'} : {}),
      });
    }
    for (const layer of layers) if (!map.getLayer(layer.id)) map.addLayer(layer);
  });
  const setDrawingActive = installMapLibreBuildings(map);
  map.on('remove', () => {
    cancelAnimationFrame(frame);
    pending.clear();
    snapshots.clear();
  });

  return {
    map,
    setDrawingActive,
    getViewport(): MapViewport {
      const {lng, lat} = map.getCenter();
      const bounds = map.getBounds();
      return {lat, lng, zoom: map.getZoom() + 1, bounds: {
        north: bounds.getNorth(), south: bounds.getSouth(), east: bounds.getEast(), west: bounds.getWest(),
      }};
    },
    getZoom: () => map.getZoom() + 1,
    setView({lat, lng}, zoom = map.getZoom() + 1): void { map.jumpTo({center: [lng, lat], zoom: zoom - 1}); },
    panBy(x, y): void { map.panBy([x, y]); },
    resize(): void { map.resize(); },
    subscribeViewport({onMoveStart, onMoveEnd, onZoomEnd}): () => void {
      map.on('movestart', onMoveStart);
      map.on('moveend', onMoveEnd);
      map.on('zoomend', onZoomEnd);
      return (): void => {
        map.off('movestart', onMoveStart);
        map.off('moveend', onMoveEnd);
        map.off('zoomend', onZoomEnd);
      };
    },
    onRemove(listener): () => void {
      map.on('remove', listener);
      return (): void => { map.off('remove', listener); };
    },
    remove(): void { map.remove(); },
    setFeatures(source, features): void {
      if (!features.length && !snapshots.get(source)?.features.length) return;
      snapshots.set(source, {type: 'FeatureCollection', features});
      pending.add(source);
      if (!frame) frame = requestAnimationFrame(flush);
    },
    setBasemap(next): void {
      if (next === baseLayerId) return;
      if ((next === 'topo') !== (baseLayerId === 'topo')) {
        map.removeControl(attribution);
        attribution = new AttributionControl({compact: next === 'topo' ? false : undefined});
        map.addControl(attribution, 'top-left');
      }
      baseLayerId = next;
      map.setMaxZoom(isRasterBasemap(next) ? 18 : 19);
      map.setStyle(styleFor(next), {diff: false});
    },
  };
}
