import type {IitcIrisRenderEntities, IitcIrisRenderPortal, IitcIrisRenderLink, IitcIrisRenderField,
  IitcIrisMapContextPortalAnchor, IitcIrisMissionWaypoint} from '../messages';
import {createIitcIrisMapContextMessage, installIitcIrisContextGestures} from './map-context-runtime';
import type {MapContextPicker, MapScreenPoint} from './map-backend';
import {
  getIitcMapContextFieldPerimeterMeters,
  getIitcMapContextFieldPortalAnchors,
  getIitcMapContextFieldPortalGuids,
  getIitcMapContextLinkDistanceMeters,
  getIitcMapContextLinkPortalAnchors,
  getIitcMapContextLinkPortalGuids,
  planIitcMapContextPoint,
} from '@iris/iitc-core';

interface MapContextOptions {
  getZoom: () => number | undefined;
  hitTest: MapContextPicker;
  getEntities: () => IitcIrisRenderEntities | undefined;
  selectPortal: (portal: IitcIrisRenderPortal) => void;
  selectMapObject: (type: 'link' | 'field', guid: string) => void;
  clearSelectedMapObject: () => void;
  zoomToAndShowPortal: (guid: string | undefined, lat: number | undefined, lng: number | undefined, zoom: number | undefined) => void;
  findPortalByGuidOrLatLng: (guid: string | undefined, lat: number | undefined, lng: number | undefined) => IitcIrisRenderPortal | undefined;
}

const LONG_PRESS_MS = 600;
const LONG_PRESS_MOVE_TOLERANCE_PX = 12;
const LONG_PRESS_CLICK_SUPPRESS_MS = 700;

