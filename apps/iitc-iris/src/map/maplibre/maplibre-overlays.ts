import type {Feature, Geometry, Position} from 'geojson';
import {LngLat, Marker} from 'maplibre-gl';
import type {IitcLatLng} from '@iris/iitc-core';
import type {IitcIrisRenderLink} from '../../messages';
import type {DrawToolsMap, DrawToolsOverlay, MapSelectionOverlay} from '../map-backend';
import {DRAW_TOOLS_CROSSING_COLOR, DRAW_TOOLS_HIGHLIGHT_COLOR, DRAW_TOOLS_LINE_OPACITY, DRAW_TOOLS_LINE_WEIGHT,
  drawToolsMarkerSvg, getDrawToolsRenderColor} from '../draw-tools/draw-tools-style';
import {convertIitcGeodesicPoints} from '../iitc-geodesic';
import {getPortalSelectionRadius, MAP_SELECTION_COLOR, PORTAL_SELECTION_STROKE} from '../map-selection-style';
import type {UserLocation} from '../user-location';
import type {MapLibreBackend} from './maplibre-backend';

export function fromE6(latE6: number, lngE6: number): IitcLatLng {
  return {lat: latE6 / 1e6, lng: lngE6 / 1e6};
}

export function position({lng, lat}: IitcLatLng): [number, number] {
  return [lng, lat];
}

export function feature(geometry: Geometry, properties: Record<string, number | string | boolean>, id?: string): Feature {
  return {type: 'Feature', geometry, properties: id === undefined ? properties : {...properties, guid: id}, id};
}

export function linkPoints(link: IitcIrisRenderLink): IitcLatLng[] {
  return [fromE6(link.oLatE6, link.oLngE6), fromE6(link.dLatE6, link.dLngE6)];
}

export function line(points: IitcLatLng[]): Geometry {
  return {type: 'LineString', coordinates: convertIitcGeodesicPoints(points).map(position)};
}

export function polygon(points: IitcLatLng[]): Geometry {
  const ring = convertIitcGeodesicPoints(points, {closed: true}).map(position);
  return {type: 'Polygon', coordinates: [[...ring, ring[0]]]};
}

// Preserve the same spherical radius and segmentation as the Leaflet range overlay.
function circleCoordinates(center: IitcLatLng, radius: number, segments = Math.max(48, Math.floor(radius / 1000))): Position[] {
  const rad = Math.PI / 180;
  const lat = center.lat * rad;
  const lng = center.lng * rad;
  const distance = radius / 6367000;
  const coordinates: Position[] = [];
  for (let index = 0; index <= segments; index++) {
    const angle = 2 * Math.PI * (index % segments) / segments;
    const pointLat = Math.asin(Math.sin(lat) * Math.cos(distance) + Math.cos(lat) * Math.sin(distance) * Math.cos(angle));
    const pointLng = lng + Math.atan2(Math.sin(angle) * Math.sin(distance) * Math.cos(lat),
      Math.cos(distance) - Math.sin(lat) * Math.sin(pointLat));
    coordinates.push([pointLng / rad, pointLat / rad]);
  }
  return coordinates;
}

function circle(center: IitcLatLng, radius: number): Geometry {
  return {type: 'LineString', coordinates: circleCoordinates(center, radius)};
}

export function createMapLibreUserLocationOverlay(getBackend: () => MapLibreBackend | undefined): {
  render: (location?: UserLocation) => void;
  dispose: () => void;
} {
  let marker: Marker | undefined;
  const dispose = (): void => { marker?.remove(); marker = undefined; };
  return {
    render(location): void {
      const backend = getBackend();
      if (!backend) return;
      backend.setFeatures('user-location', location?.accuracy === undefined ? [] : [
        feature({type: 'Polygon', coordinates: [circleCoordinates(location, location.accuracy, 64)]}, {}),
      ]);
      if (!location) { dispose(); return; }
      if (marker) { marker.setLngLat(position(location)); return; }
      const element = document.createElement('div');
      element.className = 'iitc-iris-maplibre-location-marker';
      element.setAttribute('aria-hidden', 'true');
      element.innerHTML = '<div class="iitc-iris-user-location-pin"><span></span></div>';
      marker = new Marker({element, anchor: 'bottom'}).setLngLat(position(location)).addTo(backend.map);
    },
    dispose,
  };
}

