import {DRAWING_CONTROLS} from '../draw-tools/draw-tools-controls';
import type {IitcIrisLayerSettings} from '../../messages';

const ENTITY_RENDER_LAYER_SETTING_KEYS = new Set<keyof IitcIrisLayerSettings>([
  'fields',
  'links',
  'portals',
  'unclaimedPortals',
  'level1Portals',
  'level2Portals',
  'level3Portals',
  'level4Portals',
  'level5Portals',
  'level6Portals',
  'level7Portals',
  'level8Portals',
  'resistance',
  'enlightened',
  'machina',
  'ornaments',
  'artifacts',
  'labels',
  'keyCount',
  'portalInsights',
]);
const DRAW_TOOLS_LAYER_SETTING_KEYS = new Set<keyof IitcIrisLayerSettings>(Object.values(DRAWING_CONTROLS).map(({layer}) => layer));
const PLAYER_TRACKER_LAYER_SETTING_KEYS = new Set<keyof IitcIrisLayerSettings>([
  'playerTracker',
  'playerTrackerActive',
  'playerTrackerResistance',
  'playerTrackerEnlightened',
  'playerTrackerMachina',
]);

export interface IitcIrisLayerUpdatePlan {
  changedKeys: (keyof IitcIrisLayerSettings)[];
  renderEntities: boolean;
  renderTileDebug: boolean;
  renderDrawTools: boolean;
  renderPlayerTracker: boolean;
}

export function getChangedLayerSettingKeys(previous: IitcIrisLayerSettings, next: IitcIrisLayerSettings): (keyof IitcIrisLayerSettings)[] {
  const keys = Object.keys(next) as (keyof IitcIrisLayerSettings)[];
  const changed = keys.filter(key => key !== 'portalInsights' && previous[key] !== next[key]);
  if (JSON.stringify(previous.portalInsights) !== JSON.stringify(next.portalInsights)) changed.push('portalInsights');
  return changed;
}

export function getLayerUpdatePlan(previous: IitcIrisLayerSettings, next: IitcIrisLayerSettings): IitcIrisLayerUpdatePlan {
  const changedKeys = getChangedLayerSettingKeys(previous, next);
  return {
    changedKeys,
    renderEntities: changedKeys.some((key) => ENTITY_RENDER_LAYER_SETTING_KEYS.has(key)),
    renderTileDebug: changedKeys.includes('tiles'),
    renderDrawTools: changedKeys.some((key) => DRAW_TOOLS_LAYER_SETTING_KEYS.has(key)),
    renderPlayerTracker: changedKeys.some((key) => PLAYER_TRACKER_LAYER_SETTING_KEYS.has(key)),
  };
}
