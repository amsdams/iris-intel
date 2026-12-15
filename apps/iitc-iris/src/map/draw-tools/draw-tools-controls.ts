import type {IitcIrisDrawToolsItem} from '../../messages';
import type {DrawingToolId} from '../../shell/menu-registry';

export const DRAWING_CONTROLS = {
  polyline: {tool: 'drawLinks', layer: 'drawnLinks'},
  marker: {tool: 'drawMarkers', layer: 'drawnMarkers'},
} as const satisfies Record<IitcIrisDrawToolsItem['type'], {
  tool: DrawingToolId;
  layer: 'drawnLinks' | 'drawnMarkers';
}>;
