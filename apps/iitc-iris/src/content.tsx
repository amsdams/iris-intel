import {getPortalDrawToolsItems} from './map/draw-tools/draw-tools';
import {useShellViewport} from './shell/use-shell-viewport';
import {useUiTextSize} from './shell/ui-text-size';
import {AppearancePanel} from './system/appearance-panel/appearance-panel';
import {CustomizePanel} from './system/panels-panel/panels-panel';
import type {SettingsBackup} from './system/panels-panel/settings-backup';
import {AboutPanel} from './system/about-panel/about-panel';
import {useShellNavigation, useShellNavigationEffects} from './shell/use-shell-navigation';
import {useMenuPreferences} from './shell/menu-preferences';
import {useSavedPlaces} from './map/controls-panel/saved-places';
import {BaseLayerNotice} from './map/layers/base-layer-notice';
import {ActiveMapFilters} from './map/layers/active-map-filters';
import {useUiTheme} from './shell/ui-theme';
import {mountApp} from './shell/mount-app';
import {installIitcIrisHostBack} from './shell/host-navigation';
import {Button} from './ui/button';
import {h} from 'preact';
import './auth/auth.css';
import {useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState} from 'preact/hooks';
import './iitc-iris.css';
import {PORTAL_HIGHLIGHTER_REGISTRY} from './map/layers/highlighter-registry';
import {
  DRAWING_TOOL_IDS,
  DEFAULT_DRAWING_TOOL_AVAILABILITY,
  getPrimaryMenuId,
  SIDE_PANEL_REGISTRY,
  type IitcIrisPrimaryMenuId,
} from './shell/menu-registry';
import {
  type IitcIrisPortalDetailSectionId,
} from './portals/portal-detail-section-registry';
import {
  getSelectionView,
  type IitcIrisMapContextSelection,
} from './portals/selection-lifecycle';
import {handleIitcIrisContentMessage, type CameraState, type EntityFetchState} from './shell/message-adapter';
import {
  centerMapContextCommand,
  selectMapContextAnchorCommand,
  openCommPanelCommand,
  selectCommTabCommand,
  toggleCommPanelCommand,
  toggleMissionsSheetCommand,
  togglePrimaryMenuCommand,
} from './content-command-callbacks';
import {redeemPasscodeAction} from './comm/panel-actions';
import {
  clearPortalSelectionAction, focusSelectedPortalAction, selectPortalByLatLngAction,
  setPortalSectionOpenAction, zoomToAndShowPortalAction,
} from './portals/selection-actions';
import {buildPanByMessage, buildSetViewMessage} from './map/camera-actions';
import {
  copyMapContextLatLng as copyMapContextLatLngHelper,
  copyMapContextUrl as copyMapContextUrlHelper,
  copyMapContextGuid as copyMapContextGuidHelper,
  copyMapContextPortalGuids as copyMapContextPortalGuidsHelper,
  copySelectedPortalLink as copySelectedPortalLinkHelper,
  copySelectedPortalGuid as copySelectedPortalGuidHelper,
  copySelectedPortalTitle as copySelectedPortalTitleHelper,
} from './shell/copy-helpers';
import {handleIitcIrisContentKeyDown, type IitcIrisPanDirection} from './shell/keyboard-shortcuts';
import {copyIitcIrisText} from './shell/feedback';
import {useCopyFeedbackStatus} from './shell/use-copy-feedback';
import {IitcIrisPortalDetailsPanel} from './portals/portal-details-panel';
import {IitcIrisSearchPanel} from './map/search/search-panel';
import {usePortalAnalysisWorkflow} from './map/portal-analysis/workflow';
import {IitcIrisMapControlsPanelContainer} from './map/controls-panel';
import {IitcIrisHelpPanel} from './system/help-panel';
import {IitcIrisPortalImageModal} from './portals/portal-image-modal';
import {IitcIrisSheetTabBar} from './shell/sheet-tabbar';
import {IitcIrisAuthRecoveryBanner} from './auth/auth-recovery-banner';
import {IitcIrisRequestSidePanelContainer} from './shell/request-side-panel-container';
import {IitcIrisDiagnosticsPanelContainer} from './system/diagnostics-panel';
import {createDockDiagnostics} from './system/dock-diagnostics';
import {
  calculateSidePanelStatus,
  performIntelLoginRedirect,
  performIntelLogoutRedirect,
  formatAuthRecoveryText,
  getAuthSources,
  retryActiveAuthPanelRequest,
  type AppAuthStates,
} from './auth/navigation';
import {useLocationWorkflow} from './map/location-workflow';
import {
  createDataSourceSettings,
  loadInitialMapView,
  loadStoredBaseLayerId,
  loadStoredBoolean,
  loadStoredCommTab,
  loadStoredDataSourceId,
  loadStoredDebugDockVisible,
  loadStoredLifecycleSettings,
  loadStoredPortalSections,
  LOGIN_BYPASS_STORAGE_KEY,
  MAP_FOCUS_MODE_STORAGE_KEY,
  SHORTCUTS_ENABLED_STORAGE_KEY,
  storeActiveSheet,
  storeBoolean,
  storeDataSourceId,
  storeDebugDockVisible,
  storeLifecycleSettings,
  storeSidePanelId,
} from './shell/storage-settings';
import {
  createInnerStatusView,
  createIntelUrl,
  createPlan,
  formatRenderMutationSummary,
  formatSelectedPortal,
} from './map/map-status';


