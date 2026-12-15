import {isBaseLayerId} from '../../map/layers/base-layer-settings';
import {isPortalHighlighterId} from '../../map/layers/highlighter-registry';
import {BOOLEAN_LAYER_REGISTRY, type IitcIrisBooleanLayerSettingKey} from '../../map/layers/layer-registry';
import type {IitcIrisBaseLayerId, IitcIrisPortalHighlighterId} from '../../messages';
import {normalizePinnedTools} from '../../shell/menu-preferences';
import {DRAWING_TOOL_IDS, OPTIONAL_TOOL_IDS, type OptionalToolAvailability, type IitcIrisToolId} from '../../shell/menu-registry';
import type {UiTextSize} from '../../shell/ui-text-size';
import type {UiThemePreference} from '../../shell/ui-theme';

type LayerSettings = Partial<Record<IitcIrisBooleanLayerSettingKey, boolean>>;
interface AppearanceSettings {
  theme: UiThemePreference;
  textSize: UiTextSize;
  baseLayer: IitcIrisBaseLayerId;
}
export interface SettingsBackup {
  pinnedTools?: readonly IitcIrisToolId[];
  layers?: LayerSettings;
  optionalTools?: Partial<OptionalToolAvailability>;
  highlighter?: IitcIrisPortalHighlighterId;
  appearance?: Partial<AppearanceSettings>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function serializeSettingsBackup(settings: SettingsBackup): string {
  const layers: LayerSettings = {};
  for (const {id} of BOOLEAN_LAYER_REGISTRY) layers[id] = settings.layers?.[id];
  return JSON.stringify({format: 'iris-settings', version: 1, ...settings, layers}, null, 2);
}

export function parseSettingsBackup(text: string): {settings: SettingsBackup; applied: string[]; skipped: number} | undefined {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (!isRecord(value) || value.format !== 'iris-settings' || value.version !== 1) return undefined;

  const settings: SettingsBackup = {};
  const applied: string[] = [];
  let legacyDrawingTools: Partial<OptionalToolAvailability> | undefined;
  const markToolsApplied = (): void => {
    if (!applied.includes('optional tools')) applied.push('optional tools');
  };
  let skipped = 0;
  for (const [key, entry] of Object.entries(value)) {
    switch (key) {
      case 'format':
      case 'version':
        break;
      case 'pinnedTools': {
        if (!Array.isArray(entry)) {skipped += 1; break;}
        const pins = normalizePinnedTools(entry);
        const supplied = new Set<unknown>(entry);
        skipped += supplied.size - pins.length;
        if (pins.length || !supplied.size) {
          settings.pinnedTools = pins;
          applied.push('menu pins');
        }
        break;
      }
      case 'disabledDrawingTools': {
        if (!Array.isArray(entry)) {skipped += 1; break;}
        const disabled = DRAWING_TOOL_IDS.filter(id => entry.includes(id));
        const supplied = new Set<unknown>(entry);
        skipped += supplied.size - disabled.length;
        if (disabled.length || !supplied.size) {
          legacyDrawingTools ??= {drawLinks: !disabled.includes('drawLinks'), drawMarkers: !disabled.includes('drawMarkers')};
          markToolsApplied();
        }
        break;
      }
      case 'drawingTools':
      case 'optionalTools': {
        if (!isRecord(entry)) {skipped += 1; break;}
        const tools: Partial<OptionalToolAvailability> = {};
        for (const id of key === 'drawingTools' ? DRAWING_TOOL_IDS : OPTIONAL_TOOL_IDS) if (typeof entry[id] === 'boolean') tools[id] = entry[id];
        const count = Object.keys(tools).length;
        skipped += Object.keys(entry).length - count;
        if (count) {
          if (key === 'drawingTools') legacyDrawingTools = tools;
          else settings.optionalTools = tools;
          markToolsApplied();
        }
        break;
      }
      case 'layers': {
        if (!isRecord(entry)) {skipped += 1; break;}
        const layers: LayerSettings = {};
        for (const {id} of BOOLEAN_LAYER_REGISTRY) if (typeof entry[id] === 'boolean') layers[id] = entry[id];
        const count = Object.keys(layers).length;
        skipped += Object.keys(entry).length - count;
        if (count) {settings.layers = layers; applied.push('layers');}
        break;
      }
      case 'highlighter':
        if (isPortalHighlighterId(entry)) {settings.highlighter = entry; applied.push('portal highlighter');}
        else skipped += 1;
        break;
      case 'appearance': {
        if (!isRecord(entry)) {skipped += 1; break;}
        const appearance: Partial<AppearanceSettings> = {};
        if (entry.theme === 'system' || entry.theme === 'dark' || entry.theme === 'light') appearance.theme = entry.theme;
        if (entry.textSize === 'normal' || entry.textSize === 'larger') appearance.textSize = entry.textSize;
        if (isBaseLayerId(entry.baseLayer)) appearance.baseLayer = entry.baseLayer;
        const count = Object.keys(appearance).length;
        skipped += Object.keys(entry).length - count;
        if (count) {settings.appearance = appearance; applied.push('appearance');}
        break;
      }
      default:
        skipped += 1;
    }
  }
  if (legacyDrawingTools) settings.optionalTools = {...legacyDrawingTools, ...settings.optionalTools};
  return {settings, applied, skipped};
}
