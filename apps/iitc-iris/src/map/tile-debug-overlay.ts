import type {IitcGetEntitiesResponse, IitcMapDataPlan} from '@iris/iitc-core';
import L, {type Layer as LeafletLayer} from 'leaflet';
import {getLayerPane} from './leaflet/map-layers';
import {getTileDebugSpecs} from './tile-debug-style';

export function createTileDebugOverlay(
  hasMap: () => boolean,
  isVisible: () => boolean,
  clearLayers: () => void,
  addLayer: (layer: LeafletLayer) => void,
): (plan: IitcMapDataPlan, response: IitcGetEntitiesResponse) => void {
  function renderTileDebug(plan: IitcMapDataPlan, response: IitcGetEntitiesResponse): void {
    if (!hasMap()) return;
    clearLayers();
    if (!isVisible()) return;

    for (const {bounds, color, fillOpacity} of getTileDebugSpecs(plan, response)) {
      addLayer(L.rectangle([
        [bounds.south, bounds.west],
        [bounds.north, bounds.east],
      ], {
        color,
        fillColor: color,
        fillOpacity,
        opacity: 0.75,
        pane: getLayerPane('tiles'),
        weight: 1,
        interactive: false,
      }));
    }
  }
  return renderTileDebug;
}
