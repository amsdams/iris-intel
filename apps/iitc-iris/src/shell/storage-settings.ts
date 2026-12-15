import {readLocalStorage, writeLocalStorage} from '../platform/storage';
import {BASE_LAYER_STORAGE_KEY, DEFAULT_BASE_LAYER_ID, normalizeBaseLayerId} from '../map/layers/base-layer-settings';
export {isBaseLayerId} from '../map/layers/base-layer-settings';
import {getExtensionUrl} from '../platform/assets';
import { DEFAULT_LAYER_SETTINGS } from '../map/layers/layer-registry';
import { normalizePortalHighlighterId } from '../map/layers/highlighter-registry';
import {
  DEFAULT_OPTIONAL_TOOL_AVAILABILITY,
  OPTIONAL_TOOL_IDS,
  isSheetId,
  isSidePanelId,
  type OptionalToolAvailability,
  type IitcIrisSheetId as SheetId,
  type IitcIrisSidePanelId as SidePanelId,
} from './menu-registry';
import {
  DEFAULT_PORTAL_DETAIL_SECTION_SETTINGS,
  PORTAL_DETAIL_SECTION_REGISTRY,
  type IitcIrisPortalDetailSectionId as PortalSectionId,
} from '../portals/portal-detail-section-registry';
import type {
  IitcIrisBaseLayerId,
  IitcIrisCommTab,
  IitcIrisDataSourceSettings,
  IitcIrisHighlighterSettings,
  IitcIrisLayerSettings,
  IitcIrisLifecycleSettings,
  IitcIrisPortalHighlighterId,
} from '../messages';
import {MAP_VIEW_STORAGE_KEY, defaultMapView, parseStoredMapView, parseUrlMapView, type StoredMapView} from '../map/map-view-settings';

export const LOGIN_BYPASS_STORAGE_KEY = 'iitc-iris:login-bypass-until';
export const COMM_TAB_STORAGE_KEY = 'iitc-chat-tab';
export const LAYER_SETTINGS_STORAGE_KEY = 'iitc-iris:layer-settings';
export const HIGHLIGHTER_SETTINGS_STORAGE_KEY = 'iitc-iris:highlighter-settings';
export const DATA_SOURCE_STORAGE_KEY = 'iitc-iris:data-source';
export const LIFECYCLE_SETTINGS_STORAGE_KEY = 'iitc-iris:lifecycle-settings';
export const DEBUG_DOCK_STORAGE_KEY = 'iitc-iris:debug-dock';
export const SIDE_PANEL_STORAGE_KEY = 'iitc-iris:side-panel';
export const ACTIVE_SHEET_STORAGE_KEY = 'iitc-iris:active-sheet';
export const PORTAL_SECTION_STORAGE_KEY = 'iitc-iris:portal-sections';
export const SHORTCUTS_ENABLED_STORAGE_KEY = 'iitc-iris:shortcuts-enabled';
export const MAP_FOCUS_MODE_STORAGE_KEY = 'iitc-iris:map-focus-mode';


export interface DataSourceOption {
  id: string;
  label: string;
  title: string;
  mode: 'live' | 'fixture';
  fixturePath?: string;
  lat?: number;
  lng?: number;
  zoom?: number;
}

export const DATA_SOURCE_OPTIONS: readonly DataSourceOption[] = [
  { id: 'live', label: 'Live', title: 'Fetch live Intel getEntities responses', mode: 'live' },
];

export function normalizeDataSourceId(id: string | null | undefined): string {
  return DATA_SOURCE_OPTIONS.find((option) => option.id === id)?.id ?? 'live';
}

export function createDataSourceSettings(id: string): IitcIrisDataSourceSettings {
  const normalizedId = normalizeDataSourceId(id);
  const option = DATA_SOURCE_OPTIONS.find((candidate) => candidate.id === normalizedId) ?? DATA_SOURCE_OPTIONS[0];
  if (option.mode === 'live' || !option.fixturePath) return { mode: 'live' };
  const url = getExtensionUrl(option.fixturePath);
  return {
    mode: 'fixture',
    id: option.id,
    label: option.label,
    url,
  };
}

