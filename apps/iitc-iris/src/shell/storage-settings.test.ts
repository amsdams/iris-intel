import { describe, expect, it, beforeEach } from 'vitest';
import {
  createDataSourceSettings,
  DATA_SOURCE_OPTIONS,
  loadStoredActiveSheet,
  loadStoredBaseLayerId,
  loadStoredBoolean,
  loadStoredDataSourceId,
  loadStoredCommTab,
  loadStoredHighlighterSettings,
  loadStoredLayerSettings,
  loadStoredLayerPreferences,
  loadStoredLifecycleSettings,
  loadStoredPortalSections,
  DATA_SOURCE_STORAGE_KEY,
  PORTAL_SECTION_STORAGE_KEY,
  storeActiveSheet,
  storeBoolean,
  storeDataSourceId,
  storeLayerSettings,
  storePortalSections,
} from './storage-settings';
import {defaultMapView} from '../map/map-view-settings';
import { DEFAULT_LAYER_SETTINGS } from '../map/layers/layer-registry';

function mockLocalStorage(): Storage {
  let store = new Map<string, string>();
  return {
    getItem: (key: string): string | null => store.get(key) ?? null,
    setItem: (key: string, value: string): void => {
      store.set(key, value);
    },
    removeItem: (key: string): void => {
      store.delete(key);
    },
    clear: (): void => {
      store = new Map<string, string>();
    },
    key: (index: number): string | null => Array.from(store.keys())[index] ?? null,
    get length(): number {
      return store.size;
    },
  };
}

describe('content-storage-settings', () => {
  beforeEach(() => {
    (globalThis as unknown as { window: { localStorage: Storage } }).window = {
      localStorage: mockLocalStorage(),
    };
  });

  it('provides default map view coordinates and live data source', () => {
    const view = defaultMapView();
    expect(view.lat).toBeCloseTo(52.373);
    expect(view.lng).toBeCloseTo(4.892);
    expect(view.zoom).toBe(11);
    expect(DATA_SOURCE_OPTIONS.length).toBeGreaterThan(0);
  });

  it('loads default base layer and layer settings when storage is empty', () => {
    expect(loadStoredBaseLayerId()).toBe('openfreemap-dark');
    expect(loadStoredLayerSettings()).toEqual(DEFAULT_LAYER_SETTINGS);
    expect(loadStoredLifecycleSettings()).toEqual({ iitcMovementDelay: false });
    expect(loadStoredCommTab()).toBe('all');
  });

  it('migrates CARTO preferences while retaining OSM and new OpenFreeMap choices', () => {
    for (const [saved, expected] of [
      ['cartodb-dark-matter', 'openfreemap-dark'],
      ['cartodb-positron', 'openfreemap-positron'],
      ['osm', 'osm'],
      ['openfreemap-positron', 'openfreemap-positron'],
      ['unknown', 'openfreemap-dark'],
    ]) {
      window.localStorage.setItem('iitc-iris:base-layer', saved);
      expect(loadStoredBaseLayerId()).toBe(expected);
    }
  });

  it('persists and loads layer settings correctly', () => {
    const customSettings = { ...DEFAULT_LAYER_SETTINGS, fields: false, links: false };
    storeLayerSettings(customSettings);
    expect(loadStoredLayerSettings()).toEqual(customSettings);
  });

  it('preserves separate drawing availability from older preferences', () => {
    window.localStorage.setItem('iitc-iris:disabled-drawing-tools', JSON.stringify(['drawMarkers']));
    window.localStorage.setItem('iitc-iris:layer-settings', JSON.stringify({drawnLinks: false, drawnMarkers: true}));
    const migrated = loadStoredLayerPreferences();
    expect(migrated).toMatchObject({layers: {drawnLinks: false, drawnMarkers: true},
      optionalTools: {drawLinks: true, drawMarkers: false}});
    storeLayerSettings(migrated.layers, {...migrated.optionalTools, drawMarkers: true});
    expect(window.localStorage.getItem('iitc-iris:disabled-drawing-tools')).toBeNull();
    expect(loadStoredLayerPreferences()).toMatchObject({layers: {drawnLinks: false, drawnMarkers: true},
      optionalTools: {drawLinks: true, drawMarkers: true}});
  });

  it('keeps prior drawing availability and enables new optional tools on upgrade', () => {
    window.localStorage.setItem('iitc-iris:layer-settings', JSON.stringify({
      drawnLinks: false, drawingTools: {drawLinks: true, drawMarkers: false},
    }));
    expect(loadStoredLayerPreferences()).toMatchObject({
      layers: {drawnLinks: false},
      optionalTools: {drawLinks: true, drawMarkers: false, portalCounts: true, portalsList: true, scoreboard: true},
    });
  });

  it('keeps existing overlay preferences and enables drawing tools by default on upgrade', () => {
    window.localStorage.setItem('iitc-iris:layer-settings', JSON.stringify({drawnLinks: false, drawnMarkers: true}));
    const migrated = loadStoredLayerPreferences();
    expect(migrated).toMatchObject({layers: {drawnLinks: false, drawnMarkers: true},
      optionalTools: {drawLinks: true, drawMarkers: true}});
    storeLayerSettings(migrated.layers, {...migrated.optionalTools, drawMarkers: false});
    expect(loadStoredLayerPreferences()).toMatchObject({layers: {drawnLinks: false, drawnMarkers: true},
      optionalTools: {drawLinks: true, drawMarkers: false}});
  });

  it('persists and loads active sheet and boolean flags', () => {
    storeActiveSheet('inventory');
    expect(loadStoredActiveSheet()).toBe('inventory');

    storeBoolean('test-key', true);
    expect(loadStoredBoolean('test-key', false)).toBe(true);
  });

  it('opens Details by default in older preferences and remembers a collapsed section', () => {
    window.localStorage.setItem(PORTAL_SECTION_STORAGE_KEY, JSON.stringify({mods: false}));
    const sections = loadStoredPortalSections();
    expect(sections).toEqual({mods: false, resonators: true, details: true, facts: false});
    storePortalSections({...sections, details: false});
    expect(loadStoredPortalSections().details).toBe(false);
  });

  it('uses live data for current and unknown source ids', () => {
    expect(createDataSourceSettings('live')).toEqual({mode: 'live'});
    expect(createDataSourceSettings('unknown')).toEqual({mode: 'live'});
  });

  it('recovers retired fixture selections to live data when loading and persisting', () => {
    expect(loadStoredDataSourceId()).toBe('live');
    for (const id of ['live', 'ams-z10', 'ams-z14', 'dam-iitc-z15', 'damrak-z15', 'unknown']) {
      window.localStorage.setItem(DATA_SOURCE_STORAGE_KEY, id);
      expect(loadStoredDataSourceId()).toBe('live');
      expect(createDataSourceSettings(id)).toEqual({mode: 'live'});
      storeDataSourceId(id);
      expect(window.localStorage.getItem(DATA_SOURCE_STORAGE_KEY)).toBe('live');
    }
  });

  it('migrates legacy highlighter settings from legacy layer settings', () => {
    window.localStorage.setItem('iitc-iris:layer-settings', JSON.stringify({ levelFill: true }));
    expect(loadStoredHighlighterSettings()).toEqual({ active: 'level-color' });
  });
});
