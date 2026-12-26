import {useCallback, useEffect, useRef, useState, type Dispatch, type StateUpdater} from 'preact/hooks';
import type {IitcIrisBaseLayerId, IitcIrisHighlighterSettings, IitcIrisLayerSettings,
  IitcIrisMessage, IitcIrisPortalHighlighterId, IitcIrisPortalInsights} from '../../messages';
import {
  loadStoredBaseLayerId,
  loadStoredHighlighterSettings,
  loadStoredLayerPreferences,
  storeHighlighterSettings,
  storeLayerSettings,
} from '../../shell/storage-settings';
import {
  buildHighlighterSettingsMessage,
  buildHighlighterSettingsValue,
  buildLayerSettingsMessage,
  calculateToggledLayerSettings,
} from './actions';
import type {IitcIrisBooleanLayerSettingKey} from './layer-registry';
import {IITC_IRIS_MESSAGES} from '../../messages';
import {isBaseLayerId} from './base-layer-settings';
import {isDrawingTool, isToolEnabled, type OptionalToolAvailability, type OptionalToolId} from '../../shell/menu-registry';
import {DRAWING_CONTROLS} from '../draw-tools/draw-tools-controls';

interface LayerSettingsWorkflow {
  baseLayerId: IitcIrisBaseLayerId;
  baseLayerNotice: string;
  dismissBaseLayerNotice: () => void;
  handleBaseLayerStatus: (message: IitcIrisMessage) => void;
  layerSettings: IitcIrisLayerSettings;
  optionalTools: OptionalToolAvailability;
  highlighterSettings: IitcIrisHighlighterSettings;
  setBaseLayerId: Dispatch<StateUpdater<IitcIrisBaseLayerId>>;
  toggleLayerSetting: (key: IitcIrisBooleanLayerSettingKey) => void;
  toggleOptionalTool: (tool: OptionalToolId) => void;
  restoreOptionalTools: (settings: Partial<OptionalToolAvailability>) => void;
  setPortalInsights: (settings: IitcIrisPortalInsights) => void;
  restoreLayerSettings: (settings: Partial<Pick<IitcIrisLayerSettings, IitcIrisBooleanLayerSettingKey>>) => void;
  selectPortalHighlighter: (active: IitcIrisPortalHighlighterId) => void;
  syncLayerSettings: () => void;
  syncHighlighterSettings: () => void;
}