export function loadUrlMapView(): StoredMapView | null {
  try {
    if (typeof window === 'undefined') return null;
    return parseUrlMapView(window.location.search);
  } catch {
    return null;
  }
}

export function loadStoredMapView(): StoredMapView {
  return readLocalStorage(storage => parseStoredMapView(storage?.getItem(MAP_VIEW_STORAGE_KEY) ?? null), defaultMapView);
}

export function loadInitialMapView(): StoredMapView {
  return loadUrlMapView() ?? loadStoredMapView();
}

export function storeMapView(view: StoredMapView): void {
  writeLocalStorage(storage => storage?.setItem(MAP_VIEW_STORAGE_KEY, JSON.stringify(view)));
}

export function loadStoredBaseLayerId(): IitcIrisBaseLayerId {
  return readLocalStorage(storage => {
    const value = storage?.getItem(BASE_LAYER_STORAGE_KEY);
    return normalizeBaseLayerId(value);
  }, () => DEFAULT_BASE_LAYER_ID);
}

export function isLayerSettings(value: unknown): value is Partial<IitcIrisLayerSettings> {
  return !!value && typeof value === 'object';
}

type LegacyStoredLayerSettings = Partial<IitcIrisLayerSettings> & {
  drawnItems?: unknown;
  levelFill?: unknown;
  healthFill?: unknown;
  historyCaptured?: unknown;
  historyVisited?: unknown;
  historyScoutControlled?: unknown;
};

const LEGACY_DISABLED_DRAWING_TOOLS_KEY = 'iitc-iris:disabled-drawing-tools';

