import L, {type Layer as LeafletLayer} from 'leaflet';
import {getLayerPane} from './leaflet/map-layers';

import type {UserLocation} from './user-location';

export function createUserLocationOverlay(
  clearLayers: () => void,
  addLayer: (layer: LeafletLayer) => void,
): (location?: UserLocation) => void {
  function renderUserLocation(location?: UserLocation): void {
    clearLayers();
    if (!location) return;
    const {lat, lng, accuracy} = location;
    const latLng: [number, number] = [lat, lng];
    if (accuracy !== undefined) {
      addLayer(L.circle(latLng, {
        radius: accuracy,
        color: '#65d9ff',
        fillColor: '#65d9ff',
        fillOpacity: 0.08,
        opacity: 0.24,
        pane: getLayerPane('userLocation'),
        interactive: false,
        weight: 1,
      }));
    }
    addLayer(L.marker(latLng, {
      icon: L.divIcon({
        className: 'iitc-iris-user-location-pin',
        html: '<span></span>',
        iconSize: [22, 30],
        iconAnchor: [11, 30],
      }),
      pane: getLayerPane('userLocation'),
      interactive: false,
    }));
  }
  return renderUserLocation;
}
