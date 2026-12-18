import type {DrawToolsCommand} from '../../messages/draw-tools';
import type {
  IitcIrisDrawToolsItem,
  IitcIrisDrawToolsLatLng,
} from '../../messages';

export function buildAddPolylinePayload(
  drawToolsLinkStart: IitcIrisDrawToolsLatLng,
  latLng: IitcIrisDrawToolsLatLng,
  color: string
): DrawToolsCommand {
  return {
    drawToolsAction: 'addPolyline',
    drawToolsColor: color,
    drawToolsLatLngs: [{lat: drawToolsLinkStart.lat, lng: drawToolsLinkStart.lng}, {lat: latLng.lat, lng: latLng.lng}],
  };
}

export function buildDeleteAtPayload(
  latLng: IitcIrisDrawToolsLatLng,
  itemType?: 'polyline' | 'marker'
): DrawToolsCommand {
  return {
    drawToolsAction: 'deleteAt',
    drawToolsItemType: itemType,
    drawToolsLatLngs: [{lat: latLng.lat, lng: latLng.lng}],
  };
}

export function buildDeleteIndexPayload(
  item: IitcIrisDrawToolsItem
): {payload: DrawToolsCommand; statusText: string} {
  return {
    payload: {
      drawToolsAction: 'deleteIndex',
      drawToolsIndex: item.storageIndex,
      drawToolsExpectedItem: item,
    },
    statusText: `${item.type === 'polyline' ? 'draw link' : 'draw marker'} delete requested`,
  };
}

export function buildUndoPayload(
  itemType?: 'polyline' | 'marker'
): {payload: DrawToolsCommand; statusText: string} {
  return {
    payload: {
      drawToolsAction: 'undo',
      drawToolsItemType: itemType,
    },
    statusText:
      itemType === 'polyline'
        ? 'draw link undo requested'
        : itemType === 'marker'
          ? 'draw marker undo requested'
          : 'draw undo requested',
  };
}