export function loadStoredLayerSettings(): IitcIrisLayerSettings {
  return readLocalStorage(storage => {
    const value = storage?.getItem(LAYER_SETTINGS_STORAGE_KEY);
    if (!value) return DEFAULT_LAYER_SETTINGS;
    const parsed = JSON.parse(value) as unknown;
    if (!isLayerSettings(parsed)) return DEFAULT_LAYER_SETTINGS;
    const legacyParsed = parsed as LegacyStoredLayerSettings;
    const legacyPlayerTracker = typeof parsed.playerTracker === 'boolean' ? parsed.playerTracker : undefined;
    const storedKeyCount = (parsed as Record<string, unknown>).keyCount;
    return {
      fields: typeof parsed.fields === 'boolean' ? parsed.fields : DEFAULT_LAYER_SETTINGS.fields,
      links: typeof parsed.links === 'boolean' ? parsed.links : DEFAULT_LAYER_SETTINGS.links,
      portals: typeof parsed.portals === 'boolean' ? parsed.portals : DEFAULT_LAYER_SETTINGS.portals,
      unclaimedPortals: typeof parsed.unclaimedPortals === 'boolean' ? parsed.unclaimedPortals : DEFAULT_LAYER_SETTINGS.unclaimedPortals,
      level1Portals: typeof parsed.level1Portals === 'boolean' ? parsed.level1Portals : DEFAULT_LAYER_SETTINGS.level1Portals,
      level2Portals: typeof parsed.level2Portals === 'boolean' ? parsed.level2Portals : DEFAULT_LAYER_SETTINGS.level2Portals,
      level3Portals: typeof parsed.level3Portals === 'boolean' ? parsed.level3Portals : DEFAULT_LAYER_SETTINGS.level3Portals,
      level4Portals: typeof parsed.level4Portals === 'boolean' ? parsed.level4Portals : DEFAULT_LAYER_SETTINGS.level4Portals,
      level5Portals: typeof parsed.level5Portals === 'boolean' ? parsed.level5Portals : DEFAULT_LAYER_SETTINGS.level5Portals,
      level6Portals: typeof parsed.level6Portals === 'boolean' ? parsed.level6Portals : DEFAULT_LAYER_SETTINGS.level6Portals,
      level7Portals: typeof parsed.level7Portals === 'boolean' ? parsed.level7Portals : DEFAULT_LAYER_SETTINGS.level7Portals,
      level8Portals: typeof parsed.level8Portals === 'boolean' ? parsed.level8Portals : DEFAULT_LAYER_SETTINGS.level8Portals,
      resistance: typeof parsed.resistance === 'boolean' ? parsed.resistance : DEFAULT_LAYER_SETTINGS.resistance,
      enlightened: typeof parsed.enlightened === 'boolean' ? parsed.enlightened : DEFAULT_LAYER_SETTINGS.enlightened,
      machina: typeof parsed.machina === 'boolean' ? parsed.machina : DEFAULT_LAYER_SETTINGS.machina,
      ornaments: typeof parsed.ornaments === 'boolean' ? parsed.ornaments : DEFAULT_LAYER_SETTINGS.ornaments,
      artifacts: typeof parsed.artifacts === 'boolean' ? parsed.artifacts : DEFAULT_LAYER_SETTINGS.artifacts,
      labels: typeof parsed.labels === 'boolean' ? parsed.labels : DEFAULT_LAYER_SETTINGS.labels,
      tiles: typeof parsed.tiles === 'boolean' ? parsed.tiles : DEFAULT_LAYER_SETTINGS.tiles,
      drawnLinks: typeof parsed.drawnLinks === 'boolean'
        ? parsed.drawnLinks
        : typeof legacyParsed.drawnItems === 'boolean'
          ? legacyParsed.drawnItems
          : DEFAULT_LAYER_SETTINGS.drawnLinks,
      drawnMarkers: typeof parsed.drawnMarkers === 'boolean'
        ? parsed.drawnMarkers
        : typeof legacyParsed.drawnItems === 'boolean'
          ? legacyParsed.drawnItems
          : DEFAULT_LAYER_SETTINGS.drawnMarkers,
      playerTracker: DEFAULT_LAYER_SETTINGS.playerTracker,
      playerTrackerActive: parsed.playerTrackerActive !== false,
      playerTrackerResistance: typeof parsed.playerTrackerResistance === 'boolean'
        ? parsed.playerTrackerResistance
        : legacyPlayerTracker ?? DEFAULT_LAYER_SETTINGS.playerTrackerResistance,
      playerTrackerEnlightened: typeof parsed.playerTrackerEnlightened === 'boolean'
        ? parsed.playerTrackerEnlightened
        : legacyPlayerTracker ?? DEFAULT_LAYER_SETTINGS.playerTrackerEnlightened,
      playerTrackerMachina: typeof parsed.playerTrackerMachina === 'boolean'
        ? parsed.playerTrackerMachina
        : legacyPlayerTracker ?? DEFAULT_LAYER_SETTINGS.playerTrackerMachina,
      keyCount: storedKeyCount === true || storedKeyCount === 'on',
    };
  }, () => DEFAULT_LAYER_SETTINGS);
}

export function legacyHighlighterFromLayerSettings(
  legacyLayerSettings?: LegacyStoredLayerSettings,
): IitcIrisPortalHighlighterId {
  if (legacyLayerSettings?.levelFill === true) return 'level-color';
  if (legacyLayerSettings?.healthFill === true) return 'needs-recharge';
  if (legacyLayerSettings?.historyCaptured === 'on') return 'history-captured';
  if (legacyLayerSettings?.historyVisited === 'on') return 'history-visited';
  if (legacyLayerSettings?.historyCaptured === 'invert') return 'history-not-captured';
  if (legacyLayerSettings?.historyVisited === 'invert') return 'history-not-visited';
  if (legacyLayerSettings?.historyScoutControlled === 'on') return 'history-scout-controlled';
  if (legacyLayerSettings?.historyScoutControlled === 'invert') return 'history-not-scout-controlled';
  return 'none';
}