import {IITC_IRIS_MESSAGES, type IitcIrisAgentState, type IitcIrisCommState, type IitcIrisCommTab, type IitcIrisDrawToolsItem, type IitcIrisInventoryState, type IitcIrisLifecycleSettings, type IitcIrisMapContextPortalAnchor, type IitcIrisMessage, type IitcIrisMissionSource, type IitcIrisPasscodeState, type IitcIrisRequestDiagnostics, type IitcIrisRenderPolicy, type IitcIrisScoresState} from './messages';
import {
  type IitcMapDataPlan,
} from '@iris/iitc-core';
import {useDrawToolsWorkflow} from './map/draw-tools/workflow';
import {useCommUiState, useCommRequestEffects, useCommScrollEffects} from './comm/use-comm-ui-state';
import {
  getInventoryAutoRequest,
  getScoresAutoRequest,
} from './shell/side-panel-auto-requests';
import {
  createRequestInventoryMessage,
  createRequestScoresMessage,
  buildDataSourceSettingsMessage,
  buildLifecycleSettingsMessage,
} from './shell/outbound-messages';
import {useSearchWorkflow, useSearchEffects} from './map/search/workflow';
import {useLayerSettingsWorkflow, useLayerSettingsEffects} from './map/layers/workflow';
import {useMissionsWorkflow, useMissionsEffects} from './map/missions/workflow';


const IITC_PAN_CONTROL_OFFSET_PX = 500;
const LOGIN_BYPASS_MS = 5 * 60 * 1000;
const SIDE_PANEL_OPTIONS = SIDE_PANEL_REGISTRY;
const DEFAULT_RENDER_POLICY: IitcIrisRenderPolicy = {
  optionalOverlayMinZoom: 0,
  detailedPortals: false,
  activeHighlighter: 'none',
  levelFill: false,
  healthFill: false,
  ornaments: false,
  artifacts: false,
  labels: false,
};
const EMPTY_REQUEST_DIAGNOSTICS: IitcIrisRequestDiagnostics = {
  activeRequests: 0,
  activeByEndpoint: {},
  active: [],
};
type PrimaryMenuId = IitcIrisPrimaryMenuId;
type PortalSectionId = IitcIrisPortalDetailSectionId;




