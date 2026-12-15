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
import type {DrawingToolAvailability, DrawingToolId} from '../../shell/menu-registry';

interface LayerSettingsWorkflow {
  baseLayerId: IitcIrisBaseLayerId;
  baseLayerNotice: string;
  dismissBaseLayerNotice: () => void;
  handleBaseLayerStatus: (message: IitcIrisMessage) => void;
  layerSettings: IitcIrisLayerSettings;
  drawingTools: DrawingToolAvailability;
  highlighterSettings: IitcIrisHighlighterSettings;
  setBaseLayerId: Dispatch<StateUpdater<IitcIrisBaseLayerId>>;
  toggleLayerSetting: (key: IitcIrisBooleanLayerSettingKey) => void;
  toggleDrawingTool: (tool: DrawingToolId) => void;
  restoreDrawingTools: (settings: Partial<DrawingToolAvailability>) => void;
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
      : 'OpenFreeMap could not load. Switched to OpenStreetMap.');
  }, []);
  const [{layers: layerSettings, drawingTools}, setLayerPreferences] = useState(loadStoredLayerPreferences);
  const [highlighterSettings, setHighlighterSettings] = useState(loadStoredHighlighterSettings);
  const layerSettingsIntentAtRef = useRef<number | undefined>(undefined);
  const highlighterSettingsIntentAtRef = useRef<number | undefined>(undefined);

  const toggleLayerSetting = (key: IitcIrisBooleanLayerSettingKey): void => {
    layerSettingsIntentAtRef.current = performance.now();
    setLayerPreferences(current => ({...current, layers: calculateToggledLayerSettings(current.layers, key)}));
  };

  const toggleDrawingTool = (tool: DrawingToolId): void => {
    layerSettingsIntentAtRef.current = performance.now();
    setLayerPreferences(current => ({...current, drawingTools: {...current.drawingTools, [tool]: !current.drawingTools[tool]}}));
  };

  const restoreDrawingTools = (settings: Partial<DrawingToolAvailability>): void => {
    layerSettingsIntentAtRef.current = performance.now();
    setLayerPreferences(current => ({...current, drawingTools: {...current.drawingTools, ...settings}}));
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

  const syncLayerSettings = useCallback(() => {
    storeLayerSettings(layerSettings, drawingTools);
    const sentAt = layerSettingsIntentAtRef.current ?? performance.now();
    layerSettingsIntentAtRef.current = undefined;
    postMessage(buildLayerSettingsMessage({...layerSettings,
      drawnLinks: layerSettings.drawnLinks && drawingTools.drawLinks,
      drawnMarkers: layerSettings.drawnMarkers && drawingTools.drawMarkers,
    }, baseLayerId, sentAt));
  }, [baseLayerId, drawingTools, layerSettings, postMessage]);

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
    drawingTools,
    highlighterSettings,
    setBaseLayerId,
    toggleLayerSetting,
    toggleDrawingTool,
    restoreDrawingTools,
    setPortalInsights,
    restoreLayerSettings,
    selectPortalHighlighter,
    syncLayerSettings,
    syncHighlighterSettings,
  };
}

// Keep synchronization at the app's existing position, after its message listener.
export function useLayerSettingsEffects({
  syncLayerSettings,
  syncHighlighterSettings,
}: Pick<ReturnType<typeof useLayerSettingsWorkflow>, 'syncLayerSettings' | 'syncHighlighterSettings'>): void {
  useEffect(syncLayerSettings, [syncLayerSettings]);
  useEffect(syncHighlighterSettings, [syncHighlighterSettings]);
}
