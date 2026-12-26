import L, {type Layer as LeafletLayer, type Map as LeafletMap} from 'leaflet';
import type {IitcIrisSearchResult} from '../../messages';
import type {IitcBounds} from '@iris/iitc-core';
import type {SearchMap, SearchOverlay} from '../search/search-map';

export function createLeafletSearchMap(map: LeafletMap): SearchMap {
  return {
    getBounds(): IitcBounds {
      const b = map.getBounds();
      return {south: b.getSouth(), north: b.getNorth(), west: b.getWest(), east: b.getEast()};
    },
    setView({lat, lng}, zoom): void { map.setView([lat, lng], zoom); },
    fitBounds({south, west, north, east}, maxZoom): void { map.fitBounds([[south, west], [north, east]], {maxZoom}); },
    on(event, listener): void { map.on(event, listener); },
    off(event, listener): void { map.off(event, listener); },
  };
}

export function createLeafletSearchOverlay(pane: string, clear: () => void,
  addLayer: (layer: LeafletLayer) => void): SearchOverlay {
  function createSearchResultLayer(result: IitcIrisSearchResult, bounds?: L.LatLngBounds): LeafletLayer {
    const options: L.PathOptions = {
      pane,
      interactive: false,
      color: '#ff3b30',
      fill: false,
      weight: 2,
      opacity: 0.8,
    };

    if (result.geojson && typeof result.geojson === 'object') {
      return L.geoJSON(result.geojson as GeoJSON.GeoJsonObject, {
        ...options,
        pointToLayer: (_feature, latLng) => L.marker(latLng, {
          pane,
          icon: L.divIcon({
            className: 'iitc-iris-search-marker',
            iconSize: [18, 18],
            iconAnchor: [9, 9],
          }),
          title: result.title,
          interactive: false,
        }),
      });
    }

    if (bounds) {
      return L.rectangle(bounds, options);
    }

    const latLng: [number, number] = [result.lat ?? 0, result.lng ?? 0];
    return L.circleMarker(latLng, {
      ...options,
      radius: 8,
      fillColor: '#ff3b30',
      fillOpacity: 0.24,
    });
  }

  return {
    clear,
    drawPoint({lat, lng}, radius, fillOpacity, opacity = 1): void {
      addLayer(L.circleMarker([lat, lng], {pane, radius, color: '#ff3b30',
        fillColor: '#ff3b30', fillOpacity, opacity, weight: 2, interactive: false}));
    },
    drawResult(result): void {
      const b = result.bounds;
      const bounds = b ? L.latLngBounds([b.south, b.west], [b.north, b.east]) : undefined;
      addLayer(createSearchResultLayer(result, bounds));
    },
  };
}
