import {Marker} from 'maplibre-gl';
import {IITC_MISSION_ORDER} from '@iris/iitc-core';
import type {IitcIrisMissionDetails, IitcIrisMissionWaypoint, IitcIrisRenderPortal} from '../../messages';
import {feature, fromE6, position} from './maplibre-overlays';
import type {MapLibreBackend} from './maplibre-backend';

interface MissionOverlayOptions {
  getBackend: () => MapLibreBackend | undefined;
  getPortals: () => readonly IitcIrisRenderPortal[];
  getPortalRadius: (level: number | undefined, placeholder: boolean) => number;
}

export function createMapLibreMissionOverlay({getBackend, getPortals, getPortalRadius}: MissionOverlayOptions): {
  clear: () => void;
  draw: (mission: IitcIrisMissionDetails | undefined) => void;
  focusStart: (mission: IitcIrisMissionDetails | undefined) => void;
  fit: (mission: IitcIrisMissionDetails | undefined) => void;
  pick: (x: number, y: number) => IitcIrisMissionWaypoint | undefined;
} {
  let markers: Marker[] = [];
  let waypoints: IitcIrisMissionWaypoint[] = [];

  function clear(): void {
    for (const marker of markers) marker.remove();
    markers = [];
    waypoints = [];
    getBackend()?.setFeatures('missions', []);
  }

  function draw(mission: IitcIrisMissionDetails | undefined): void {
    clear();
    const backend = getBackend();
    if (!backend || !mission) return;
    const points = mission.waypoints.flatMap(waypoint => waypoint.latE6 === undefined || waypoint.lngE6 === undefined
      ? [] : [{point: position(fromE6(waypoint.latE6, waypoint.lngE6)), waypoint}]);
    const portals = getPortals();
    const features = points.map(({point, waypoint}, i) => {
      const portal = portals.find(item => item.guid === waypoint.portalGuid);
      const label = document.createElement('span');
      label.className = `iitc-iris-mission-waypoint-label${i === 0 ? ' is-start' : ''}`;
      label.textContent = String(i + 1);
      label.style.pointerEvents = 'none';
      markers.push(new Marker({element: label}).setLngLat(point).addTo(backend.map));
      return feature({type: 'Point', coordinates: point}, {
        index: i, radius: portal ? Math.max(5, getPortalRadius(portal.level, portal.isPlaceholder) * 1.75) : 5,
        color: i === 0 ? '#A6A600' : '#404000', opacity: waypoint.hidden ? 0.65 : 1,
      });
    });
    waypoints = points.map(item => item.waypoint);
    if (mission.typeNum === IITC_MISSION_ORDER.sequential && points.length > 1) {
      features.unshift(feature({type: 'LineString', coordinates: points.map(({point}) => point)}, {}));
    }
    backend.setFeatures('missions', features);
  }

  return {
    clear, draw,
    focusStart(mission): void {
      const start = mission?.waypoints.find(point => point.latE6 !== undefined && point.lngE6 !== undefined);
      if (start?.latE6 !== undefined && start.lngE6 !== undefined) {
        getBackend()?.map.panTo(position(fromE6(start.latE6, start.lngE6)));
      }
    },
    fit(mission): void {
      const b = mission?.bounds;
      if (b) getBackend()?.map.fitBounds([[b.west, b.south], [b.east, b.north]], {maxZoom: 14});
    },
    pick(x, y): IitcIrisMissionWaypoint | undefined {
      const map = getBackend()?.map;
      if (!map?.getLayer('mission-waypoints')) return undefined;
      const index: unknown = map.queryRenderedFeatures([x, y], {layers: ['mission-waypoints']})[0]?.properties.index;
      return typeof index === 'number' ? waypoints[index] : undefined;
    },
  };
}
