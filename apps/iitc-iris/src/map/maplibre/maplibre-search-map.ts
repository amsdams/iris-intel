import type {Geometry} from 'geojson';
import type {SearchMap, SearchOverlay} from '../search/search-map';
import type {MapLibreBackend} from './maplibre-backend';
import {feature, position} from './maplibre-overlays';

export function createMapLibreSearchMap(backend: MapLibreBackend): SearchMap {
  return {
    getBounds: () => backend.getViewport().bounds,
    setView: backend.setView,
    fitBounds({south, west, north, east}, maxZoom): void {
      backend.map.fitBounds([[west, south], [east, north]], {maxZoom: maxZoom - 1});
    },
    on(event, listener): void { backend.map.on(event, listener); },
    off(event, listener): void { backend.map.off(event, listener); },
  };
}

function isGeometry(value: unknown): value is Geometry {
  if (!value || typeof value !== 'object' || !('type' in value) || typeof value.type !== 'string') return false;
  return ['Point', 'MultiPoint', 'LineString', 'MultiLineString', 'Polygon', 'MultiPolygon'].includes(value.type)
    && 'coordinates' in value && Array.isArray(value.coordinates);
}

export function createMapLibreSearchOverlay(getBackend: () => MapLibreBackend | undefined): SearchOverlay {
  return {
    clear: () => getBackend()?.setFeatures('search', []),
    drawPoint(point, radius, fillOpacity, opacity = 1): void {
      getBackend()?.setFeatures('search', [feature({type: 'Point', coordinates: position(point)}, {radius, fillOpacity, opacity})]);
    },
    drawResult({geojson, bounds, lat, lng}): void {
      const backend = getBackend();
      if (!backend) return;
      let geometry: Geometry;
      if (isGeometry(geojson)) geometry = geojson;
      else if (bounds) {
        const {south, north, east, west} = bounds;
        geometry = {type: 'Polygon', coordinates: [[[west, south], [east, south], [east, north], [west, north], [west, south]]]};
      } else if (lat !== undefined && lng !== undefined) geometry = {type: 'Point', coordinates: [lng, lat]};
      else return;
      backend.setFeatures('search', [feature(geometry, {radius: 8, fillOpacity: 0.24, opacity: 0.8})]);
    },
  };
}
