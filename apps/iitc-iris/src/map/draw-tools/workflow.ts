import {useCallback, useEffect, useState} from 'preact/hooks';
import {copyIitcIrisText} from '../../shell/feedback';
import {useCopyFeedbackStatus} from '../../shell/use-copy-feedback';
import {getDrawToolsTargetFromContext} from '../map-context';
import {
  filterAndSerializeDrawToolsItems,
  getDrawToolsLinkEndpointLabelsByStorageIndex,
  getDrawToolsMarkerPortalInfoByStorageIndex,
  mergeDrawToolsMarkerPortalInfoCache,
  sortDrawToolsItemsByDistance,
  type DrawToolsLinkEndpointLabels,
  type DrawToolsMarkerPortalInfoCache,
  type DrawToolsMarkerPortalInfo,
  type DrawToolsTarget,
  type DrawToolsLinkStart,
} from './draw-tools';
import {
  addDrawToolsLinkPointAction,
  addDrawToolsMarkerAction,
  centerDrawToolsItemAction,
  clearDrawToolsItemsAction,
  deleteDrawToolsAtContextAction,
  deleteDrawToolsItemAction,
  importDrawToolsItemsAction,
  renameDrawToolsMarkerAction,
  undoDrawToolsItemAction,
} from './panel-actions';
import {IITC_IRIS_MESSAGES, type IitcIrisDrawToolsItem, type IitcIrisDrawToolsLatLng, type IitcIrisMessage} from '../../messages';
import type {IitcIrisPortalAnalysis} from '../../messages';

type StateSetter<T> = (value: T | ((current: T) => T)) => void;

export interface UseDrawToolsWorkflowParams {
  drawToolsItems: IitcIrisDrawToolsItem[];
  importItemType?: IitcIrisDrawToolsItem['type'];
  selectedPortal: {latE6: number; lngE6: number; title?: string; guid: string} | null;
  mapContext: {lat: number; lng: number} | null;
  cameraCenter: IitcIrisDrawToolsLatLng;
  cameraZoom: number;
  portalAnalysis: IitcIrisPortalAnalysis | null;
  setMapView: (lat: number, lng: number, zoom?: number) => void;
  setStatus: (status: string) => void;
}

export interface DrawToolsWorkflowDerivedState {
  drawToolsTarget: DrawToolsTarget | null;
  drawToolsTargetDefaultLabel: string;
  drawToolsLinkItems: Extract<IitcIrisDrawToolsItem, {type: 'polyline'}>[];
  drawToolsLinkEndpointLabelsByStorageIndex: Record<number, DrawToolsLinkEndpointLabels>;
  drawToolsMarkerItems: Extract<IitcIrisDrawToolsItem, {type: 'marker'}>[];
  drawToolsMarkerPortalInfoByStorageIndex: Record<number, DrawToolsMarkerPortalInfo>;
}

export interface UseDrawToolsWorkflowResult {
  drawToolsLinkStart: DrawToolsLinkStart | null;
  drawToolsImportText: string;
  drawToolsImportMerge: boolean;
  drawToolsImportStatus: string;
  drawToolsClearConfirm: 'polyline' | 'marker' | null;
  drawToolsMarkerLabel: string;
  editingDrawToolsMarkerIndex: number | null;
  drawToolsTarget: DrawToolsTarget | null;
  drawToolsLinkItems: Extract<IitcIrisDrawToolsItem, {type: 'polyline'}>[];
  drawToolsLinkEndpointLabelsByStorageIndex: Record<number, DrawToolsLinkEndpointLabels>;
  drawToolsMarkerItems: Extract<IitcIrisDrawToolsItem, {type: 'marker'}>[];
  drawToolsMarkerPortalInfoByStorageIndex: Record<number, DrawToolsMarkerPortalInfo>;
  setDrawToolsLinkStart: StateSetter<DrawToolsLinkStart | null>;
  setDrawToolsImportText: StateSetter<string>;
  setDrawToolsImportMerge: StateSetter<boolean>;
  setDrawToolsImportStatus: StateSetter<string>;
  setDrawToolsMarkerLabel: StateSetter<string>;
  setEditingDrawToolsMarkerIndex: StateSetter<number | null>;
  addDrawToolsMarker: (color: string) => void;
  saveDrawToolsMarkerLabel: (item: Extract<IitcIrisDrawToolsItem, {type: 'marker'}>, label: string) => void;
  saveDrawToolsLinkColor: (item: Extract<IitcIrisDrawToolsItem, {type: 'polyline'}>, color: string) => void;
  addDrawToolsLinkPoint: () => void;
  deleteDrawToolsAtContext: (itemType?: 'polyline' | 'marker') => void;
  deleteDrawToolsItem: (item: IitcIrisDrawToolsItem) => void;
  undoDrawToolsItem: (itemType?: 'polyline' | 'marker') => void;
  clearDrawToolsItems: (itemType?: 'polyline' | 'marker') => void;
  centerDrawToolsItem: (item: IitcIrisDrawToolsItem, preview?: boolean) => void;
  copyDrawToolsItems: (itemType?: 'polyline' | 'marker') => void;
  importDrawToolsItems: () => void;
}

