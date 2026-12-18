export interface IitcIrisDrawToolsLatLng {
  lat: number;
  lng: number;
}

export interface IitcIrisDrawToolsPolyline {
  type: 'polyline';
  latLngs: IitcIrisDrawToolsLatLng[];
  color?: string;
  storageIndex: number;
}

export interface IitcIrisDrawToolsMarker {
  type: 'marker';
  latLng: IitcIrisDrawToolsLatLng;
  color?: string;
  label?: string;
  storageIndex: number;
}

export type IitcIrisDrawToolsItem = IitcIrisDrawToolsPolyline | IitcIrisDrawToolsMarker;

interface ItemFilter {drawToolsItemType?: IitcIrisDrawToolsItem['type']}
interface IndexedEdit {drawToolsIndex: number; drawToolsExpectedItem?: IitcIrisDrawToolsItem}

export type DrawToolsCommand =
  | {drawToolsAction: 'addMarker'; drawToolsLatLngs: [IitcIrisDrawToolsLatLng, ...IitcIrisDrawToolsLatLng[]];
    drawToolsColor?: string; drawToolsLabel?: string}
  | {drawToolsAction: 'addPolyline'; drawToolsLatLngs: [IitcIrisDrawToolsLatLng, IitcIrisDrawToolsLatLng, ...IitcIrisDrawToolsLatLng[]];
    drawToolsColor?: string}
  | ({drawToolsAction: 'deleteAt'; drawToolsLatLngs: [IitcIrisDrawToolsLatLng, ...IitcIrisDrawToolsLatLng[]]} & ItemFilter)
  | ({drawToolsAction: 'deleteIndex'} & IndexedEdit)
  | ({drawToolsAction: 'rename'; drawToolsLabel: string} & IndexedEdit)
  | ({drawToolsAction: 'recolorLink'; drawToolsColor: string} & IndexedEdit)
  | ({drawToolsAction: 'clear' | 'undo'} & ItemFilter)
  | ({drawToolsAction: 'import'; drawToolsJson: string; drawToolsMerge?: boolean} & ItemFilter)
  | {drawToolsAction: 'highlightIndex'; drawToolsIndex?: number}
  | {drawToolsAction: 'previewIndex'; drawToolsIndex: number}
  | {drawToolsAction: 'snapToPortals' | 'requestStatus' | 'clearPreview'};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isIndex(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function isPoint(value: unknown): value is IitcIrisDrawToolsLatLng {
  return isRecord(value) && Number.isFinite(value.lat) && Number.isFinite(value.lng);
}

function hasPoints(value: unknown, minimum: number): boolean {
  return Array.isArray(value) && value.length >= minimum && Array.from(value).every(isPoint);
}

function isOptionalString(value: unknown): boolean {
  return value === undefined || typeof value === 'string';
}

function isExpectedItem(value: unknown): boolean {
  if (value === undefined) return true;
  if (!isRecord(value) || !isIndex(value.storageIndex) || !isOptionalString(value.color)) return false;
  if (value.type === 'polyline') return hasPoints(value.latLngs, 2);
  return value.type === 'marker' && isPoint(value.latLng) && isOptionalString(value.label);
}

/** Validate bridge fields before dispatch; the drawing runtime owns edit and import semantics. */
export function isDrawToolsCommand(value: unknown): value is DrawToolsCommand {
  if (!isRecord(value)) return false;
  const {drawToolsAction, drawToolsIndex, drawToolsItemType, drawToolsLatLngs, drawToolsColor, drawToolsLabel} = value;
  const validFilter = drawToolsItemType === undefined || drawToolsItemType === 'marker' || drawToolsItemType === 'polyline';
  const validEdit = (): boolean => isIndex(drawToolsIndex) && isExpectedItem(value.drawToolsExpectedItem);
  switch (drawToolsAction) {
    case 'addMarker': return hasPoints(drawToolsLatLngs, 1) && isOptionalString(drawToolsColor) && isOptionalString(drawToolsLabel);
    case 'addPolyline': return hasPoints(drawToolsLatLngs, 2) && isOptionalString(drawToolsColor);
    case 'deleteAt': return validFilter && hasPoints(drawToolsLatLngs, 1);
    case 'deleteIndex': return validEdit();
    case 'rename': return typeof drawToolsLabel === 'string' && validEdit();
    case 'recolorLink': return typeof drawToolsColor === 'string' && validEdit();
    case 'clear':
    case 'undo': return validFilter;
    case 'import': return validFilter && typeof value.drawToolsJson === 'string' &&
      (value.drawToolsMerge === undefined || typeof value.drawToolsMerge === 'boolean');
    case 'highlightIndex': return drawToolsIndex === undefined || isIndex(drawToolsIndex);
    case 'previewIndex': return isIndex(drawToolsIndex);
    case 'snapToPortals':
    case 'requestStatus':
    case 'clearPreview': return true;
    default: return false;
  }
}
