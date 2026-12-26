import L, {type TileLayer} from 'leaflet';
import {RASTER_BASEMAPS} from './base-layer-settings';

export function createRasterBaseLayer(id: keyof typeof RASTER_BASEMAPS): TileLayer {
  const {tiles, nativeMaxZoom, attribution} = RASTER_BASEMAPS[id];
  return L.tileLayer(tiles, {
    maxZoom: 19,
    ...(nativeMaxZoom < 19 ? {maxNativeZoom: nativeMaxZoom} : {}),
    attribution,
  });
}