function postDrawToolsAction(message: Omit<IitcIrisMessage, 'type'>): void {
  window.postMessage({
    type: IITC_IRIS_MESSAGES.drawTools,
    ...message,
  } satisfies IitcIrisMessage, '*');
}

export function getDrawToolsWorkflowDerivedState(
  drawToolsItems: IitcIrisDrawToolsItem[],
  selectedPortal: UseDrawToolsWorkflowParams['selectedPortal'],
  mapContext: UseDrawToolsWorkflowParams['mapContext'],
  cameraCenter: UseDrawToolsWorkflowParams['cameraCenter'],
  portalAnalysis: UseDrawToolsWorkflowParams['portalAnalysis'],
  portalInfoCache: DrawToolsMarkerPortalInfoCache = {},
): DrawToolsWorkflowDerivedState {
  const drawToolsTarget = getDrawToolsTargetFromContext(selectedPortal, mapContext);
  const linkItems = drawToolsItems.filter((item): item is Extract<IitcIrisDrawToolsItem, {type: 'polyline'}> => item.type === 'polyline');
  const markerItems = drawToolsItems.filter((item): item is Extract<IitcIrisDrawToolsItem, {type: 'marker'}> => item.type === 'marker');
  const sortedLinkItems = sortDrawToolsItemsByDistance(linkItems, cameraCenter);
  const sortedMarkerItems = sortDrawToolsItemsByDistance(markerItems, cameraCenter);
  return {
    drawToolsTarget,
    drawToolsTargetDefaultLabel: drawToolsTarget?.label ?? '',
    drawToolsLinkItems: sortedLinkItems,
    drawToolsLinkEndpointLabelsByStorageIndex: getDrawToolsLinkEndpointLabelsByStorageIndex(
      sortedLinkItems,
      portalAnalysis?.portalslist ?? [],
      portalInfoCache
    ),
    drawToolsMarkerItems: sortedMarkerItems,
    drawToolsMarkerPortalInfoByStorageIndex: getDrawToolsMarkerPortalInfoByStorageIndex(
      sortedMarkerItems,
      portalAnalysis?.portalslist ?? [],
      portalInfoCache
    ),
  };
}

