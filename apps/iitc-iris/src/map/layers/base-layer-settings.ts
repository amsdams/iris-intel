import type {StyleSpecification} from 'maplibre-gl';
import type {IitcIrisBaseLayerId} from '../../messages';
import {createExploreBasemapStyle, createTransitBasemapStyle} from './local-openfreemap-styles';

export const BASE_LAYER_STORAGE_KEY = 'iitc-iris:base-layer';

export const DEFAULT_BASE_LAYER_ID: IitcIrisBaseLayerId = 'openfreemap-dark';
export const OPENFREEMAP_ATTRIBUTION = '<a href="https://openfreemap.org/">OpenFreeMap</a> ' +
  '© <a href="https://www.openmaptiles.org/">OpenMapTiles</a> ' +
  'Data from <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

export const RASTER_BASEMAPS = {
  osm: {
    tiles: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    nativeMaxZoom: 19,
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  },
  topo: {
    tiles: 'https://tile.openmaps.fr/opentopomap/{z}/{x}/{y}.png',
    nativeMaxZoom: 17,
    attribution: '<a href="https://github.com/sletuffe/OpenTopoMap">© OpenTopoMap-R</a> ' +
      '<a href="https://openmaps.fr/donate">❤️ Donation</a> ' +
      '<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a>',
  },
} as const;

const VECTOR_STYLES = {
  'openfreemap-dark': 'dark',
  'openfreemap-positron': 'positron',
  'openfreemap-bright': 'bright',
} as const;

export function isRasterBasemap(id: IitcIrisBaseLayerId): id is keyof typeof RASTER_BASEMAPS {
  return Object.hasOwn(RASTER_BASEMAPS, id);
}

export function openFreeMapStyle(id: Exclude<IitcIrisBaseLayerId, keyof typeof RASTER_BASEMAPS>): string | StyleSpecification {
  if (id === 'openfreemap-explore') return createExploreBasemapStyle(OPENFREEMAP_ATTRIBUTION);
  if (id === 'openfreemap-transit' || id === 'openfreemap-transit-dark') {
    return createTransitBasemapStyle(OPENFREEMAP_ATTRIBUTION, id === 'openfreemap-transit-dark');
  }
  return `https://tiles.openfreemap.org/styles/${VECTOR_STYLES[id]}`;
}

export function isBaseLayerId(value: unknown): value is IitcIrisBaseLayerId {
  return typeof value === 'string' &&
    (value === 'openfreemap-transit' || value === 'openfreemap-transit-dark' || value === 'openfreemap-explore' ||
      Object.hasOwn(RASTER_BASEMAPS, value) || Object.hasOwn(VECTOR_STYLES, value));
}

export function normalizeBaseLayerId(value: unknown): IitcIrisBaseLayerId {
  if (isBaseLayerId(value)) return value;
  if (value === 'cartodb-positron') return 'openfreemap-positron';
  // Includes the retired CARTO dark selection and missing/invalid preferences.
  return DEFAULT_BASE_LAYER_ID;
}