export function useLayerSettingsWorkflow(postMessage: (message: IitcIrisMessage) => void): LayerSettingsWorkflow {
  const [baseLayerId, updateBaseLayerId] = useState(loadStoredBaseLayerId);
  const [baseLayerNotice, setBaseLayerNotice] = useState('');
  const requestedBaseLayerId = useRef(baseLayerId);
  const setBaseLayerId: Dispatch<StateUpdater<IitcIrisBaseLayerId>> = useCallback((action) => {
    const next = typeof action === 'function' ? action(requestedBaseLayerId.current) : action;
    requestedBaseLayerId.current = next;
    setBaseLayerNotice('');
    updateBaseLayerId(next);
  }, []);
  const handleBaseLayerStatus = useCallback((message: IitcIrisMessage): void => {
    if (message?.type !== IITC_IRIS_MESSAGES.baseLayerStatus || !isBaseLayerId(message.baseLayerId) ||
        message.baseLayerRequestedId !== requestedBaseLayerId.current) return;
    requestedBaseLayerId.current = message.baseLayerId;
    updateBaseLayerId(message.baseLayerId);
    if (message.baseLayerError) setBaseLayerNotice(message.baseLayerError === 'webgl'
      ? 'The map renderer could not recover. Switched to OpenStreetMap.'
      : `${message.baseLayerRequestedId === 'topo' ? 'Topo' : 'OpenFreeMap'} could not load. Switched to OpenStreetMap.`);
  }, []);
  const [{layers: layerSettings, optionalTools}, setLayerPreferences] = useState(loadStoredLayerPreferences);
  const [highlighterSettings, setHighlighterSettings] = useState(loadStoredHighlighterSettings);
  const layerSettingsIntentAtRef = useRef<number | undefined>(undefined);
  const highlighterSettingsIntentAtRef = useRef<number | undefined>(undefined);

  const toggleLayerSetting = (key: IitcIrisBooleanLayerSettingKey): void => {
    layerSettingsIntentAtRef.current = performance.now();
    setLayerPreferences(current => ({...current, layers: calculateToggledLayerSettings(current.layers, key)}));
  };

  const toggleOptionalTool = (tool: OptionalToolId): void => {
    if (isDrawingTool(tool)) layerSettingsIntentAtRef.current = performance.now();
    setLayerPreferences(current => ({...current, optionalTools: {...current.optionalTools, [tool]: !current.optionalTools[tool]}}));
  };

  const restoreOptionalTools = (settings: Partial<OptionalToolAvailability>): void => {
    setLayerPreferences(current => ({...current, optionalTools: {...current.optionalTools, ...settings}}));
  };

  const restoreLayerSettings = (settings: Partial<Pick<IitcIrisLayerSettings, IitcIrisBooleanLayerSettingKey>>): void => {
    layerSettingsIntentAtRef.current = performance.now();
    setLayerPreferences(current => ({...current, layers: {...current.layers, ...settings}}));
  };

  const setPortalInsights = (portalInsights: IitcIrisPortalInsights): void => {
    layerSettingsIntentAtRef.current = performance.now();
    setLayerPreferences(current => ({...current, layers: {...current.layers, portalInsights}}));
  };

  const selectPortalHighlighter = (active: IitcIrisPortalHighlighterId): void => {
    highlighterSettingsIntentAtRef.current = performance.now();
    setHighlighterSettings(buildHighlighterSettingsValue(active));
  };

  const {polyline: linkControl, marker: markerControl} = DRAWING_CONTROLS;
  const drawLinks = isToolEnabled(linkControl.tool, optionalTools);
  const drawMarkers = isToolEnabled(markerControl.tool, optionalTools);
  const syncLayerSettings = useCallback(() => {
    const sentAt = layerSettingsIntentAtRef.current ?? performance.now();
    layerSettingsIntentAtRef.current = undefined;
    postMessage(buildLayerSettingsMessage({...layerSettings,
      [linkControl.layer]: layerSettings[linkControl.layer] && drawLinks,
      [markerControl.layer]: layerSettings[markerControl.layer] && drawMarkers,
    }, baseLayerId, sentAt));
  }, [baseLayerId, drawLinks, drawMarkers, layerSettings, linkControl, markerControl, postMessage]);

  const syncHighlighterSettings = useCallback(() => {
    storeHighlighterSettings(highlighterSettings);
    const sentAt = highlighterSettingsIntentAtRef.current ?? performance.now();
    highlighterSettingsIntentAtRef.current = undefined;
    postMessage(buildHighlighterSettingsMessage(highlighterSettings, sentAt));
  }, [highlighterSettings, postMessage]);

  return {
    baseLayerId,
    baseLayerNotice,
    dismissBaseLayerNotice: () => setBaseLayerNotice(''),
    handleBaseLayerStatus,
    layerSettings,
    optionalTools,
    highlighterSettings,
    setBaseLayerId,
    toggleLayerSetting,
    toggleOptionalTool,
    restoreOptionalTools,
    setPortalInsights,
    restoreLayerSettings,
    selectPortalHighlighter,
    syncLayerSettings,
    syncHighlighterSettings,
  };
}

// Keep synchronization at the app's existing position, after its message listener.
export function useLayerSettingsEffects({
  layerSettings, optionalTools, syncLayerSettings, syncHighlighterSettings,
}: Pick<ReturnType<typeof useLayerSettingsWorkflow>, 'layerSettings' | 'optionalTools' | 'syncLayerSettings' | 'syncHighlighterSettings'>): void {
  useEffect(() => storeLayerSettings(layerSettings, optionalTools), [layerSettings, optionalTools]);
  useEffect(syncLayerSettings, [syncLayerSettings]);
  useEffect(syncHighlighterSettings, [syncHighlighterSettings]);
}