export function loadStoredHighlighterSettings(): IitcIrisHighlighterSettings {
  return readLocalStorage(storage => {
    const value = storage?.getItem(HIGHLIGHTER_SETTINGS_STORAGE_KEY);
    const legacyLayerValue = storage?.getItem(LAYER_SETTINGS_STORAGE_KEY);
    const legacyParsed = legacyLayerValue ? JSON.parse(legacyLayerValue) as unknown : undefined;
    const legacyStoredLayerSettings = isLayerSettings(legacyParsed) ? legacyParsed as LegacyStoredLayerSettings : undefined;
    if (!value) return { active: legacyHighlighterFromLayerSettings(legacyStoredLayerSettings) };
    const parsed = JSON.parse(value) as Partial<IitcIrisHighlighterSettings>;
    return { active: normalizePortalHighlighterId(parsed.active) };
  }, () => ({ active: legacyHighlighterFromLayerSettings() }));
}

export function loadStoredDataSourceId(): string {
  return readLocalStorage(storage => normalizeDataSourceId(storage?.getItem(DATA_SOURCE_STORAGE_KEY)), () => 'live');
}

export function loadStoredLifecycleSettings(): IitcIrisLifecycleSettings {
  return readLocalStorage(storage => {
    const value = storage?.getItem(LIFECYCLE_SETTINGS_STORAGE_KEY);
    if (!value) return { iitcMovementDelay: false };
    const parsed = JSON.parse(value) as Partial<IitcIrisLifecycleSettings>;
    return { iitcMovementDelay: parsed.iitcMovementDelay === true };
  }, () => ({ iitcMovementDelay: false }));
}

export function loadStoredLayerPreferences(): {layers: IitcIrisLayerSettings; optionalTools: OptionalToolAvailability} {
  const layers = loadStoredLayerSettings();
  const optionalTools = readLocalStorage(storage => {
    const stored = JSON.parse(storage?.getItem(LAYER_SETTINGS_STORAGE_KEY) ?? 'null') as
      {optionalTools?: Partial<OptionalToolAvailability>; drawingTools?: {drawLinks?: boolean; drawMarkers?: boolean}} | null;
    const availability = {...DEFAULT_OPTIONAL_TOOL_AVAILABILITY};
    if (stored?.optionalTools || stored?.drawingTools) {
      for (const id of OPTIONAL_TOOL_IDS) {
        const enabled = stored.optionalTools?.[id] ??
          (id === 'drawLinks' || id === 'drawMarkers' ? stored.drawingTools?.[id] : undefined);
        if (typeof enabled === 'boolean') availability[id] = enabled;
      }
      return availability;
    }
    const disabled: unknown = JSON.parse(storage?.getItem(LEGACY_DISABLED_DRAWING_TOOLS_KEY) ?? 'null');
    if (Array.isArray(disabled)) {
      availability.drawLinks = !disabled.includes('drawLinks');
      availability.drawMarkers = !disabled.includes('drawMarkers');
    }
    return availability;
  }, () => ({...DEFAULT_OPTIONAL_TOOL_AVAILABILITY}));
  return {layers, optionalTools};
}

export function storeLayerSettings(value: IitcIrisLayerSettings,
  optionalTools: OptionalToolAvailability = DEFAULT_OPTIONAL_TOOL_AVAILABILITY): void {
  writeLocalStorage(storage => {
    if (!storage) return;
    storage.setItem(LAYER_SETTINGS_STORAGE_KEY, JSON.stringify({...value, optionalTools}, (key, entry: unknown) =>
      key === 'portalInsights' ? undefined : entry));
    storage.removeItem(LEGACY_DISABLED_DRAWING_TOOLS_KEY);
  });
}

export function storeHighlighterSettings(value: IitcIrisHighlighterSettings): void {
  writeLocalStorage(storage => storage?.setItem(HIGHLIGHTER_SETTINGS_STORAGE_KEY, JSON.stringify(value)));
}