export function createMapLibreSelectionOverlay(getBackend: () => MapLibreBackend | undefined,
  getPortalRadius: (level: number | undefined, isPlaceholder: boolean) => number): MapSelectionOverlay {
  let portalFeatures: Feature[] = [];
  let objectFeatures: Feature[] = [];
  const update = (): void => getBackend()?.setFeatures('selection', [...portalFeatures, ...objectFeatures]);
  const drawSelectedLink = (link: IitcIrisRenderLink): void => {
    objectFeatures = [feature(line(linkPoints(link)), {color: MAP_SELECTION_COLOR, weight: 5, opacity: 0.95, dashed: false})];
    update();
  };
  const fit = (geometry: Geometry, padding: number): void => {
    if (geometry.type !== 'LineString' || !geometry.coordinates.length) return;
    let west = Infinity, east = -Infinity, south = Infinity, north = -Infinity;
    for (const [lng, lat] of geometry.coordinates) {
      west = Math.min(west, lng); east = Math.max(east, lng);
      south = Math.min(south, lat); north = Math.max(north, lat);
    }
    getBackend()?.map.fitBounds([[west, south], [east, north]], {padding, maxZoom: 16});
  };

  return {
    clearPortal(): void { portalFeatures = []; update(); },
    drawPortal(portal, range): void {
      const center = fromE6(portal.latE6, portal.lngE6);
      const radius = getPortalSelectionRadius(getPortalRadius(portal.level, portal.isPlaceholder));
      portalFeatures = [
        // MapLibre paints the stroke outside its radius. Leaflet centers it on the radius.
        feature({type: 'Point', coordinates: position(center)}, {
          radius: radius - PORTAL_SELECTION_STROKE / 2, weight: PORTAL_SELECTION_STROKE, color: MAP_SELECTION_COLOR,
        }),
        feature(circle(center, 40), {color: 'orange', weight: 2, opacity: 1, dashed: false}),
      ];
      if (range && range.range > 0) portalFeatures.push(feature(circle(center, range.range),
        {color: 'red', weight: 3, opacity: 1, dashed: !range.isLinkable}));
      update();
    },
    clearObject(): void { objectFeatures = []; update(); },
    drawLink: drawSelectedLink,
    drawField(field): void {
      const points = field.points.map(({latE6, lngE6}) => fromE6(latE6, lngE6));
      objectFeatures = [feature(polygon(points), {color: MAP_SELECTION_COLOR, weight: 4, opacity: 0.95, dashed: false})];
      update();
    },
    fitPortalRange(portal, range): void { fit(circle(fromE6(portal.latE6, portal.lngE6), range), 20); },
    previewLink(link): void { drawSelectedLink(link); fit(line(linkPoints(link)), 24); },
  };
}

export function createMapLibreDrawToolsOverlay(getBackend: () => MapLibreBackend | undefined): DrawToolsOverlay {
  let features: Feature[] = [];
  let markerMap: MapLibreBackend['map'] | undefined;
  const pins: {marker: Marker; color: string; point: IitcLatLng}[] = [];
  let nextPin = 0;

  function trimPins(keep: number): void {
    for (const {marker} of pins.splice(keep)) marker.remove();
  }

  return {
    clear(): void { features = []; nextPin = 0; },
    finish(): void {
      trimPins(nextPin);
      getBackend()?.setFeatures('drawings', features);
    },
    drawLine(item): void {
      features.push(feature(line(item.latLngs), {color: getDrawToolsRenderColor(item.color), weight: DRAW_TOOLS_LINE_WEIGHT,
        opacity: DRAW_TOOLS_LINE_OPACITY, dashed: false}));
    },
    drawMarker(item): void {
      const map = getBackend()?.map;
      if (!map) return;
      if (markerMap !== map) {
        trimPins(0);
        markerMap = map;
        map.once('remove', () => {
          if (markerMap !== map) return;
          trimPins(0);
          markerMap = undefined;
        });
      }
      const color = getDrawToolsRenderColor(item.color);
      const existing = pins[nextPin];
      if (existing) {
        if (existing.point.lat !== item.latLng.lat || existing.point.lng !== item.latLng.lng) {
          existing.marker.setLngLat(position(item.latLng));
          existing.point = item.latLng;
        }
        if (existing.color !== color) {
          existing.marker.getElement().innerHTML = drawToolsMarkerSvg(color);
          existing.color = color;
        }
      } else {
        const element = document.createElement('div');
        element.className = 'iitc-iris-draw-tools-marker';
        element.setAttribute('aria-hidden', 'true');
        element.style.pointerEvents = 'none';
        element.innerHTML = drawToolsMarkerSvg(color);
        const marker = new Marker({element, anchor: 'bottom', offset: [0.5, 0]}).setLngLat(position(item.latLng)).addTo(map);
        pins.push({marker, color, point: item.latLng});
      }
      nextPin++;
    },
    drawCrossing(link): void {
      features.push(feature(line(linkPoints(link)), {color: DRAW_TOOLS_CROSSING_COLOR, weight: 4, opacity: 0.95, dashed: true}));
    },
    highlightLine(item): void {
      features.push(feature(line(item.latLngs), {color: DRAW_TOOLS_HIGHLIGHT_COLOR, weight: DRAW_TOOLS_LINE_WEIGHT + 5,
        opacity: 0.95, dashed: false}));
    },
    highlightMarker(item): void {
      features.push(feature({type: 'Point', coordinates: position(item.latLng)},
        {color: DRAW_TOOLS_HIGHLIGHT_COLOR, radius: 14.5, opacity: 0.95, weight: 3}));
    },
  };
}

export function getMapLibreDrawToolsMap(backend: MapLibreBackend): DrawToolsMap {
  const {map} = backend;
  const bounds = map.getBounds();
  return {
    contains: point => bounds.contains(position(point)),
    project: point => map.project(position(point)),
    unproject: ({x, y}) => map.unproject([x, y]),
    distance: (a, b) => new LngLat(a.lng, a.lat).distanceTo(new LngLat(b.lng, b.lat)),
  };
}
