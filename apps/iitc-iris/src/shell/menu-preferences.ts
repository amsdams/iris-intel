import {useCallback, useState} from 'preact/hooks';
import {readLocalStorage, writeLocalStorage} from '../platform/storage';
import {PINNABLE_TOOL_REGISTRY, type IitcIrisToolId} from './menu-registry';

export const MENU_PREFERENCES_STORAGE_KEY = 'iitc-iris:menu-preferences:v2';
const V1_MENU_PREFERENCES_STORAGE_KEY = 'iitc-iris:menu-preferences:v1';
const LEGACY_HIDDEN_PANELS_STORAGE_KEY = 'iitc-iris:hidden-panels';
const V1_DEFAULT_PINS = new Set<IitcIrisToolId>(['missions', 'scores', 'passcode']);
const DEFAULT_PINS = PINNABLE_TOOL_REGISTRY.filter(entry => entry.defaultPinned).map(entry => entry.id);
const ALL_PINS = PINNABLE_TOOL_REGISTRY.map(entry => entry.id);

export function normalizePinnedTools(tools: readonly unknown[]): IitcIrisToolId[] {
  const selected = new Set(tools);
  return ALL_PINS.filter(id => selected.has(id));
}

function readSavedPins(key: string): Set<unknown> | null {
  return readLocalStorage(storage => {
    const value: unknown = JSON.parse(storage?.getItem(key) ?? 'null');
    if (!value || typeof value !== 'object' || !('pinnedTools' in value) || !Array.isArray(value.pinnedTools)) return null;
    return new Set<unknown>(value.pinnedTools);
  }, () => null);
}

export function loadPinnedTools(): IitcIrisToolId[] {
  const pins = readSavedPins(MENU_PREFERENCES_STORAGE_KEY);
  if (pins) return PINNABLE_TOOL_REGISTRY.filter(entry => pins.has(entry.id)).map(entry => entry.id);

  const v1Pins = readSavedPins(V1_MENU_PREFERENCES_STORAGE_KEY);
  if (v1Pins) {
    return PINNABLE_TOOL_REGISTRY.filter(entry => entry.legacyOptional || V1_DEFAULT_PINS.has(entry.id)
      ? v1Pins.has(entry.id)
      : entry.defaultPinned).map(entry => entry.id);
  }

  return readLocalStorage(storage => {
    const value: unknown = JSON.parse(storage?.getItem(LEGACY_HIDDEN_PANELS_STORAGE_KEY) ?? 'null');
    if (!Array.isArray(value)) return DEFAULT_PINS;
    const hidden = new Set<unknown>(value);
    return PINNABLE_TOOL_REGISTRY.filter(entry => entry.defaultPinned || (entry.legacyOptional && !hidden.has(entry.id)))
      .map(entry => entry.id);
  }, () => DEFAULT_PINS);
}

function storePinnedTools(pinnedTools: IitcIrisToolId[]): void {
  writeLocalStorage(storage => storage?.setItem(MENU_PREFERENCES_STORAGE_KEY, JSON.stringify({pinnedTools})));
}

export function useMenuPreferences(): {
  pinnedTools: readonly IitcIrisToolId[];
  setPinnedTools: (tools: readonly IitcIrisToolId[]) => void;
  applyPinPreset: (preset: 'compact' | 'planning') => void;
  togglePin: (tool: IitcIrisToolId) => void;
  restoreDefaults: () => void;
  hasDefaultPins: boolean;
} {
  const [pinnedTools, updatePinnedTools] = useState(loadPinnedTools);
  const setPinnedTools = useCallback((tools: readonly IitcIrisToolId[]): void => {
    const next = normalizePinnedTools(tools);
    storePinnedTools(next);
    updatePinnedTools(next);
  }, []);
  const togglePin = useCallback((tool: IitcIrisToolId): void => {
    updatePinnedTools(current => {
      const next = PINNABLE_TOOL_REGISTRY.filter(({id}) => current.includes(id) !== (id === tool)).map(({id}) => id);
      storePinnedTools(next);
      return next;
    });
  }, []);
  const restoreDefaults = useCallback((): void => setPinnedTools(DEFAULT_PINS), [setPinnedTools]);
  const applyPinPreset = useCallback((preset: 'compact' | 'planning'): void => {
    setPinnedTools(preset === 'compact' ? [] : ALL_PINS);
  }, [setPinnedTools]);
  const hasDefaultPins = pinnedTools.length === DEFAULT_PINS.length && pinnedTools.every((id, index) => id === DEFAULT_PINS[index]);
  return {pinnedTools, setPinnedTools, togglePin, applyPinPreset, restoreDefaults, hasDefaultPins};
}