export function storeDataSourceId(value: string): void {
  writeLocalStorage(storage => storage?.setItem(DATA_SOURCE_STORAGE_KEY, normalizeDataSourceId(value)));
}

export function storeLifecycleSettings(value: IitcIrisLifecycleSettings): void {
  writeLocalStorage(storage => storage?.setItem(LIFECYCLE_SETTINGS_STORAGE_KEY, JSON.stringify(value)));
}

export function loadStoredDebugDockVisible(): boolean {
  return readLocalStorage(storage => storage?.getItem(DEBUG_DOCK_STORAGE_KEY) === 'true', () => false);
}

export function storeDebugDockVisible(value: boolean): void {
  writeLocalStorage(storage => storage?.setItem(DEBUG_DOCK_STORAGE_KEY, value ? 'true' : 'false'));
}

export function isCommTab(value: string | null): value is IitcIrisCommTab {
  return value === 'all' || value === 'faction' || value === 'alerts';
}

export function loadStoredCommTab(): IitcIrisCommTab {
  return readLocalStorage(storage => {
    const value = storage?.getItem(COMM_TAB_STORAGE_KEY);
    return isCommTab(value ?? null) ? (value as IitcIrisCommTab) : 'all';
  }, () => 'all');
}

export function storeCommTab(value: IitcIrisCommTab): void {
  writeLocalStorage(storage => storage?.setItem(COMM_TAB_STORAGE_KEY, value));
}

export function loadStoredSidePanelId(): SidePanelId | null {
  return readLocalStorage(storage => {
    const value = storage?.getItem(SIDE_PANEL_STORAGE_KEY);
    return isSidePanelId(value) ? value : null;
  }, () => null);
}

export function loadStoredActiveSheet(): SheetId {
  return readLocalStorage(storage => {
    const value = storage?.getItem(ACTIVE_SHEET_STORAGE_KEY);
    if (isSheetId(value)) return value;
    return loadStoredSidePanelId() ?? 'map';
  }, () => loadStoredSidePanelId() ?? 'map');
}

export function storeActiveSheet(value: SheetId): void {
  writeLocalStorage(storage => storage?.setItem(ACTIVE_SHEET_STORAGE_KEY, value));
}

export function loadStoredPortalSections(): Record<PortalSectionId, boolean> {
  return readLocalStorage(storage => {
    const parsed = JSON.parse(storage?.getItem(PORTAL_SECTION_STORAGE_KEY) ?? '{}') as Partial<
      Record<PortalSectionId, boolean>
    >;
    return Object.fromEntries(
      PORTAL_DETAIL_SECTION_REGISTRY.map((entry) => [
        entry.id,
        typeof parsed[entry.id] === 'boolean' ? parsed[entry.id] : entry.defaultOpen,
      ]),
    ) as Record<PortalSectionId, boolean>;
  }, () => DEFAULT_PORTAL_DETAIL_SECTION_SETTINGS);
}

export function storePortalSections(value: Record<PortalSectionId, boolean>): void {
  writeLocalStorage(storage => storage?.setItem(PORTAL_SECTION_STORAGE_KEY, JSON.stringify(value)));
}

export function loadStoredBoolean(key: string, fallback: boolean): boolean {
  return readLocalStorage(storage => {
    const value = storage?.getItem(key);
    if (value === 'true') return true;
    if (value === 'false') return false;
    return fallback;
  }, () => fallback);
}

export function storeBoolean(key: string, value: boolean): void {
  writeLocalStorage(storage => storage?.setItem(key, value ? 'true' : 'false'));
}

export function storeSidePanelId(value: SidePanelId | null): void {
  writeLocalStorage(storage => {
    if (value) {
      storage?.setItem(SIDE_PANEL_STORAGE_KEY, value);
    } else {
      storage?.removeItem(SIDE_PANEL_STORAGE_KEY);
    }
  });
}
