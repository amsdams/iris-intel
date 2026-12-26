import type {IitcIrisBaseLayerId, IitcIrisDataSourceSettings, IitcIrisRenderEntities, IitcIrisRenderPortal} from '../messages';
import type {StoredMapView} from './map-view-settings';
import type {UserLocation} from './user-location';
import type {InventorySnapshot} from '../agent/inventory/inventory-snapshot';
import type {PlayerTrackerSnapshot} from './player-tracker/player-tracker-state';
import type {MapRequestSnapshot} from './map-request';
import type {MapStatusSnapshot} from './map-diagnostics';
import type {BindPageComm} from '../comm/comm-map-binding';

export const MAP_ENGINES = {leaflet: 'Leaflet Canvas', maplibre: 'MapLibre GL'} as const;
export type MapEngine = keyof typeof MAP_ENGINES;
export const DEFAULT_MAP_ENGINE: MapEngine = 'leaflet';

export function isMapEngine(value: unknown): value is MapEngine {
  return typeof value === 'string' && Object.hasOwn(MAP_ENGINES, value);
}

export interface MapEngineSnapshot {
  view?: StoredMapView;
  baseLayerId?: IitcIrisBaseLayerId;
  entities?: IitcIrisRenderEntities;
  portal?: IitcIrisRenderPortal;
  dataSource?: IitcIrisDataSourceSettings;
  authRequired?: boolean;
  userLocation?: UserLocation;
  inventory?: InventorySnapshot;
  playerTracker?: PlayerTrackerSnapshot;
  mapRequest?: MapRequestSnapshot;
  mapStatus?: MapStatusSnapshot;
}

export interface MapEngineSession {
  start: (snapshot?: MapEngineSnapshot, bindComm?: BindPageComm) => boolean;
  snapshot: () => MapEngineSnapshot;
  stop: () => void;
}

declare global {
  interface Window {
    __registerIrisMapEngine?: (engine: MapEngine, session: MapEngineSession) => void;
  }
}

export function startOrRegisterMapEngine(engine: MapEngine, session: MapEngineSession): void {
  const register = import.meta.env.MODE === 'leaflet-runtime' || import.meta.env.MODE === 'maplibre-runtime'
    ? window.__registerIrisMapEngine : undefined;
  if (register) register(engine, session);
  else session.start();
}

export function sameMapDataSource(a: IitcIrisDataSourceSettings, b: IitcIrisDataSourceSettings): boolean {
  if (a.mode !== b.mode) return false;
  return a.mode === 'live' || (b.mode === 'fixture' && a.id === b.id && a.url === b.url && a.label === b.label);
}

export const MAP_ENGINE_REQUEST = 'IITC_IRIS_MAP_ENGINE_REQUEST';
export const MAP_ENGINE_STATE = 'IITC_IRIS_MAP_ENGINE_STATE';
export const MAP_ENGINE_WEBGL_UNAVAILABLE = 'IITC_IRIS_MAP_ENGINE_WEBGL_UNAVAILABLE';