export function useDrawToolsWorkflow(params: UseDrawToolsWorkflowParams): UseDrawToolsWorkflowResult {
  const {drawToolsItems, importItemType, selectedPortal, mapContext, cameraCenter, cameraZoom, portalAnalysis, setMapView, setStatus} = params;

  const [drawToolsLinkStart, setDrawToolsLinkStart] = useState<DrawToolsLinkStart | null>(null);
  const [drawToolsImportText, setDrawToolsImportText] = useState('');
  const [drawToolsImportMerge, setDrawToolsImportMerge] = useState(true);
  const [drawToolsImportStatus, setDrawToolsImportStatus] = useCopyFeedbackStatus();
  const [drawToolsClearConfirm, setDrawToolsClearConfirm] = useState<'polyline' | 'marker' | null>(null);
  const [drawToolsMarkerLabel, setDrawToolsMarkerLabel] = useState('');
  const [editingDrawToolsMarkerIndex, setEditingDrawToolsMarkerIndex] = useState<number | null>(null);
  const [drawToolsMarkerPortalInfoCache, setDrawToolsMarkerPortalInfoCache] = useState<DrawToolsMarkerPortalInfoCache>({});

  const {
    drawToolsTarget,
    drawToolsTargetDefaultLabel,
    drawToolsLinkItems,
    drawToolsLinkEndpointLabelsByStorageIndex,
    drawToolsMarkerItems,
    drawToolsMarkerPortalInfoByStorageIndex,
  } = getDrawToolsWorkflowDerivedState(
    drawToolsItems,
    selectedPortal,
    mapContext,
    cameraCenter,
    portalAnalysis,
    drawToolsMarkerPortalInfoCache
  );

  useEffect(() => {
    setDrawToolsMarkerLabel(drawToolsTargetDefaultLabel);
  }, [drawToolsTargetDefaultLabel]);

  useEffect(() => {
    if (!portalAnalysis?.portalslist.length) return;
    setDrawToolsMarkerPortalInfoCache((current) => mergeDrawToolsMarkerPortalInfoCache(current, portalAnalysis.portalslist));
  }, [portalAnalysis]);

  const addDrawToolsMarker = useCallback((color: string): void => {
    addDrawToolsMarkerAction(drawToolsTarget, drawToolsMarkerLabel, color, setDrawToolsClearConfirm, postDrawToolsAction, setStatus);
  }, [drawToolsMarkerLabel, drawToolsTarget, setStatus]);

  const renameDrawToolsMarker = useCallback((item: Extract<IitcIrisDrawToolsItem, {type: 'marker'}>, label: string): void => {
    renameDrawToolsMarkerAction(item, label, postDrawToolsAction, setStatus);
  }, [setStatus]);

  const saveDrawToolsMarkerLabel = useCallback((item: Extract<IitcIrisDrawToolsItem, {type: 'marker'}>, label: string): void => {
    renameDrawToolsMarker(item, label);
    setEditingDrawToolsMarkerIndex(null);
  }, [renameDrawToolsMarker]);

  function saveDrawToolsLinkColor(item: Extract<IitcIrisDrawToolsItem, {type: 'polyline'}>, color: string): void {
    postDrawToolsAction({
      drawToolsAction: 'recolorLink',
      drawToolsIndex: item.storageIndex,
      drawToolsExpectedItem: item,
      drawToolsColor: color,
    });
  }

  const addDrawToolsLinkPoint = useCallback((): void => {
    addDrawToolsLinkPointAction(drawToolsTarget, drawToolsLinkStart, setDrawToolsLinkStart, setDrawToolsClearConfirm, postDrawToolsAction, setStatus);
  }, [drawToolsLinkStart, drawToolsTarget, setStatus]);

  const deleteDrawToolsAtContext = useCallback((itemType?: 'polyline' | 'marker'): void => {
    deleteDrawToolsAtContextAction(drawToolsTarget, itemType, setDrawToolsClearConfirm, postDrawToolsAction, setStatus);
  }, [drawToolsTarget, setStatus]);

  const deleteDrawToolsItem = useCallback((item: IitcIrisDrawToolsItem): void => {
    deleteDrawToolsItemAction(item, setDrawToolsClearConfirm, postDrawToolsAction, setStatus);
  }, [setStatus]);

  const undoDrawToolsItem = useCallback((itemType?: 'polyline' | 'marker'): void => {
    undoDrawToolsItemAction(itemType, setDrawToolsClearConfirm, postDrawToolsAction, setStatus);
  }, [setStatus]);

  const clearDrawToolsItems = useCallback((itemType?: 'polyline' | 'marker'): void => {
    clearDrawToolsItemsAction(itemType, drawToolsClearConfirm, setDrawToolsClearConfirm, setDrawToolsLinkStart, postDrawToolsAction, setStatus);
  }, [drawToolsClearConfirm, setStatus]);

  const centerDrawToolsItem = useCallback((item: IitcIrisDrawToolsItem, preview = false): void => {
    centerDrawToolsItemAction(item, cameraZoom, setMapView, postDrawToolsAction, preview);
  }, [cameraZoom, setMapView]);

  const copyDrawToolsItems = useCallback((itemType?: 'polyline' | 'marker'): void => {
    copyIitcIrisText(filterAndSerializeDrawToolsItems(drawToolsItems, itemType), {
      setStatus: setDrawToolsImportStatus,
      successStatus: itemType === 'polyline' ? 'links copied' : itemType === 'marker' ? 'markers copied' : 'draw tools JSON copied',
      successTimeoutMs: 1400,
      failureTimeoutMs: 1800,
    });
  }, [drawToolsItems, setDrawToolsImportStatus]);

  const importDrawToolsItems = useCallback((): void => {
    importDrawToolsItemsAction(drawToolsImportText, drawToolsImportMerge, setDrawToolsClearConfirm,
      postDrawToolsAction, setDrawToolsImportStatus, importItemType);
  }, [drawToolsImportMerge, drawToolsImportText, importItemType, setDrawToolsImportStatus]);

  return {
    drawToolsLinkStart,
    drawToolsImportText,
    drawToolsImportMerge,
    drawToolsImportStatus,
    drawToolsClearConfirm,
    drawToolsMarkerLabel,
    editingDrawToolsMarkerIndex,
    drawToolsTarget,
    drawToolsLinkItems,
    drawToolsLinkEndpointLabelsByStorageIndex,
    drawToolsMarkerItems,
    drawToolsMarkerPortalInfoByStorageIndex,
    setDrawToolsLinkStart,
    setDrawToolsImportText,
    setDrawToolsImportMerge,
    setDrawToolsImportStatus,
    setDrawToolsMarkerLabel,
    setEditingDrawToolsMarkerIndex,
    addDrawToolsMarker,
    saveDrawToolsMarkerLabel,
    saveDrawToolsLinkColor,
    addDrawToolsLinkPoint,
    deleteDrawToolsAtContext,
    deleteDrawToolsItem,
    undoDrawToolsItem,
    clearDrawToolsItems,
    centerDrawToolsItem,
    copyDrawToolsItems,
    importDrawToolsItems,
  };
}
