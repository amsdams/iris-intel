import L, {type Layer as LeafletLayer, type Map as LeafletMap} from 'leaflet';
import {getIitcPlayerTrackerEventOpacity} from '@iris/iitc-core';
import type {IitcIrisLayerSettings, IitcIrisRenderPortal} from '../../messages';
import {createPlayerTrackerMarkers, type PlayerTrackerMarkerGroup} from './player-tracker-markers';
import {createPlayerTrackerGroupPopup} from './player-tracker-group-popup';
import {createPlayerTrackerPopupContent, formatPlayerTrackerAgo, getPlayerTrackerGroupTeam, getPlayerTrackerGroupTitle} from './player-tracker-popup-content';
import {createPlayerTrackerState, type PlayerTrackerRuntime} from './player-tracker-state';

interface PlayerTrackerRuntimeOptions {
  getMap: () => LeafletMap | undefined;
  getLayerSettings: () => IitcIrisLayerSettings;
  clearLayers: () => void;
  addLayer: (layer: LeafletLayer) => void;
  repostLatestEntityStatus: () => void;
  zoomToAndShowPortal: (guid: string | undefined, lat: number, lng: number, zoom: number) => void;
  defaultZoom: number;
  assetBaseUrl: string;
  pane: string;
}

const PLAYER_TRACKER_MARKER_ICON_OPTIONS = {
  iconSize: [25, 41] as [number, number],
  iconAnchor: [12, 41] as [number, number],
  popupAnchor: [1, -34] as [number, number],
  shadowSize: [41, 41] as [number, number],
};
export function createPlayerTrackerRuntime(options: PlayerTrackerRuntimeOptions): PlayerTrackerRuntime {
  const {clearLayers, addLayer, zoomToAndShowPortal, defaultZoom} = options;
  const createPlayerTrackerPopup = createPlayerTrackerPopupContent({
    getZoom: () => options.getMap()?.getZoom(), zoomToAndShowPortal, defaultZoom,
  });
  const playerTrackerMarkers = createPlayerTrackerMarkers({
    createMarker: (group, now) => {
      const {name, player} = group.members[0];
      const last = player.events[player.events.length - 1];
      const marker = createPlayerTrackerMarker(group.latLng, name, player.team,
        getIitcPlayerTrackerEventOpacity(last.time, now), last.time);
      marker.setIcon(getPlayerTrackerGroupIcon(group));
      marker.options.title = getPlayerTrackerGroupTitle(group);
      marker.options.keyboard = group.members.length > 1;
      const map = options.getMap();
      if (map) marker.addTo(map);
      return marker;
    },
    createPopup: (group, selectedName, select) => createPlayerTrackerGroupPopup(
      group, selectedName, select, createPlayerTrackerPopup, formatPlayerTrackerAgo),
    updateMarker: (marker, group, previous) => {
      if (group.members.length !== previous.members.length || getPlayerTrackerGroupTeam(group) !== getPlayerTrackerGroupTeam(previous)) {
        marker.setIcon(getPlayerTrackerGroupIcon(group));
      }
      const title = getPlayerTrackerGroupTitle(group);
      marker.options.title = title;
      const icon = marker.getElement();
      if (icon) icon.title = title;
    },
  });

  function createPlayerTrackerMarker(latLng: [number, number], playerName: string, team: IitcIrisRenderPortal['team'], opacity: number, latestTime: number): L.Marker {
    const icon = getPlayerTrackerMarkerIcon(team, playerName);
    return L.marker(latLng, {
      icon,
      opacity,
      keyboard: false,
      pane: options.pane,
      title: `${playerName}, ${formatPlayerTrackerAgo(latestTime)} ago`,
    });
  }

  function getPlayerTrackerMarkerIcon(team: IitcIrisRenderPortal['team'], playerName: string): L.Icon | L.DivIcon {
    if ((team === 'R' || team === 'E') && options.assetBaseUrl) {
      const color = team === 'R' ? 'blue' : 'green';
      return L.icon({
        iconUrl: `${options.assetBaseUrl}images/marker-${color}.png`,
        iconRetinaUrl: `${options.assetBaseUrl}images/marker-${color}-2x.png`,
        shadowUrl: `${options.assetBaseUrl}images/marker-shadow.png`,
        className: `iitc-iris-player-tracker-marker-image iitc-iris-player-tracker-marker-${team}`,
        ...PLAYER_TRACKER_MARKER_ICON_OPTIONS,
      });
    }

    return L.divIcon({
      className: `iitc-iris-player-tracker-marker iitc-iris-player-tracker-marker-${team}`,
      html: `<span>${playerName.slice(0, 1).toUpperCase()}</span>`,
      iconSize: [22, 30],
      iconAnchor: [11, 30],
      popupAnchor: [1, -24],
    });
  }

  function getPlayerTrackerGroupIcon(group: PlayerTrackerMarkerGroup): L.Icon | L.DivIcon {
    if (group.members.length === 1) {
      const {name, player} = group.members[0];
      return getPlayerTrackerMarkerIcon(player.team, name);
    }
    return L.divIcon({
      className: `iitc-iris-player-tracker-count iitc-iris-player-tracker-marker-${getPlayerTrackerGroupTeam(group)}`,
      html: `<span>${group.members.length}</span>`,
      iconSize: [34, 34],
      iconAnchor: [17, 34],
      popupAnchor: [0, -30],
    });
  }

  return createPlayerTrackerState({
    getZoom: () => options.getMap()?.getZoom(),
    getLayerSettings: options.getLayerSettings,
    repostLatestEntityStatus: options.repostLatestEntityStatus,
    markers: playerTrackerMarkers,
    renderTraces(traces): void {
      clearLayers();
      for (const {from, to, color, weight, opacity} of traces) {
        addLayer(L.polyline([from, to], {pane: options.pane, color, weight, opacity, dashArray: '5,8', interactive: false}));
      }
    },
  });
}
