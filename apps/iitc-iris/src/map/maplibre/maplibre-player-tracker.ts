import {Marker, Popup} from 'maplibre-gl';
import type {IitcIrisLayerSettings} from '../../messages';
import {DEFAULT_ZOOM} from '../map-view-settings';
import {createPlayerTrackerMarkers, type PlayerTrackerMarkerGroup} from '../player-tracker/player-tracker-markers';
import {createPlayerTrackerGroupPopup} from '../player-tracker/player-tracker-group-popup';
import {createPlayerTrackerPopupContent, formatPlayerTrackerAgo, getPlayerTrackerGroupTeam, getPlayerTrackerGroupTitle}
  from '../player-tracker/player-tracker-popup-content';
import {createPlayerTrackerState, type PlayerTrackerRuntime} from '../player-tracker/player-tracker-state';
import type {MapLibreBackend} from './maplibre-backend';
import {feature} from './maplibre-overlays';

function updateMarkerAppearance(element: HTMLElement, group: PlayerTrackerMarkerGroup, assets: string): void {
  const team = getPlayerTrackerGroupTeam(group);
  const child = document.createElement('span');
  if (group.members.length > 1) {
    child.className = `iitc-iris-player-tracker-count iitc-iris-player-tracker-marker-${team}`;
    const count = document.createElement('span');
    count.textContent = String(group.members.length);
    child.append(count);
  } else if (assets && (team === 'R' || team === 'E')) {
    const color = team === 'R' ? 'blue' : 'green';
    const image = document.createElement('img');
    image.src = `${assets}images/marker-${color}.png`;
    image.srcset = `${assets}images/marker-${color}-2x.png 2x`;
    image.width = 25;
    image.height = 41;
    image.alt = '';
    child.append(image);
  } else {
    child.className = `iitc-iris-player-tracker-marker iitc-iris-player-tracker-marker-${team}`;
    const initial = document.createElement('span');
    initial.textContent = group.members[0].name.slice(0, 1).toUpperCase();
    child.append(initial);
  }
  element.replaceChildren(child);
}

function createMarker(backend: MapLibreBackend, group: PlayerTrackerMarkerGroup, assets: string): {
  element: HTMLElement;
  remove: () => void;
  bindPopup: (content: () => HTMLElement, options: {className: string}) => void;
  on: (event: 'popupclose', listener: () => void) => void;
  getPopup: () => {update: () => void};
  getLatLng: () => {equals: (point: [number, number]) => boolean};
  setLatLng: (point: [number, number]) => void;
  setOpacity: (opacity: number) => void;
} {
  const element = document.createElement('div');
  element.className = 'iitc-iris-maplibre-player-tracker-marker';
  element.title = getPlayerTrackerGroupTitle(group);
  updateMarkerAppearance(element, group, assets);
  const [lat, lng] = group.latLng;
  const marker = new Marker({element, anchor: 'bottom'}).setLngLat([lng, lat]).addTo(backend.map);
  const popup = new Popup({className: 'iitc-iris-player-tracker-maplibre-popup', offset: 32, maxWidth: '400px'});
  let renderContent: (() => HTMLElement) | undefined;
  function update(): void {
    if (popup.isOpen() && renderContent) popup.setDOMContent(renderContent());
  }
  popup.on('open', update);
  return {
    element,
    remove: (): void => { marker.remove(); },
    bindPopup: (content): void => { renderContent = content; marker.setPopup(popup.setDOMContent(content())); },
    on: (_event, listener): void => { popup.on('close', listener); },
    getPopup: (): {update: () => void} => ({update}),
    getLatLng: (): {equals: (point: [number, number]) => boolean} => ({equals: ([lat, lng]): boolean => {
      const point = marker.getLngLat();
      return point.lat === lat && point.lng === lng;
    }}),
    setLatLng: ([lat, lng]): void => { marker.setLngLat([lng, lat]); },
    setOpacity: (opacity): void => { element.style.opacity = String(opacity); },
  };
}

export function createMapLibrePlayerTracker({getBackend, getLayerSettings, repostLatestEntityStatus, zoomToAndShowPortal, assets}: {
  getBackend: () => MapLibreBackend | undefined;
  getLayerSettings: () => IitcIrisLayerSettings;
  repostLatestEntityStatus: () => void;
  zoomToAndShowPortal: (guid: undefined, lat: number, lng: number, zoom: number) => void;
  assets: string;
}): PlayerTrackerRuntime {
  const getZoom = (): number | undefined => getBackend()?.getZoom();
  const createPlayerPopup = createPlayerTrackerPopupContent({getZoom, defaultZoom: DEFAULT_ZOOM, zoomToAndShowPortal});
  const markers = createPlayerTrackerMarkers({
    createMarker: group => {
      const backend = getBackend();
      if (!backend) throw new Error('Player Tracker markers require an active map');
      return createMarker(backend, group, assets);
    },
    createPopup: (group, selectedName, select) => createPlayerTrackerGroupPopup(group, selectedName, select,
      createPlayerPopup, formatPlayerTrackerAgo),
    updateMarker(marker, group, previous): void {
      if (group.members.length !== previous.members.length || getPlayerTrackerGroupTeam(group) !== getPlayerTrackerGroupTeam(previous) ||
        group.members[0].name !== previous.members[0].name) updateMarkerAppearance(marker.element, group, assets);
      marker.element.title = getPlayerTrackerGroupTitle(group);
    },
  });
  return createPlayerTrackerState({
    getZoom, getLayerSettings, repostLatestEntityStatus, markers,
    renderTraces(traces): void {
      getBackend()?.setFeatures('player-traces', traces.map(({from, to, color, weight, opacity}) =>
        feature({type: 'LineString', coordinates: [[from[1], from[0]], [to[1], to[0]]]}, {color, weight, opacity})));
    },
  });
}
