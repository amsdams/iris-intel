import type {IitcBounds, IitcLatLng, IitcDrawToolsMarker, IitcDrawToolsPolyline, IitcGetEntitiesResponse, IitcMapDataPlan} from '@iris/iitc-core';
import type {IitcIrisMissionWaypoint, IitcIrisRenderEntities, IitcIrisRenderField, IitcIrisRenderLink,
  IitcIrisRenderPortal, IitcIrisSelectedPortal} from '../messages';
import type {StoredMapView} from './map-view-settings';

export interface MapScreenPoint {x: number; y: number}

export interface MapViewport extends StoredMapView {
  bounds: IitcBounds;
}

export function getViewportCenterE6(view?: MapViewport): {latE6: number; lngE6: number} | undefined {
  return view && {latE6: Math.round(view.lat * 1_000_000), lngE6: Math.round(view.lng * 1_000_000)};
}

export interface MapBackend {
  getViewport: () => MapViewport;
  getZoom: () => number;
  setView: (center: IitcLatLng, zoom?: number) => void;
  panBy: (x: number, y: number) => void;
  resize: () => void;
  subscribeViewport: (events: MapViewportEvents) => () => void;
  onRemove: (listener: () => void) => () => void;
  remove: () => void;
}

export interface MapViewportEvents {
  onMoveStart: () => void;
  onMoveEnd: () => void;
  onZoomEnd: () => void;
}

export type MapContextHit =
  | {kind: 'portal'; portal: IitcIrisRenderPortal}
  | {kind: 'waypoint'; waypoint: IitcIrisMissionWaypoint}
  | {kind: 'link'; link: IitcIrisRenderLink; lat: number; lng: number}
  | {kind: 'field'; field: IitcIrisRenderField; lat: number; lng: number}
  | {kind: 'map'; lat: number; lng: number};

export type MapContextPicker = (point: MapScreenPoint) => MapContextHit | undefined;

export interface MapEntityRenderer {
  renderEntities: (entities: IitcIrisRenderEntities) => void;
  renderTileDebug: (plan: IitcMapDataPlan, response: IitcGetEntitiesResponse) => void;
  clearAllRenderedLayers: () => void;
}

export interface MapSelectionOverlay {
  clearPortal: () => void;
  drawPortal: (portal: IitcIrisRenderPortal, linkRange?: {range: number; isLinkable: boolean}) => void;
  clearObject: () => void;
  drawLink: (link: IitcIrisRenderLink) => void;
  drawField: (field: IitcIrisRenderField) => void;
  fitPortalRange: (portal: IitcIrisSelectedPortal, range: number) => void;
  previewLink: (link: IitcIrisRenderLink) => void;
}

export interface DrawToolsMap {
  contains: (point: IitcLatLng) => boolean;
  project: (point: IitcLatLng) => MapScreenPoint;
  unproject: (point: MapScreenPoint) => IitcLatLng;
  distance: (start: IitcLatLng, end: IitcLatLng) => number;
}

export interface DrawToolsOverlay {
  clear: () => void;
  finish?: () => void;
  drawLine: (item: IitcDrawToolsPolyline) => void;
  drawMarker: (item: IitcDrawToolsMarker) => void;
  drawCrossing: (link: IitcIrisRenderLink) => void;
  highlightLine: (item: IitcDrawToolsPolyline) => void;
  highlightMarker: (item: IitcDrawToolsMarker) => void;
}