/** Route map context hits and gestures into shared selection and panel actions. */
export function createMapContextActions(options: MapContextOptions): {
  openPortalContext: typeof openPortalContext;
  openMapContextAtPoint: typeof openMapContextAtPoint;
  openMissionWaypointContext: typeof openMissionWaypointContext;
  installContextLongPress: typeof installContextLongPress;
  isPortalClickSuppressed: () => boolean;
} {
  const {getZoom, hitTest, getEntities,
    selectPortal, selectMapObject, clearSelectedMapObject, zoomToAndShowPortal, findPortalByGuidOrLatLng} = options;
  let suppressPortalClickUntil = 0;
  let lastContextPostAt = 0;

  function postMapContext(lat: number, lng: number, portal?: IitcIrisRenderPortal): void {
    lastContextPostAt = performance.now();
    const plan = planIitcMapContextPoint({lat, lng, zoom: getZoom(), portal});
    window.postMessage(createIitcIrisMapContextMessage(plan.payload), '*');
  }

  function postPortalContextReference(guid: string | undefined, lat: number, lng: number): void {
    lastContextPostAt = performance.now();
    window.postMessage(createIitcIrisMapContextMessage({
      lat,
      lng,
      zoom: getZoom(),
      portalGuid: guid,
      portalLat: lat,
      portalLng: lng,
    }), '*');
  }

  function postMapObjectContext(
    contextTarget: 'link' | 'field',
    lat: number,
    lng: number,
    object: {guid: string; team: 'E' | 'R' | 'N' | 'M'; portalGuids: string[]; portalAnchors: IitcIrisMapContextPortalAnchor[]; distanceMeters?: number},
  ): void {
    lastContextPostAt = performance.now();
    const plan = planIitcMapContextPoint({lat, lng, zoom: getZoom(), [contextTarget]: object});
    window.postMessage(createIitcIrisMapContextMessage(plan.payload), '*');
  }

  function openPortalContext(portal: IitcIrisRenderPortal): void {
    suppressPortalClickUntil = Date.now() + LONG_PRESS_CLICK_SUPPRESS_MS;
    selectPortal(portal);
    postMapContext(portal.latE6 / 1_000_000, portal.lngE6 / 1_000_000, portal);
  }

  function openMapContextAtPoint(point: MapScreenPoint): void {
    const hit = hitTest(point);
    if (!hit) return;
    if (hit.kind === 'waypoint') {
      openMissionWaypointContext(hit.waypoint);
      return;
    }
    if (hit.kind === 'portal') {
      openPortalContext(hit.portal);
      return;
    }
    if (hit.kind === 'link') {
      const {link, lat, lng} = hit;
      selectMapObject('link', link.guid);
      postMapObjectContext('link', lat, lng, {
        guid: link.guid,
        team: link.team,
        portalGuids: getLinkPortalGuids(link),
        portalAnchors: getLinkPortalAnchors(link),
        distanceMeters: getLinkDistanceMeters(link),
      });
      return;
    }
    if (hit.kind === 'field') {
      const {field, lat, lng} = hit;
      selectMapObject('field', field.guid);
      postMapObjectContext('field', lat, lng, {
        guid: field.guid,
        team: field.team,
        portalGuids: getFieldPortalGuids(field),
        portalAnchors: getFieldPortalAnchors(field),
        distanceMeters: getFieldPerimeterMeters(field),
      });
      return;
    }
    clearSelectedMapObject();
    postMapContext(hit.lat, hit.lng);
  }

  function getPortalLabelByGuid(guid: string | undefined, fallback: string): string {
    const latestEntities = getEntities();
    if (!guid || !latestEntities) return fallback;
    const portal = latestEntities.portals.find((candidate) => candidate.guid === guid);
    return portal?.title || guid;
  }

  function getLinkPortalGuids(link: IitcIrisRenderLink): string[] {
    return getIitcMapContextLinkPortalGuids(link);
  }

  function getLinkPortalAnchors(link: IitcIrisRenderLink): IitcIrisMapContextPortalAnchor[] {
    return getIitcMapContextLinkPortalAnchors(link, getPortalLabelByGuid);
  }

  function getLinkDistanceMeters(link: IitcIrisRenderLink): number {
    return getIitcMapContextLinkDistanceMeters(link);
  }

  function getFieldPortalGuids(field: IitcIrisRenderField): string[] {
    return getIitcMapContextFieldPortalGuids(field);
  }

  function getFieldPortalAnchors(field: IitcIrisRenderField): IitcIrisMapContextPortalAnchor[] {
    return getIitcMapContextFieldPortalAnchors(field, getPortalLabelByGuid);
  }

  function getFieldPerimeterMeters(field: IitcIrisRenderField): number | undefined {
    return getIitcMapContextFieldPerimeterMeters(field);
  }

  function openMissionWaypointContext(waypoint: IitcIrisMissionWaypoint): void {
    if (waypoint.latE6 === undefined || waypoint.lngE6 === undefined) return;
    const lat = waypoint.latE6 / 1_000_000;
    const lng = waypoint.lngE6 / 1_000_000;
    const portal = findPortalByGuidOrLatLng(waypoint.portalGuid, lat, lng);
    if (portal) {
      openPortalContext(portal);
      return;
    }
    suppressPortalClickUntil = Date.now() + LONG_PRESS_CLICK_SUPPRESS_MS;
    zoomToAndShowPortal(waypoint.portalGuid, lat, lng, undefined);
    postPortalContextReference(waypoint.portalGuid, lat, lng);
  }

  function installContextLongPress(container: HTMLElement): () => void {
    return installIitcIrisContextGestures(container, {
      longPressMs: LONG_PRESS_MS,
      moveTolerancePx: LONG_PRESS_MOVE_TOLERANCE_PX,
      onLongPressStarted: () => {
        suppressPortalClickUntil = Date.now() + LONG_PRESS_CLICK_SUPPRESS_MS;
      },
      onContextPoint: openMapContextAtPoint,
      getLastContextPostAt: () => lastContextPostAt,
    });
  }

  return {openPortalContext, openMapContextAtPoint, openMissionWaypointContext, installContextLongPress,
    isPortalClickSuppressed: () => Date.now() < suppressPortalClickUntil};
}
