import {afterEach, describe, expect, it, vi} from 'vitest';
import {MENU_PREFERENCES_STORAGE_KEY, loadPinnedTools} from './menu-preferences';

const LEGACY_KEY = 'iitc-iris:hidden-panels';
const V1_KEY = 'iitc-iris:menu-preferences:v1';
const defaults = ['search', 'missions', 'scores', 'layers', 'locate', 'drawLinks', 'drawMarkers', 'view', 'selectedDetails', 'portalMissions',
  'agent', 'inventory', 'passcode', 'comm:all', 'comm:faction', 'comm:alerts', 'appearance', 'system', 'help', 'about'];

function mockStorage(entries: [string, string][] = []): Map<string, string> {
  const stored = new Map(entries);
  vi.stubGlobal('window', {localStorage: {getItem: (key: string) => stored.get(key) ?? null}});
  return stored;
}

afterEach(() => vi.unstubAllGlobals());

describe('menu preferences', () => {
  it('defaults to the tools previously reachable from the secondary row', () => {
    mockStorage();
    expect(loadPinnedTools()).toEqual(defaults);
  });

  it('deduplicates known tools in registry order and honors an explicit empty selection', () => {
    const stored = mockStorage([[MENU_PREFERENCES_STORAGE_KEY, '{"pinnedTools":["drawMarkers","missions","drawMarkers","comm:faction","panelSettings","other",false]}']]);
    expect(loadPinnedTools()).toEqual(['missions', 'drawMarkers', 'comm:faction']);
    stored.set(LEGACY_KEY, '[]');
    stored.set(MENU_PREFERENCES_STORAGE_KEY, '{"pinnedTools":[]}');
    expect(loadPinnedTools()).toEqual([]);
  });

  it('preserves v1 placement while keeping newly customizable shortcuts pinned', () => {
    const stored = mockStorage([[V1_KEY, '{"pinnedTools":["drawMarkers","scores","locate"]}']]);
    expect(loadPinnedTools()).toEqual(['search', 'scores', 'layers', 'locate', 'drawLinks', 'drawMarkers', 'view', 'selectedDetails', 'portalMissions',
      'agent', 'inventory', 'comm:all', 'comm:faction', 'comm:alerts', 'appearance', 'system', 'help', 'about']);
    stored.set(MENU_PREFERENCES_STORAGE_KEY, '{"pinnedTools":[]}');
    expect(loadPinnedTools()).toEqual([]);
  });

  it('uses legacy placement when new preferences are missing or malformed', () => {
    const hidden = '["drawMarkers","layers","missions","unknown"]';
    const stored = mockStorage([[LEGACY_KEY, hidden]]);
    const migrated = [...defaults.slice(0, 5), 'portalCounts', 'portalsList', 'scoreboard', ...defaults.slice(5)];
    expect(loadPinnedTools()).toEqual(migrated);
    for (const malformed of ['not-json', 'null', '[]', '{"pinnedTools":null}']) {
      stored.set(MENU_PREFERENCES_STORAGE_KEY, malformed);
      expect(loadPinnedTools()).toEqual(migrated);
      expect(stored.get(MENU_PREFERENCES_STORAGE_KEY)).toBe(malformed);
      expect(stored.get(LEGACY_KEY)).toBe(hidden);
    }
  });

  it('uses defaults when both preference stores are malformed or blocked', () => {
    mockStorage([[LEGACY_KEY, 'not-json'], [MENU_PREFERENCES_STORAGE_KEY, 'true']]);
    expect(loadPinnedTools()).toEqual(defaults);
    vi.stubGlobal('window', {get localStorage() {throw new Error('blocked');}});
    expect(loadPinnedTools()).toEqual(defaults);
  });
});