function App(): h.JSX.Element {
  const savedPlaces = useSavedPlaces();
  useShellViewport();
  const {textSize, setTextSize} = useUiTextSize();
  const {uiTheme, setUiTheme} = useUiTheme();
  const {pinnedTools, setPinnedTools, togglePin, applyPinPreset, restoreDefaults, hasDefaultPins} = useMenuPreferences();
  const closeToolMenuRef = useRef<(() => boolean) | null>(null);
  const postIitcMessage = useCallback((message: IitcIrisMessage): void => {
    window.postMessage(message, window.location.origin);
  }, []);

  const [status, setStatus] = useState('booting');
  const [systemCopyStatus, setSystemCopyStatus] = useCopyFeedbackStatus();
  const [contextCopyStatus, setContextCopyStatus] = useCopyFeedbackStatus();
  const [portalCopyStatus, setPortalCopyStatus] = useCopyFeedbackStatus();
  const navigation = useShellNavigation(postIitcMessage);
  const {activeSheet, activeSidePanel, portalImageOpen, setActiveSheet, setActiveSidePanel, setPortalImageOpen,
    openSheet, toggleSheet, closeSheetToMap, closeSheets, openSearch} = navigation;
  const closeSidePanel = closeSheetToMap;
  const [portalSections, setPortalSections] = useState<Record<PortalSectionId, boolean>>(() => loadStoredPortalSections());
  const [shortcutsEnabled, setShortcutsEnabled] = useState(() => loadStoredBoolean(SHORTCUTS_ENABLED_STORAGE_KEY, true));
  const [mapFocusMode, setMapFocusMode] = useState(() => loadStoredBoolean(MAP_FOCUS_MODE_STORAGE_KEY, false));
  const [mapContext, setMapContext] = useState<IitcIrisMapContextSelection | null>(null);
  const [drawToolsItems, setDrawToolsItems] = useState<IitcIrisDrawToolsItem[]>([]);
  const [debugDockVisible, setDebugDockVisible] = useState(() => loadStoredDebugDockVisible());
  const [agentState, setAgentState] = useState<IitcIrisAgentState>(() => ({status: 'idle'}));
  const [commState, setCommState] = useState<IitcIrisCommState>(() => ({status: 'idle', tab: loadStoredCommTab(), messages: 0}));
  const [scoresState, setScoresState] = useState<IitcIrisScoresState>(() => ({status: 'idle', requestState: 'idle', region: {status: 'idle'}}));
  const missions = useMissionsWorkflow(postIitcMessage);
  const {missionsState, setMissionsState, refreshMissions, requestMissionDetails, zoomToMission} = missions;
  const [passcodeState, setPasscodeState] = useState<IitcIrisPasscodeState>(() => ({status: 'idle', requestState: 'idle'}));
  const [requestDiagnostics, setRequestDiagnostics] = useState<IitcIrisRequestDiagnostics>(EMPTY_REQUEST_DIAGNOSTICS);
  const [inventoryState, setInventoryState] = useState<IitcIrisInventoryState>(() => ({
    status: 'idle',
    requestState: 'idle',
    subscription: {status: 'unknown'},
    items: 0,
    keys: 0,
    portalsWithKeys: 0,
    capsules: 0,
    portalKeysForSelectedPortal: null,
  }));
  const commUi = useCommUiState({commState, activeSidePanel, postMessage: postIitcMessage});
  const {commDraft, setCommDraft, commListRef, commNewBelow, commUserAtBottom, refreshComm,
    requestOlderComm, handleCommScroll, jumpCommToLatest, sendComm, addCommNickname} = commUi;
  const [passcodeDraft, setPasscodeDraft] = useState('');
  const layers = useLayerSettingsWorkflow(postIitcMessage);
  const {baseLayerId, baseLayerNotice, dismissBaseLayerNotice, handleBaseLayerStatus,
    layerSettings, drawingTools, highlighterSettings, setBaseLayerId, toggleLayerSetting, toggleDrawingTool,
    restoreDrawingTools, setPortalInsights, restoreLayerSettings, selectPortalHighlighter} = layers;
  const {drawLinks: drawLinksEnabled, drawMarkers: drawMarkersEnabled} = drawingTools;
  const disabledDrawingTools = useMemo(() => DRAWING_TOOL_IDS.filter(id => !drawingTools[id]), [drawingTools]);
  const enabledDrawToolsItems = useMemo(() => drawToolsItems.filter(item =>
    item.type === 'polyline' ? drawLinksEnabled : drawMarkersEnabled), [drawToolsItems, drawLinksEnabled, drawMarkersEnabled]);
  const restoreSettings = (backup: SettingsBackup): void => {
    if (backup.pinnedTools) setPinnedTools(backup.pinnedTools);
    if (backup.layers) restoreLayerSettings(backup.layers);
    if (backup.drawingTools) restoreDrawingTools(backup.drawingTools);
    if (backup.highlighter) selectPortalHighlighter(backup.highlighter);
    if (backup.appearance?.theme) setUiTheme(backup.appearance.theme);
    if (backup.appearance?.textSize) setTextSize(backup.appearance.textSize);
    if (backup.appearance?.baseLayer) setBaseLayerId(backup.appearance.baseLayer);
  };
  const [dataSourceId] = useState(() => loadStoredDataSourceId());
  const [lifecycleSettings, setLifecycleSettings] = useState<IitcIrisLifecycleSettings>(() => loadStoredLifecycleSettings());
  const [camera, setCamera] = useState<CameraState>(() => ({
    ...loadInitialMapView(),
    bounds: null,
  }));
  const [entityFetch, setEntityFetch] = useState<EntityFetchState>({
    status: 'idle',
    entitySource: 'idle',
    authRequired: false,
    generation: 0,
    key: '',
    collision: false,
    portals: 0,
    realPortals: 0,
    placeholderPortals: 0,
    ornamentPortals: 0,
    drawnOrnamentMarkers: 0,
    hiddenOrnamentMarkers: 0,
    ornamentTypes: {},
    artifactPortals: 0,
    drawnArtifactMarkers: 0,
    artifactTypes: {},
    artifactFetchStatus: 'disabled',
    artifactFetchPortalCount: 0,
    artifactFetchTypes: [],
    artifactFetchElapsedMs: null,
    artifactFetchError: '',
    levelLabels: 0,
    damagedPortals: 0,
    links: 0,
    fields: 0,
    viewportPortals: 0,
    viewportRealPortals: 0,
    viewportPlaceholderPortals: 0,
    viewportLinks: 0,
    viewportFields: 0,
    viewportOrnamentPortals: 0,
    viewportOrnamentMarkers: 0,
    viewportArtifactPortals: 0,
    viewportArtifactMarkers: 0,
    requestedTiles: 0,
    returnedTiles: 0,
    nonEmptyTiles: 0,
    elapsedMs: null,
    firstRenderElapsedMs: null,
    retryRequests: 0,
    retriedTileKeys: [],
    recoveredTileKeys: [],
    emptyTileKeys: [],
    nonEmptyTileKeys: [],
    unaccountedTileKeys: [],
    serverRetryTileKeys: [],
    timeoutTileKeys: [],
    errorTileKeys: [],
    responseRetryTileKeys: [],
    queueDelayReasons: [],
    partialTileKeys: [],
    cacheFreshTileKeys: [],
    cacheStaleTileKeys: [],
    staleGenerationCacheWarmTileKeys: [],
    queue: null,
    renderQueue: null,
    renderMutation: null,
    timing: null,
    playerTracker: null,
    baseLayerId: loadStoredBaseLayerId(),
    dataSource: createDataSourceSettings(loadStoredDataSourceId()),
    highlighterSettings: {active: 'none'},
    highlighterIds: PORTAL_HIGHLIGHTER_REGISTRY.map((entry) => entry.id),
    renderPolicy: DEFAULT_RENDER_POLICY,
    selectedPortal: null,
    portalDetails: null,
    portalAnalysis: null,
  });
  const plan: IitcMapDataPlan | null = useMemo(() => createPlan(camera), [camera]);
  const summaryMode = plan?.tileParams.hasPortals ? 'summary' : 'placeholder';
  const requestBatches = plan ? plan.requestBatches.map((batch) => batch.length) : [];
  const intelUrl = createIntelUrl(camera);
  const dataSource = useMemo(() => createDataSourceSettings(dataSourceId), [dataSourceId]);
  const innerStatus = createInnerStatusView(plan, entityFetch, requestDiagnostics);
  const portalAnalysis = entityFetch.portalAnalysis;
  const {
    portalsListSortBy,
    portalsListSortOrder,
    portalsListTeamFilter,
    portalsListLevelFilter,
    portalsListTextFilter,
    sortedPortalsList,
    portalsListSummary,
    setPortalsListLevelFilter,
    setPortalsListTeamFilter,
    setPortalsListTextFilter,
    sortPortalsListBy,
  } = usePortalAnalysisWorkflow({portalAnalysis});
  const detailOverlaysActive = entityFetch.renderPolicy.activeHighlighter !== 'none' ||
    entityFetch.renderPolicy.levelFill ||
    entityFetch.renderPolicy.healthFill ||
    entityFetch.renderPolicy.ornaments ||
    entityFetch.renderPolicy.artifacts ||
    entityFetch.renderPolicy.labels;
  const selectedPortalDetails = entityFetch.selectedPortal && entityFetch.portalDetails?.guid === entityFetch.selectedPortal.guid
    ? entityFetch.portalDetails
    : null;
  const selectedPortalMissionState = entityFetch.selectedPortal &&
    missionsState.source === 'portal' &&
    missionsState.portalGuid === entityFetch.selectedPortal.guid
    ? missionsState
    : null;
  const {
    hasSelectedObject,
    selectedPrimaryLabel,
    activeSelectedSheet,
    selectedKind,
    showPortalSidePanel,
  } = getSelectionView({selectedPortal: entityFetch.selectedPortal, mapContext}, activeSheet);
  const dockDiagnostics = createDockDiagnostics({
    status,
    intelUrl,
    camera,
    plan,
    summaryMode,
    requestBatches,
    entityFetch,
    baseLayerId,
    dataSource,
    requestDiagnostics,
    lifecycleSettings,
    layerSettings,
    activeSidePanel,
    agentState,
    commState,
    scoresState,
    missionsState,
    passcodeState,
    inventoryState,
  });


  const copyDockText = (): void => {
    copyIitcIrisText(JSON.stringify(dockDiagnostics, null, 2), {setStatus: setSystemCopyStatus, successStatus: 'json copied'});
  };

  const copyIntelUrl = (): void => {
    copyIitcIrisText(intelUrl, {setStatus: setSystemCopyStatus, successStatus: 'url copied'});
  };

  const copyMapContextLatLng = (): void => {
    copyMapContextLatLngHelper(mapContext, setContextCopyStatus);
  };

  const copyMapContextUrl = (): void => {
    copyMapContextUrlHelper(mapContext, setContextCopyStatus);
  };

  const copyMapContextGuid = (): void => {
    copyMapContextGuidHelper(mapContext, setContextCopyStatus);
  };

  const copyMapContextPortalGuids = (): void => {
    copyMapContextPortalGuidsHelper(mapContext, setContextCopyStatus);
  };

  const centerMapContext = (): void => {
    centerMapContextCommand(mapContext, setMapView);
  };


  const copySelectedPortalLink = (): void => {
    setPortalCopyStatus('');
    copySelectedPortalLinkHelper(entityFetch.selectedPortal, camera.zoom, setPortalCopyStatus);
  };

  const copySelectedPortalGuid = (): void => {
    setPortalCopyStatus('');
    copySelectedPortalGuidHelper(entityFetch.selectedPortal, setPortalCopyStatus);
  };

  const copySelectedPortalTitle = (): void => {
    setPortalCopyStatus('');
    copySelectedPortalTitleHelper(entityFetch.selectedPortal, setPortalCopyStatus);
  };


  const toggleDebugDock = (): void => {
    setDebugDockVisible((current) => {
      const next = !current;
      storeDebugDockVisible(next);
      return next;
    });
  };

  useShellNavigationEffects(navigation);

  const refreshScores = (): void => {
    postIitcMessage(createRequestScoresMessage());
  };

  const refreshInventory = (): void => {
    postIitcMessage(createRequestInventoryMessage());
  };

  const openSelectedPortalMissions = (): void => {
    if (!entityFetch.selectedPortal) return;
    openSheet('missions');
    refreshMissions('portal');
  };

  const redeemPasscode = (): void => {
    redeemPasscodeAction(passcodeState, passcodeDraft, setPasscodeDraft, postIitcMessage);
  };

  const openIntelLogin = (): void => {
    performIntelLoginRedirect(
      LOGIN_BYPASS_STORAGE_KEY,
      LOGIN_BYPASS_MS,
      document.getElementById('iitc-iris-root'),
      window.location
    );
  };

  const logoutIntel = (): void => {
    performIntelLogoutRedirect(
      LOGIN_BYPASS_STORAGE_KEY,
      document.getElementById('iitc-iris-root'),
      window.location
    );
  };

  // Deliberately kept in content.tsx: extracting this to a pure command would require
  // passing ~13 distinct dependencies (state values and update callbacks) which creates
  // a massive untyped bag, reducing clarity compared to inline assembly.
  const retryAuthRequest = (): void => {
    retryActiveAuthPanelRequest(activeSidePanel, activeSheet, commState.tab, missionsState.source, {
      refreshComm,
      refreshScores,
      refreshInventory,
      refreshMissions,
      requestSearch,
      searchTerm,
      passcodeDraft,
      passcodeState,
      retryPasscode: (passcode): void => {
        redeemPasscodeAction(passcodeState, passcode, setPasscodeDraft, postIitcMessage);
      },
      retryMapFetch: (): void => {
        postIitcMessage(buildDataSourceSettingsMessage(dataSource));
      },
    });
  };

  const inlineAuthActions = (
    <span className="iitc-iris-inline-auth">
      <Button onClick={openIntelLogin} title="Open Intel login">Login</Button>
      <Button onClick={retryAuthRequest} title="Retry after login">Retry</Button>
    </span>
  );

  const setMapView = useCallback((lat: number, lng: number, zoom = camera.zoom): void => {
    postIitcMessage(buildSetViewMessage(lat, lng, zoom));
  }, [camera.zoom, postIitcMessage]);

  const {viewInput, setViewInput, viewInputStatus, geolocationStatus,
    jumpToViewInput, locateBrowserPosition} = useLocationWorkflow({
    cameraZoom: camera.zoom, setMapView, postMessage: postIitcMessage,
  });

  const {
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
  } = useDrawToolsWorkflow({
    drawToolsItems: enabledDrawToolsItems,
    importItemType: drawLinksEnabled && drawMarkersEnabled ? undefined : drawLinksEnabled ? 'polyline' : 'marker',
    selectedPortal: entityFetch.selectedPortal,
    mapContext,
    cameraCenter: {lat: camera.lat, lng: camera.lng},
    cameraZoom: camera.zoom,
    portalAnalysis,
    setMapView,
    setStatus,
  });

  useEffect(() => {
    if (!drawLinksEnabled) setDrawToolsLinkStart(null);
    if (!drawMarkersEnabled) setEditingDrawToolsMarkerIndex(null);
    if ((!drawLinksEnabled && activeSheet === 'drawLinks') || (!drawMarkersEnabled && activeSheet === 'drawMarkers')) closeSheetToMap();
  }, [activeSheet, closeSheetToMap, drawLinksEnabled, drawMarkersEnabled, setDrawToolsLinkStart, setEditingDrawToolsMarkerIndex]);

  useEffect(() => {
    postIitcMessage({type: IITC_IRIS_MESSAGES.drawTools, drawToolsAction: 'clearPreview'});
  }, [drawLinksEnabled, drawMarkersEnabled, postIitcMessage]);

  const setPortalSectionOpen = (section: PortalSectionId, open: boolean): void => {
    setPortalSectionOpenAction(portalSections, section, open, setPortalSections);
  };

  const zoomToAndShowPortal = (portalGuid?: string, latE6?: number, lngE6?: number, zoom = Math.max(camera.zoom, 15)): void => {
    zoomToAndShowPortalAction(portalGuid, latE6, lngE6, zoom, postIitcMessage);
  };

  const selectMapContextAnchor = (anchor: IitcIrisMapContextPortalAnchor): void => {
    selectMapContextAnchorCommand(anchor, Math.max(camera.zoom, 15), postIitcMessage);
  };

  const selectPortalByLatLng = (latE6?: number, lngE6?: number, portalGuid?: string): void => {
    selectPortalByLatLngAction(latE6, lngE6, portalGuid, camera.zoom, postIitcMessage);
  };

  const selectCommPortal = (latE6?: number, lngE6?: number, portalGuid?: string): void => {
    selectPortalByLatLng(latE6, lngE6, portalGuid);
  };

  const panMap = useCallback((direction: IitcIrisPanDirection): void => {
    postIitcMessage(buildPanByMessage(direction, IITC_PAN_CONTROL_OFFSET_PX));
  }, [postIitcMessage]);

  const zoomMap = useCallback((delta: number): void => {
    setMapView(camera.lat, camera.lng, camera.zoom + delta);
  }, [camera.lat, camera.lng, camera.zoom, setMapView]);

  const clearPortalSelection = (): void => {
    clearPortalSelectionAction(postIitcMessage);
  };

  const search = useSearchWorkflow({mapFocusMode, postMessage: postIitcMessage, openSheet, closeSheets});
  const {searchTerm, searchState, activeSearchResultIndex,
    setSearchTerm, setSearchState, setActiveSearchResultIndex,
    requestSearch, clearSearch, previewSearchResult, selectSearchResult} = search;

  const focusSelectedPortal = (): void => {
    focusSelectedPortalAction(entityFetch.selectedPortal, camera.zoom, mapFocusMode, setMapView, closeSheets);
  };

  const canPan = camera.bounds !== null;
  const activeSidePanelOption = SIDE_PANEL_OPTIONS.find((option) => option.id === activeSidePanel) ?? null;
  const activePrimaryMenu = activeSheet === 'missions' && missionsState.source === 'portal'
    ? 'selected'
    : activeSheet === 'map' && entityFetch.selectedPortal
      ? 'selected'
    : getPrimaryMenuId(activeSheet);
  const appAuthStates: AppAuthStates = {
    entityFetch,
    selectedPortalDetails,
    commState,
    scoresState,
    missionsState,
    inventoryState,
    passcodeState,
    agentState,
  };
  const activeSidePanelStatus = calculateSidePanelStatus(activeSidePanel, appAuthStates);
  const authSources = getAuthSources(appAuthStates);
  const authRecoveryText = formatAuthRecoveryText(authSources);
  const activePanelNeedsAuth = activeSidePanelStatus === 'auth';
  const openCommPanel = useCallback((tab?: IitcIrisCommTab): void => {
    openCommPanelCommand(tab, refreshComm, openSheet);
  }, [openSheet, refreshComm]);

  const selectCommTab = (tab: IitcIrisCommTab): void => {
    selectCommTabCommand(tab, activeSheet, commState.tab, refreshComm, openSheet);
  };

  const toggleCommPanel = useCallback((tab?: IitcIrisCommTab): void => {
    toggleCommPanelCommand(tab, activeSheet, commState.tab, closeSheetToMap, openCommPanel);
  }, [activeSheet, closeSheetToMap, commState.tab, openCommPanel]);

  const toggleMissionsSheet = (source: IitcIrisMissionSource): void => {
    toggleMissionsSheetCommand(source, activeSheet, missionsState.source, closeSheetToMap, openSheet, refreshMissions);
  };

  const togglePrimaryMenu = useCallback((menu: PrimaryMenuId): void => {
    togglePrimaryMenuCommand(
      menu,
      {activePrimaryMenu, activeSelectedSheet, activeSheet, hasSelectedObject},
      closeSheetToMap,
      openSheet,
      toggleCommPanel,
      toggleSheet
    );
  }, [activePrimaryMenu, activeSelectedSheet, activeSheet, closeSheetToMap, hasSelectedObject, openSheet, toggleCommPanel, toggleSheet]);



  useEffect(() => {
    const onMessage = (event: MessageEvent<IitcIrisMessage>): void => {
      if (event.source !== window) return;
      handleBaseLayerStatus(event.data);
      handleIitcIrisContentMessage(event.data, {
        activeSidePanel,
        baseLayerId,
        cameraZoom: camera.zoom,
        dataSource,
        highlighterSettings,
        layerSettings,
        lifecycleSettings,
      }, {
        setActiveSheet,
        setActiveSidePanel,
        setAgentState,
        setCamera,
        setCommState,
        setDrawToolsImportStatus,
        setDrawToolsItems,
        setEntityFetch,
        setInventoryState,
        setMapContext,
        setMissionsState,
        setPasscodeState,
        setPortalImageOpen,
        setRequestDiagnostics,
        setScoresState,
        setSearchState,
        setStatus,
        storeActiveSheet,
        storeSidePanelId,
      });
    };

    window.addEventListener('message', onMessage);
    return (): void => window.removeEventListener('message', onMessage);
  }, [activeSidePanel, baseLayerId, camera.zoom, dataSource, handleBaseLayerStatus, highlighterSettings, layerSettings, lifecycleSettings, setDrawToolsImportStatus, setMissionsState, setSearchState, setActiveSheet, setActiveSidePanel, setPortalImageOpen]);

  useLayerSettingsEffects(layers);

  useEffect(() => {
    storeDataSourceId(dataSourceId);
    window.postMessage(buildDataSourceSettingsMessage(dataSource), '*');
  }, [dataSource, dataSourceId]);

  useEffect(() => {
    storeLifecycleSettings(lifecycleSettings);
    window.postMessage(buildLifecycleSettingsMessage(lifecycleSettings), '*');
  }, [lifecycleSettings]);

  useEffect(() => {
    storeBoolean(SHORTCUTS_ENABLED_STORAGE_KEY, shortcutsEnabled);
  }, [shortcutsEnabled]);

  useEffect(() => {
    storeBoolean(MAP_FOCUS_MODE_STORAGE_KEY, mapFocusMode);
  }, [mapFocusMode]);

  useCommRequestEffects(commUi);

  useEffect(() => {
    const autoRequest = getScoresAutoRequest(activeSidePanel, scoresState.status);
    if (!autoRequest) return;
    const post = (): void => { window.postMessage(autoRequest.message, '*'); };
    post();
    const retryTimer = window.setTimeout(post, autoRequest.retryDelaysMs[0]);
    return (): void => window.clearTimeout(retryTimer);
  }, [activeSidePanel, scoresState.status]);

  useEffect(() => {
    const autoRequest = getInventoryAutoRequest(activeSidePanel, inventoryState.status);
    if (!autoRequest) return;
    const post = (): void => { window.postMessage(autoRequest.message, '*'); };
    post();
    const retryTimer = window.setTimeout(post, autoRequest.retryDelaysMs[0]);
    return (): void => window.clearTimeout(retryTimer);
  }, [activeSidePanel, inventoryState.status]);


  useMissionsEffects(missions, activeSidePanel, entityFetch.selectedPortal?.guid);

  useSearchEffects(search, activeSheet);

  useLayoutEffect(() => {
    if (activeSheet === 'passcode') return (): void => postIitcMessage({type: IITC_IRIS_MESSAGES.cancelPasscode});
    if (activeSheet === 'missions') return (): void => postIitcMessage({type: IITC_IRIS_MESSAGES.cancelMissions});
    if (activeSheet === 'search') return (): void => postIitcMessage({type: IITC_IRIS_MESSAGES.searchCancelOnline});
    return undefined;
  }, [activeSheet, postIitcMessage]);

  useCommScrollEffects(commUi, commState);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      handleIitcIrisContentKeyDown(event, {
        hasSelectedObject,
        portalImageOpen,
        shortcutsEnabled,
        closeSheets,
        closePortalImage: () => setPortalImageOpen(false),
        openSearch,
        panMap,
        togglePrimaryMenu,
        toggleSheet,
        zoomMap,
      });
    };
    window.addEventListener('keydown', onKeyDown);
    return (): void => window.removeEventListener('keydown', onKeyDown);
  }, [closeSheets, hasSelectedObject, openSearch, panMap, portalImageOpen, shortcutsEnabled, togglePrimaryMenu, toggleSheet, zoomMap, setPortalImageOpen]);

  useLayoutEffect(() => installIitcIrisHostBack({
    portalImageOpen, activeSheet, hasSelectedObject,
    closeToolMenu: () => closeToolMenuRef.current?.() ?? false,
    closePortalImage: () => setPortalImageOpen(false), closeSheets,
    clearSelection: () => {
      setMapContext(null);
      clearPortalSelectionAction(postIitcMessage);
    },
  }), [activeSheet, closeSheets, hasSelectedObject, portalImageOpen, postIitcMessage, setPortalImageOpen]);

  return (
    <div className={`iitc-iris-shell iitc-iris-sheet-${activeSheet} ${entityFetch.selectedPortal ? 'iitc-iris-has-selected-portal' : ''}`}>
      <div id="iitc-iris-map" className="iitc-iris-map" />
      <div className="iitc-iris-map-notices">
        <IitcIrisAuthRecoveryBanner
          authRecoveryText={authRecoveryText}
          openIntelLogin={openIntelLogin}
          retryAuthRequest={retryAuthRequest}
        />
        <BaseLayerNotice message={baseLayerNotice} dismiss={dismissBaseLayerNotice} />
        {activeSheet === 'map' && <ActiveMapFilters layerSettings={layerSettings} toggleLayerSetting={toggleLayerSetting} setPortalInsights={setPortalInsights}
          inspect={() => openSheet('layers')} />}
        {activeSheet === 'map' && geolocationStatus && <span className="iitc-iris-location-feedback" role="status">Location: {geolocationStatus}</span>}
      </div>
      {activeSheet === 'search' && (
        <IitcIrisSearchPanel
          activeSearchResultIndex={activeSearchResultIndex}
          clearSearch={clearSearch}
          closeSearch={() => openSheet('map')}
          previewSearchResult={previewSearchResult}
          requestSearch={requestSearch}
          searchState={searchState}
          searchTerm={searchTerm}
          selectSearchResult={selectSearchResult}
          setActiveSearchResultIndex={setActiveSearchResultIndex}
          setSearchTerm={setSearchTerm}
        />
      )}
      <IitcIrisMapControlsPanelContainer
        activeSheet={activeSheet}
        savedPlaces={{...savedPlaces, camera, selectedPortal: entityFetch.selectedPortal,
          moveToView: setMapView, moveToPortal: zoomToAndShowPortal}}
        closeSheets={closeSheets}
        canPan={canPan}
        geolocationStatus={geolocationStatus}
        locateBrowserPosition={locateBrowserPosition}
        panMap={panMap}
        zoomMap={zoomMap}
        mapContext={mapContext}
        centerMapContext={centerMapContext}
        copyMapContextGuid={copyMapContextGuid}
        copyMapContextLatLng={copyMapContextLatLng}
        copyMapContextPortalGuids={copyMapContextPortalGuids}
        copyMapContextUrl={copyMapContextUrl}
        copyStatus={contextCopyStatus}
        selectMapContextAnchor={selectMapContextAnchor}
        drawToolsItems={enabledDrawToolsItems}
        drawLinksEnabled={drawLinksEnabled}
        drawMarkersEnabled={drawMarkersEnabled}
        drawToolsClearConfirm={drawToolsClearConfirm}
        editingDrawToolsMarkerIndex={editingDrawToolsMarkerIndex}
        drawToolsImportMerge={drawToolsImportMerge}
        drawToolsImportStatus={drawToolsImportStatus}
        drawToolsImportText={drawToolsImportText}
        drawToolsLinkItems={drawToolsLinkItems}
        drawToolsLinkEndpointLabelsByStorageIndex={drawToolsLinkEndpointLabelsByStorageIndex}
        drawToolsLinkStart={drawToolsLinkStart}
        drawToolsMarkerItems={drawToolsMarkerItems}
        drawToolsMarkerLabel={drawToolsMarkerLabel}
        drawToolsMarkerPortalInfoByStorageIndex={drawToolsMarkerPortalInfoByStorageIndex}
        drawToolsTarget={drawToolsTarget}
        addDrawToolsLinkPoint={addDrawToolsLinkPoint}
        addDrawToolsMarker={addDrawToolsMarker}
        centerDrawToolsItem={centerDrawToolsItem}
        clearDrawToolsItems={clearDrawToolsItems}
        copyDrawToolsItems={copyDrawToolsItems}
        deleteDrawToolsAtContext={deleteDrawToolsAtContext}
        deleteDrawToolsItem={deleteDrawToolsItem}
        importDrawToolsItems={importDrawToolsItems}
        saveDrawToolsMarkerLabel={saveDrawToolsMarkerLabel}
        setEditingMarkerIndex={setEditingDrawToolsMarkerIndex}
        setImportMerge={setDrawToolsImportMerge}
        setImportText={setDrawToolsImportText}
        setLinkStart={setDrawToolsLinkStart}
        setMarkerLabel={setDrawToolsMarkerLabel}
        undoDrawToolsItem={undoDrawToolsItem}
        portalAnalysis={portalAnalysis}
        cameraZoom={camera.zoom}
        portalsListLevelFilter={portalsListLevelFilter}
        portalsListSortBy={portalsListSortBy}
        portalsListSortOrder={portalsListSortOrder}
        portalsListSummary={portalsListSummary}
        portalsListTeamFilter={portalsListTeamFilter}
        portalsListTextFilter={portalsListTextFilter}
        sortedPortalsList={sortedPortalsList}
        setPortalsListLevelFilter={setPortalsListLevelFilter}
        setPortalsListTeamFilter={setPortalsListTeamFilter}
        setPortalsListTextFilter={setPortalsListTextFilter}
        sortPortalsListBy={sortPortalsListBy}
        zoomToAndShowPortal={zoomToAndShowPortal}
        highlighterSettings={highlighterSettings}
        layerSettings={layerSettings}
        selectPortalHighlighter={selectPortalHighlighter}
        toggleLayerSetting={toggleLayerSetting}
        setPortalInsights={setPortalInsights}
      />
      {activeSheet === 'about' && <AboutPanel closeAbout={closeSheetToMap} />}
      {activeSheet === 'panelSettings' && <CustomizePanel
        pinnedTools={pinnedTools}
        disabledDrawingTools={disabledDrawingTools}
        toggleDrawingTool={toggleDrawingTool}
        togglePin={togglePin}
        applyPinPreset={applyPinPreset}
        restoreDefaults={() => {restoreDefaults(); restoreDrawingTools(DEFAULT_DRAWING_TOOL_AVAILABILITY);}}
        hasDefaultPins={hasDefaultPins}
        closePanels={closeSheets}
        settings={{pinnedTools, layers: layerSettings, drawingTools, highlighter: highlighterSettings.active,
          appearance: {theme: uiTheme, textSize, baseLayer: baseLayerId}}}
        restoreSettings={restoreSettings}
      />}
      {activeSheet === 'appearance' && <AppearancePanel
        closeAppearance={closeSheetToMap}
        textSize={textSize}
        setTextSize={setTextSize}
        uiTheme={uiTheme}
        setUiTheme={setUiTheme}
        baseLayerId={baseLayerId}
        selectBaseLayer={setBaseLayerId}
      />}
      {activeSheet === 'system' && (
        <IitcIrisDiagnosticsPanelContainer
          panelDetails={{agentState, commState, inventoryState, missionsState, passcodeState,
            portalDetails: selectedPortalDetails, portal: entityFetch.selectedPortal, scoresState, searchState}}
          closeDiagnostics={closeSheetToMap}
          camera={camera}
          debugDockVisible={debugDockVisible}
          detailOverlaysActive={detailOverlaysActive}
          entityFetch={entityFetch}
          innerStatus={innerStatus}
          plan={plan}
          requestBatches={requestBatches}
          requestDiagnostics={requestDiagnostics}
          status={status}
          summaryMode={summaryMode}
          clearPortalSelection={clearPortalSelection}
          formatRenderMutationSummary={formatRenderMutationSummary}
          formatSelectedPortalLabel={() => (entityFetch.selectedPortal ? formatSelectedPortal(entityFetch.selectedPortal) : null)}
          openIntelLogin={openIntelLogin}
          logoutIntel={logoutIntel}
          toggleDebugDock={toggleDebugDock}
          copyDockText={copyDockText}
          copyIntelUrl={copyIntelUrl}
          copyStatus={systemCopyStatus}
          jumpToViewInput={jumpToViewInput}
          lifecycleSettings={lifecycleSettings}
          mapFocusMode={mapFocusMode}
          setLifecycleSettings={setLifecycleSettings}
          setMapFocusMode={setMapFocusMode}
          setShortcutsEnabled={setShortcutsEnabled}
          setViewInput={setViewInput}
          shortcutsEnabled={shortcutsEnabled}
          viewInput={viewInput}
          viewInputStatus={viewInputStatus}
        />
      )}
      <IitcIrisSheetTabBar
        pinnedTools={pinnedTools}
        disabledDrawingTools={disabledDrawingTools}
        closeToolMenuRef={closeToolMenuRef}
        activePrimaryMenu={activePrimaryMenu}
        togglePrimaryMenu={togglePrimaryMenu}
        selectedPrimaryLabel={selectedPrimaryLabel}
        hasSelectedObject={hasSelectedObject}
        activeSheet={activeSheet}
        selectedKind={selectedKind}
        toggleSheet={toggleSheet}
        openSheet={openSheet}
        toggleMissionsSheet={toggleMissionsSheet}
        missionsState={missionsState}
        commState={commState}
        selectCommTab={selectCommTab}
        locate={locateBrowserPosition}
      />
      {showPortalSidePanel && entityFetch.selectedPortal && (
        <IitcIrisPortalDetailsPanel
          activeSidePanel={activeSidePanel}
          closePortalDetails={closeSheetToMap}
          copySelectedPortalGuid={copySelectedPortalGuid}
          copySelectedPortalLink={copySelectedPortalLink}
          copySelectedPortalTitle={copySelectedPortalTitle}
          copyStatus={portalCopyStatus}
          focusSelectedPortal={focusSelectedPortal}
          openConnectedPortal={zoomToAndShowPortal}
          showPortalLink={guid => {
            closeSheetToMap();
            postIitcMessage({type: IITC_IRIS_MESSAGES.showPortalLink, contextGuid: guid});
          }}
          drawings={(drawLinksEnabled || drawMarkersEnabled) ? getPortalDrawToolsItems(enabledDrawToolsItems, entityFetch.selectedPortal).map(item => ({
            item, endpoints: item.type === 'polyline' ? drawToolsLinkEndpointLabelsByStorageIndex[item.storageIndex] : undefined,
          })) : undefined}
          showDrawing={(item) => {closeSheetToMap(); centerDrawToolsItem(item, true);}}
          deleteDrawing={deleteDrawToolsItem}
          editDrawing={(item, value) => {
            if (item.type === 'marker') saveDrawToolsMarkerLabel(item, value);
            else saveDrawToolsLinkColor(item, value);
          }}
          startDrawing={drawLinksEnabled ? (): void => {
            const portal = entityFetch.selectedPortal;
            if (!portal) return;
            setDrawToolsLinkStart({lat: portal.latE6 / 1e6, lng: portal.lngE6 / 1e6, label: portal.title});
            openSheet('drawLinks');
          } : undefined}
          inlineAuthActions={inlineAuthActions}
          openPortalImage={() => setPortalImageOpen(true)}
          openSelectedPortalMissions={openSelectedPortalMissions}
          portal={entityFetch.selectedPortal}
          keyCount={inventoryState.selectedPortalGuid === entityFetch.selectedPortal.guid
            ? inventoryState.portalKeysForSelectedPortal?.total ?? 0 : undefined}
          openPublicComm={() => openCommPanel('all')}
          selectActivityPortal={selectCommPortal}
          portalDetails={selectedPortalDetails}
          portalMissionState={selectedPortalMissionState}
          portalSections={portalSections}
          setPortalSectionOpen={setPortalSectionOpen}
        />
      )}
      <IitcIrisPortalImageModal
        isOpen={portalImageOpen}
        onClose={() => setPortalImageOpen(false)}
        portal={entityFetch.selectedPortal}
      />
      {activeSheet === 'help' && (
        <IitcIrisHelpPanel closeHelp={closeSheets} />
      )}
      {activeSidePanelOption && (
        <IitcIrisRequestSidePanelContainer
          activeSidePanel={activeSidePanel}
          activeSidePanelOption={activeSidePanelOption}
          activeSidePanelStatus={activeSidePanelStatus}
          activePanelNeedsAuth={activePanelNeedsAuth}
          inlineAuthActions={inlineAuthActions}
          closeSidePanel={closeSidePanel}
          agentState={agentState}
          commState={commState}
          commDraft={commDraft}
          commListRef={commListRef}
          commNewBelow={commNewBelow}
          commUserAtBottom={commUserAtBottom}
          addCommNickname={addCommNickname}
          handleCommScroll={handleCommScroll}
          jumpCommToLatest={jumpCommToLatest}
          refreshComm={refreshComm}
          requestOlderComm={requestOlderComm}
          selectCommPortal={selectCommPortal}
          selectCommTab={selectCommTab}
          sendComm={sendComm}
          setCommDraft={setCommDraft}
          scoresState={scoresState}
          refreshScores={refreshScores}
          missionsState={missionsState}
          cameraZoom={camera.zoom}
          hasSelectedPortal={Boolean(entityFetch.selectedPortal)}
          refreshMissions={refreshMissions}
          requestMissionDetails={requestMissionDetails}
          zoomToAndShowPortal={zoomToAndShowPortal}
          zoomToMission={zoomToMission}
          inventoryState={inventoryState}
          inventoryMapCenter={camera}
          refreshInventory={refreshInventory}
          passcodeState={passcodeState}
          passcodeDraft={passcodeDraft}
          setPasscodeDraft={setPasscodeDraft}
          redeemPasscode={redeemPasscode}
        />
      )}
    </div>
  );
}

mountApp(() => <App />, LOGIN_BYPASS_STORAGE_KEY);
