import L, {type Map as LeafletMap} from 'leaflet';
import type {IitcIrisRenderEntities, IitcIrisRenderPortal, IitcIrisRenderLink, IitcIrisRenderField} from '../../messages';
import type {MapContextPicker} from '../map-backend';
import {convertIitcGeodesicLatLngs} from './leaflet-geodesic';

interface LeafletContextOptions {
  getMap: () => LeafletMap | undefined;
  getEntities: () => IitcIrisRenderEntities | undefined;
  getPortalRadius: (level: number | undefined, placeholder: boolean) => number;
  isPortalVisible: (portal: IitcIrisRenderPortal) => boolean;
  isLinkVisible: (link: IitcIrisRenderLink) => boolean;
  isFieldVisible: (field: IitcIrisRenderField) => boolean;
}

const PORTAL_CONTEXT_HIT_TOLERANCE_PX = 10;
const LINK_CONTEXT_HIT_TOLERANCE_PX = 7;

export function createLeafletContextHitTest({
  getMap, getEntities, getPortalRadius, isPortalVisible, isLinkVisible, isFieldVisible,
}: LeafletContextOptions): MapContextPicker {
  function toLatLng(latE6: number, lngE6: number): [number, number] {
    return [latE6 / 1e6, lngE6 / 1e6];
  }

  function findContextPortalAtPoint(point: L.Point): IitcIrisRenderPortal | undefined {
    const latestEntities = getEntities();
    const map = getMap();
    if (!map || !latestEntities) return undefined;

    let nearest: {portal: IitcIrisRenderPortal; distance: number} | undefined;
    for (const portal of latestEntities.portals) {
      if (!isPortalVisible(portal)) continue;
      const portalPoint = map.latLngToContainerPoint(toLatLng(portal.latE6, portal.lngE6));
      const distance = point.distanceTo(portalPoint);
      const hitTolerance = getPortalRadius(portal.level, portal.isPlaceholder) + PORTAL_CONTEXT_HIT_TOLERANCE_PX;
      if (distance > hitTolerance) continue;
      if (!nearest || distance < nearest.distance) nearest = {portal, distance};
    }
    return nearest?.portal;
  }

  function getPointToSegmentDistance(point: L.Point, start: L.Point, end: L.Point): number {
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    if (dx === 0 && dy === 0) return point.distanceTo(start);
    const t = Math.max(0, Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / (dx * dx + dy * dy)));
    return point.distanceTo(L.point(start.x + t * dx, start.y + t * dy));
  }

  function findContextLinkAtPoint(point: L.Point): IitcIrisRenderLink | undefined {
    const latestEntities = getEntities();
    const map = getMap();
    if (!map || !latestEntities) return undefined;

    let nearest: {link: IitcIrisRenderLink; distance: number} | undefined;
    for (const link of latestEntities.links) {
      if (!isLinkVisible(link)) continue;
      const linePoints = convertIitcGeodesicLatLngs([toLatLng(link.oLatE6, link.oLngE6), toLatLng(link.dLatE6, link.dLngE6)])
        .map((latLng) => map.latLngToContainerPoint(latLng));
      for (let index = 0; index < linePoints.length - 1; index += 1) {
        const distance = getPointToSegmentDistance(point, linePoints[index], linePoints[index + 1]);
        if (distance > LINK_CONTEXT_HIT_TOLERANCE_PX) continue;
        if (!nearest || distance < nearest.distance) nearest = {link, distance};
      }
    }
    return nearest?.link;
  }

  function isPointInPolygon(point: L.Point, polygon: L.Point[]): boolean {
    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
      const a = polygon[i];
      const b = polygon[j];
      const intersects = (a.y > point.y) !== (b.y > point.y) &&
        point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x;
      if (intersects) inside = !inside;
    }
    return inside;
  }

  function getPolygonArea(points: L.Point[]): number {
    let area = 0;
    for (let index = 0; index < points.length; index += 1) {
      const current = points[index];
      const next = points[(index + 1) % points.length];
      area += current.x * next.y - next.x * current.y;
    }
    return Math.abs(area / 2);
  }

  function findContextFieldAtPoint(point: L.Point): IitcIrisRenderField | undefined {
    const latestEntities = getEntities();
    const map = getMap();
    if (!map || !latestEntities) return undefined;

    let smallest: {field: IitcIrisRenderField; area: number} | undefined;
    for (const field of latestEntities.fields) {
      if (!isFieldVisible(field) || field.points.length < 3) continue;
      const polygon = convertIitcGeodesicLatLngs(field.points.map((fieldPoint) => toLatLng(fieldPoint.latE6, fieldPoint.lngE6)), {closed: true})
        .map((latLng) => map.latLngToContainerPoint(latLng));
      if (!isPointInPolygon(point, polygon)) continue;
      const area = getPolygonArea(polygon);
      if (!smallest || area < smallest.area) smallest = {field, area};
    }
    return smallest?.field;
  }

  return ({x, y}) => {
    const map = getMap();
    if (!map) return undefined;
    const point = L.point(x, y);
    const portal = findContextPortalAtPoint(point);
    if (portal) return {kind: 'portal', portal};
    const link = findContextLinkAtPoint(point);
    const {lat, lng} = map.containerPointToLatLng(point);
    if (link) return {kind: 'link', link, lat, lng};
    const field = findContextFieldAtPoint(point);
    return field ? {kind: 'field', field, lat, lng} : {kind: 'map', lat, lng};
  };
}
