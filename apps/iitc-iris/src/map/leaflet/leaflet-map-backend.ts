import L, {type Map as LeafletMap} from 'leaflet';
import {IitcIrisCanvasMap} from './map-canvas';
import {getLayerPane, type IitcIrisLayerPaneKey} from './map-layers';
import type {MapBackend, MapScreenPoint, MapViewport} from '../map-backend';
import type {StoredMapView} from '../map-view-settings';

export interface LeafletMapBackend extends MapBackend {
  readonly map: LeafletMap;
  initializePanes: () => void;
  bindControlsAndContext: (onContext: (point: MapScreenPoint) => void) => void;
}

export function createLeafletBackend(container: HTMLElement, view: StoredMapView): LeafletMapBackend {
  const map = new IitcIrisCanvasMap(container, {
    zoomControl: false,
    preferCanvas: true,
    tapHold: true,
  }).setView([view.lat, view.lng], view.zoom);
  map.attributionControl?.setPosition('topleft');

  return {
    map,
    getViewport(): MapViewport {
      const {lat, lng} = map.getCenter();
      const bounds = map.getBounds();
      return {lat, lng, zoom: map.getZoom(), bounds: {
        south: bounds.getSouth(), west: bounds.getWest(), north: bounds.getNorth(), east: bounds.getEast(),
      }};
    },
    getZoom: () => map.getZoom(),
    setView({lat, lng}, zoom = map.getZoom()): void { map.setView([lat, lng], zoom); },
    panBy(x, y): void { map.panBy([x, y]); },
    resize(): void { map.invalidateSize(); },
    initializePanes(): void { createPanes(map); },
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
      map.on('unload', listener);
      return (): void => { map.off('unload', listener); };
    },
    remove(): void { map.remove(); },
    bindControlsAndContext(onContext): void {
      L.control.zoom({position: 'topright'}).addTo(map);
      map.on('contextmenu', (event) => {
        L.DomEvent.stop(event);
        onContext(event.containerPoint);
      });
    },
  };
}

function createPanes(map: LeafletMap): void {
  const panes: [IitcIrisLayerPaneKey, number, string?][] = [
    ['tiles', 405],
    ['fields', 410],
    ['links', 420],
    ['portals', 430, 'auto'],
    ['ornaments', 440],
    ['artifacts', 445],
    ['selectedPortal', 448],
    ['selectedMapObject', 448],
    ['drawnItems', 449],
    ['playerTracker', 449],
    ['missions', 449],
    ['search', 451],
    ['userLocation', 452],
    ['labels', 450],
  ];

  for (const [key, zIndex, pointerEvents = 'none'] of panes) {
    const name = getLayerPane(key);
    const pane = map.getPane(name) ?? map.createPane(name);
    pane.style.zIndex = String(zIndex);
    pane.style.pointerEvents = pointerEvents;
  }
}
