import {createMapDiagnostics} from './map/map-diagnostics';
import {createMapSettingsRuntime} from './map/map-settings-runtime';
import {createAgentRuntime} from './agent/agent-runtime';
import {DEFAULT_ZOOM} from './map/map-view-settings';
import {loadStoredMapView, loadUrlMapView, loadStoredBaseLayerId, storeBaseLayerId} from './map/map-view';
import {createMapSelectionRuntime} from './map/map-selection-runtime';
import {createLeafletSelectionOverlay} from './map/leaflet/leaflet-selection-overlay';
import {createMapContextActions} from './map/map-context-actions';
import {createLeafletContextHitTest} from './map/leaflet/leaflet-map-context';
import {createPortalDetailsRuntime} from './portals/portal-details-runtime';
import {createCommRuntime, normalizeCommTab, type CommRuntime, type CommRuntimeOptions} from './comm/comm-runtime';
import {createScoresRuntime} from './map/scores/scores-runtime';
import {createPasscodeRuntime} from './agent/passcode/passcode-runtime';
import {createInventoryRuntime} from './agent/inventory/inventory-runtime';
import {createMissionsRuntime} from './map/missions/missions-runtime';
import {createPlayerTrackerRuntime} from './map/player-tracker/player-tracker-runtime';
import {createMapViewportSync} from './map/map-viewport-sync';
import {createMapRequest} from './map/map-request';
import {createIntelRequest} from './intel/intel-request';
import {createMapRenderer} from './map/entities/map-renderer';
import {getLayerPane, type IitcIrisCoreLayerKey, type IitcIrisMapLayers} from './map/leaflet/map-layers';
import {createSearchRuntime} from './map/search/search-runtime';
import {createLeafletSearchMap, createLeafletSearchOverlay} from './map/leaflet/leaflet-search-map';
import type {SearchMap} from './map/search/search-map';
import {createDrawToolsRuntime} from './map/draw-tools/draw-tools-runtime';
import {createLeafletDrawToolsOverlay, getLeafletDrawToolsMap} from './map/leaflet/leaflet-draw-tools-overlay';
import {createMissionOverlay} from './map/missions/mission-overlay';
import {createBaseLayerController} from './map/layers/base-layer-controller';
import {DEFAULT_BASE_LAYER_ID, normalizeBaseLayerId} from './map/layers/base-layer-settings';
import {createIitcIrisMapLifetime, disposeMapResources, type IitcIrisMapLifetime} from './map/map-runtime-lifetime';
import {createMapRefreshActivity} from './map/map-refresh-activity';
import {isIitcPlayerTrackerVisibleForZoom} from '@iris/iitc-core';
import {createLeafletBackend} from './map/leaflet/leaflet-map-backend';
import {getViewportCenterE6, type MapBackend} from './map/map-backend';
import {sameMapDataSource, startOrRegisterMapEngine, type MapEngineSnapshot} from './map/map-engine-session';
import L, {type Layer as LeafletLayer, type Map as LeafletMap} from 'leaflet';
import {IITC_IRIS_MESSAGES, type IitcIrisBaseLayerId, type IitcIrisDataSourceSettings, type IitcIrisLifecycleSettings, type IitcIrisMessage, type IitcIrisRenderEntities, type IitcIrisRenderPortal} from './messages';
import {createUserLocationOverlay} from './map/user-location-overlay';
import {readUserLocation, type UserLocation} from './map/user-location';
import {createTileDebugOverlay} from './map/tile-debug-overlay';
import {isDrawToolsCommand} from './messages/draw-tools';

const IITC_IRIS_ASSET_BASE_URL = ((): string => {
  const script = document.currentScript instanceof HTMLScriptElement ? document.currentScript.src : '';
  return script ? new URL('.', script).toString() : '';
})();
let mapLifetime: IitcIrisMapLifetime | undefined;
let mapBackend: MapBackend | undefined;
let searchMap: SearchMap | undefined;
let engineRestore: MapEngineSnapshot | undefined;
let userLocation: UserLocation | undefined;
let bootRetryTimer: number | undefined;
let refreshActivity: ReturnType<typeof createMapRefreshActivity> | undefined;
let activityPortalGuid: string | undefined;

let latestEntities: IitcIrisRenderEntities | undefined;

const portalHistoryByGuid = new Map<string, NonNullable<IitcIrisRenderPortal['history']>>();
let baseLayerId: IitcIrisBaseLayerId = DEFAULT_BASE_LAYER_ID;
let baseLayerController: ReturnType<typeof createBaseLayerController> | undefined;
let dataSource: IitcIrisDataSourceSettings = {mode: 'live'};
let lifecycleSettings: IitcIrisLifecycleSettings = {iitcMovementDelay: false};

let authRecoveryActive = false;

const mapSettings = createMapSettingsRuntime({
  getEntities: () => latestEntities,
  renderEntities: (...args) => renderEntities(...args),
  getSecondaryEntityRenderUpdate: (...args) => getSecondaryEntityRenderUpdate(...args),
  refreshPortalMarkerStylesForHighlighter: () => refreshPortalMarkerStylesForHighlighter(),
  renderLatestTileDebug,
  renderIitcDrawTools: () => renderIitcDrawTools(),
  renderPlayerTracker: () => renderPlayerTracker(),
  schedulePlayerTrackerRefresh: () => comm.scheduleRefresh(250),
  recordInteractionUpdateDiagnostics: (...args) => diagnostics.recordInteractionUpdateDiagnostics(...args),
  recordLayerUpdateTiming: (...args) => diagnostics.recordLayerUpdateTiming(...args),
  scheduleInteractionFrameDiagnostics: (...args) => diagnostics.scheduleInteractionFrameDiagnostics(...args),
});
const diagnostics = createMapDiagnostics({
  getLifetime: () => mapLifetime,
  getEntities: () => latestEntities,
  getRequestSnapshot: () => mapRequests.getSnapshot(),
  getRenderDiagnostics: () => getRenderDiagnostics(),
  getRenderPolicy: () => getRenderPolicy(),
  getPortalKeyCount: (guid) => getPortalKeyCount(guid),
  isAuthRecoveryActive: () => authRecoveryActive,
  getPlayerTrackerDiagnostics: () => playerTracker.getDiagnostics(),
  getHighlighterSettings: mapSettings.getHighlighterSettings,
  getBaseLayerId: () => baseLayerId,
  getDataSource: () => dataSource,
  getSelectedPortal: () => selection.getSelectedPortal(),
  getPortalDetails: () => portalDetails.getState(),
  getCommState: () => comm.getState(),
});
const {postEntityStatus, repostLatestEntityStatus, getIitcRequestDiagnostics, beginIitcRequest,
  recordStaleGenerationCacheWarmTileKeys} = diagnostics;
const {postAgentState, getIitcAgentState, getPlayerTeam} = createAgentRuntime(() => inventory.getSubscriptionState());
const {fetchIitcEndpointText, fetchPageEndpointText, postIntelEndpoint} = createIntelRequest({getLifetime: () => mapLifetime, beginRequest: beginIitcRequest});
const portalDetails = createPortalDetailsRuntime({
  getPlayer: getIitcAgentState,
  getSelectedPortalGuid: () => selection.getSelectedPortalGuid(),
  getSelectedPortal: () => selection.getSelectedPortal(),
  portalHistoryByGuid, fetchIitcEndpointText, repostLatestEntityStatus,
  onDetailsLoaded: (details, state) => selection.applyPortalDetails(details, state),
});
const {cancelActivePortalDetailsFetch} = portalDetails;
const selection = createMapSelectionRuntime({
  getPortalDetails: portalDetails.getState,
  getCamera: () => mapBackend,
  overlay: createLeafletSelectionOverlay({
    getMap: () => window.__iitcIrisMap,
    getPortalRadius: (level, placeholder) => getPortalRadius(level, placeholder),
    ensureLayers, clearRenderedLayers, addRenderedLayer,
  }),
  getEntities: () => latestEntities,
  isPortalVisible: (portal) => isPortalVisible(portal),
  isLinkVisible: (link) => isLinkVisible(link),
  isFieldVisible: (field) => isFieldVisible(field),
  renderEntities: (entities) => renderEntities(entities),
  selectedPortalChanged: () => inventory.selectedPortalChanged(),
  refreshSelectedPortalDetails: portalDetails.refreshSelectedPortalDetails,
  clearPortalDetails: portalDetails.clearState, cancelActivePortalDetailsFetch, repostLatestEntityStatus,
});
const {selectPortal, renderSelectedPortal, renderSelectedMapObject, zoomToAndShowPortal,
  selectMissionWaypoint, clearPortalSelection} = selection;
const {openPortalContext, openMapContextAtPoint, openMissionWaypointContext, installContextLongPress,
  isPortalClickSuppressed} = createMapContextActions({
  getZoom: () => mapBackend?.getZoom(),
  hitTest: createLeafletContextHitTest({
    getMap: () => window.__iitcIrisMap,
    getEntities: () => latestEntities,
    getPortalRadius: (level, placeholder) => getPortalRadius(level, placeholder),
    isPortalVisible: (portal) => isPortalVisible(portal),
    isLinkVisible: (link) => isLinkVisible(link),
    isFieldVisible: (field) => isFieldVisible(field),
  }),
  getEntities: () => latestEntities,
  selectPortal, selectMapObject: selection.selectMapObject, clearSelectedMapObject: selection.clearSelectedMapObject,
  zoomToAndShowPortal, findPortalByGuidOrLatLng: selection.findPortalByGuidOrLatLng,
});

const {refreshScores, cancelActiveScoresFetch} = createScoresRuntime({
  getMapCenterE6, postIntelEndpoint, getIitcRequestDiagnostics,
});
const {redeemPasscode, cancelActivePasscodeFetch} = createPasscodeRuntime({
  postIntelEndpoint, getIitcRequestDiagnostics,
});
const inventory = createInventoryRuntime({
  getSelectedPortal: () => ({guid: selection.getSelectedPortalGuid(), title: selection.getSelectedPortal()?.title}),
  postIntelEndpoint, getIitcRequestDiagnostics, postAgentState,
  onInventoryChanged: () => refreshKeyCountLabels(),
});
const {getPortalKeyCount, refreshInventory, refreshSubscriptionStatus, cancelActiveInventoryFetch} = inventory;

const {
  renderEntities, getPortalRadius, getRenderPolicy, isPortalVisible, isLinkVisible, isFieldVisible,
  getSecondaryEntityRenderUpdate, refreshPortalMarkerStylesForHighlighter, clearCoreEntityLayerGroup, clearEntityLayerIndexes,
  invalidateRenderContext, resetRenderDiagnostics, getRenderDiagnostics, refreshKeyCountLabels,
} = createMapRenderer({
  getMap: () => window.__iitcIrisMap,
  defaultZoom: DEFAULT_ZOOM,
  ensureLayers, clearRenderedLayers, addRenderedLayer,
  getEntities: () => latestEntities,
  onEntitiesChanged: (entities) => {
    latestEntities = entities;
    selection.resolvePendingPortalSelection(entities);
  },
  getLayerSettings: mapSettings.getLayerSettings,
  getHighlighterSettings: mapSettings.getHighlighterSettings,
  hasDetailedPortals: () => mapRequests.getSnapshot().plan?.tileParams.hasPortals ?? false,
  hasPendingPortalSelection: selection.hasPendingPortalSelection,
  getPortalHistory: (guid) => portalHistoryByGuid.get(guid),
  getPortalKeyCount,
  getPlayerTeam,
  isPortalClickSuppressed,
  selectPortal, openPortalContext, renderSelectedPortal, renderSelectedMapObject,
  renderIitcDrawTools: () => renderIitcDrawTools(),
});

const {bindMap: bindSearchMap, runSearch, clearSearch, cancelOnlineSearch, previewSearchResult, selectSearchResult, invalidateSearch} = createSearchRuntime({
  getMap: () => searchMap,
  getLifetime: () => mapLifetime,
  getPortals: () => latestEntities?.portals ?? [],
  getPortalRadius,
  selectPortal,
  overlay: createLeafletSearchOverlay(getLayerPane('search'),
    () => clearRenderedLayers(ensureLayers().search),
    (layer) => addRenderedLayer(ensureLayers().search, layer)),
});

const {applyIitcDrawToolsAction, renderIitcDrawTools, postIitcDrawToolsStatus} = createDrawToolsRuntime({
  getMap: () => {
    const map = window.__iitcIrisMap;
    return map ? getLeafletDrawToolsMap(map) : undefined;
  },
  getEntities: () => latestEntities,
  getLayerSettings: mapSettings.getLayerSettings,
  hasIncompletePortalData: () => mapRequests.getSnapshot().plan?.tileParams.hasPortals === false,
  isLinkVisible,
  overlay: createLeafletDrawToolsOverlay(getLayerPane('drawnItems'),
    () => clearRenderedLayers(ensureLayers().drawnItems),
    (layer) => addRenderedLayer(ensureLayers().drawnItems, layer)),
});

const {clearMissionOverlay, renderMissionOverlay, panToMissionStart, zoomToSelectedMission} = createMissionOverlay({
  getMap: () => window.__iitcIrisMap,
  getPortals: () => latestEntities?.portals ?? [],
  getSelectedMission: () => missions.getState().selectedMission,
  getPortalRadius,
  isPortalClickSuppressed,
  selectMissionWaypoint,
  openMissionWaypointContext,
  clearLayers: () => clearRenderedLayers(ensureLayers().missions),
  addLayer: (layer) => addRenderedLayer(ensureLayers().missions, layer),
  pane: getLayerPane('missions'),
});

const missions = createMissionsRuntime({
  getBounds: () => mapBackend?.getViewport().bounds,
  getSelectedPortal: () => ({guid: selection.getSelectedPortalGuid(), title: selection.getSelectedPortal()?.title}),
  postIntelEndpoint, getIitcRequestDiagnostics, clearMissionOverlay, renderMissionOverlay, panToMissionStart,
});
const {refreshMissions, refreshMissionDetails} = missions;

let comm: CommRuntime;
const commOptions: CommRuntimeOptions = {
  getViewport: () => mapBackend?.getViewport(),
  getLifetime: () => mapLifetime,
  fetchIitcEndpointText, fetchPageEndpointText, getIitcRequestDiagnostics,
  isIdle: () => refreshActivity?.isIdle() ?? false,
  isAuthRecoveryActive: () => authRecoveryActive,
  isPublicChannelInterested: () => isIitcPlayerTrackerVisibleForZoom(mapSettings.getLayerSettings(), window.__iitcIrisMap?.getZoom()),
  onPublicMessages: (messages) => {
    processPlayerTrackerCommMessages(messages);
    renderPlayerTracker();
    postPortalActivity();
  },
};

function postPortalActivity(): void {
  const portal = selection.getSelectedPortal();
  if (!portal || portal.guid !== activityPortalGuid) return;
  window.postMessage({type: IITC_IRIS_MESSAGES.portalActivityStatus,
    portalActivity: {guid: portal.guid, ...comm.getPortalActivity(portal)}} satisfies IitcIrisMessage, '*');
}

const playerTracker = createPlayerTrackerRuntime({
  getMap: () => window.__iitcIrisMap,
  getLayerSettings: mapSettings.getLayerSettings,
  clearLayers: () => clearRenderedLayers(ensureLayers().playerTracker),
  addLayer: (layer) => addRenderedLayer(ensureLayers().playerTracker, layer),
  repostLatestEntityStatus, zoomToAndShowPortal,
  defaultZoom: DEFAULT_ZOOM,
  assetBaseUrl: IITC_IRIS_ASSET_BASE_URL,
  pane: getLayerPane('playerTracker'),
});
const {renderPlayerTracker, processPlayerTrackerCommMessages} = playerTracker;

const renderUserLocation = createUserLocationOverlay(
  () => clearRenderedLayers(ensureLayers().userLocation),
  (layer) => addRenderedLayer(ensureLayers().userLocation, layer),
);
const renderTileDebug = createTileDebugOverlay(
  () => Boolean(window.__iitcIrisMap),
  () => mapSettings.getLayerSettings().tiles,
  () => clearRenderedLayers(ensureLayers().tiles),
  (layer) => addRenderedLayer(ensureLayers().tiles, layer),
);
const mapRequests = createMapRequest({
  getViewport: () => mapBackend?.getViewport(),
  getZoom: () => mapBackend?.getZoom(),
  getLifetime: () => mapLifetime,
  getDataSource: () => dataSource,
  getLifecycleSettings: () => lifecycleSettings,
  isAuthRecoveryActive: () => authRecoveryActive,
  isIdle: () => refreshActivity?.isIdle() ?? false,
  getEntities: () => latestEntities,
  portalHistoryByGuid, fetchIitcEndpointText, renderEntities, renderTileDebug, clearAllRenderedLayers,
  postEntityStatus: (status, entities, tileDiagnostics, authRequired = false) => {
    setAuthRecoveryActive(authRequired);
    postEntityStatus(status, entities, tileDiagnostics);
  },
  recordStaleGenerationCacheWarmTileKeys,
});
const {scheduleEntityRefresh} = mapRequests;

function setBaseLayer(nextBaseLayerId: IitcIrisBaseLayerId): void {
  baseLayerController?.select(normalizeBaseLayerId(nextBaseLayerId));
}

function cancelActivePanelRequests(): void {
  disposeMapResources(cancelActivePortalDetailsFetch, comm.cancelActiveCommFetch, cancelActiveScoresFetch,
    cancelActivePasscodeFetch, cancelActiveInventoryFetch, missions.cancelRequests);
}

const postMapMoved = createMapViewportSync({getCamera: () => mapBackend, requests: mapRequests, onMoved: () => comm.mapMoved()});

declare global {
  interface Window {
    __iitcIrisMap?: LeafletMap;
    __iitcIrisMapContainer?: HTMLElement;
    __iitcIrisLayers?: IitcIrisMapLayers;
  }
}

function ensureLayers(): NonNullable<Window['__iitcIrisLayers']> {
  if (window.__iitcIrisLayers) return window.__iitcIrisLayers;
  const map = window.__iitcIrisMap;
  const coreLayerGroups: Record<IitcIrisCoreLayerKey, L.LayerGroup> = {
    fields: L.layerGroup(),
    links: L.layerGroup(),
    portals: L.layerGroup(),
  };
  if (map) {
    if (mapSettings.getLayerSettings().fields) coreLayerGroups.fields.addTo(map);
    if (mapSettings.getLayerSettings().links) coreLayerGroups.links.addTo(map);
    if (mapSettings.getLayerSettings().portals) coreLayerGroups.portals.addTo(map);
  }

  window.__iitcIrisLayers = {
    tiles: [],
    fields: [],
    links: [],
    portals: [],
    coreLayerGroups,
    selectedPortal: [],
    selectedMapObject: [],
    ornaments: [],
    artifacts: [],
    labels: [],
    drawnItems: [],
    playerTracker: [],
    search: [],
    missions: [],
    userLocation: [],
    entityLayerIndex: {
      fields: new Map<string, LeafletLayer[]>(),
      links: new Map<string, LeafletLayer[]>(),
      portals: new Map<string, LeafletLayer[]>(),
    },
  };
  return window.__iitcIrisLayers;
}

function clearRenderedLayers(layers: LeafletLayer[]): void {
  while (layers.length > 0) {
    const layer = layers.pop();
    layer?.remove();
  }
}

function addRenderedLayer(layers: LeafletLayer[], layer: LeafletLayer): void {
  const map = window.__iitcIrisMap;
  if (!map) return;
  layer.addTo(map);
  layers.push(layer);
}

function clearAllRenderedLayers(): void {
  const layers = ensureLayers();
  clearRenderedLayers(layers.tiles);
  clearCoreEntityLayerGroup(layers, 'fields');
  clearCoreEntityLayerGroup(layers, 'links');
  clearCoreEntityLayerGroup(layers, 'portals');
  clearRenderedLayers(layers.selectedPortal);
  clearRenderedLayers(layers.selectedMapObject);
  clearRenderedLayers(layers.ornaments);
  clearRenderedLayers(layers.artifacts);
  clearRenderedLayers(layers.labels);
  clearRenderedLayers(layers.drawnItems);
  clearRenderedLayers(layers.playerTracker);
  playerTracker.clearMarkers();
  clearRenderedLayers(layers.missions);
  clearRenderedLayers(layers.userLocation);
  userLocation = undefined;
  clearEntityLayerIndexes(layers);
  resetRenderDiagnostics();
}

function renderLatestTileDebug(): void {
  const {plan: latestPlan, response: latestResponse} = mapRequests.getSnapshot();
  if (!latestPlan || !latestResponse) {
    clearRenderedLayers(ensureLayers().tiles);
    return;
  }
  renderTileDebug(latestPlan, latestResponse);
}

function handleMessage(event: MessageEvent<IitcIrisMessage>): void {
  if (event.source !== window) return;
  if (event.data?.type === IITC_IRIS_MESSAGES.setView) {
    if (!mapBackend || typeof event.data.lat !== 'number' || typeof event.data.lng !== 'number') return;
    const zoom = typeof event.data.zoom === 'number' ? event.data.zoom : undefined;
    mapBackend.setView({lat: event.data.lat, lng: event.data.lng}, zoom);
  }
  if (event.data?.type === IITC_IRIS_MESSAGES.panBy) {
    if (!mapBackend || typeof event.data.panX !== 'number' || typeof event.data.panY !== 'number') return;
    mapBackend.panBy(event.data.panX, event.data.panY);
  }
  if (event.data?.type === IITC_IRIS_MESSAGES.setUserLocation) {
    userLocation = readUserLocation(event.data);
    renderUserLocation(userLocation);
  }
  if (event.data?.type === IITC_IRIS_MESSAGES.zoomToAndShowPortal) {
    zoomToAndShowPortal(event.data.portalGuid, event.data.portalLat, event.data.portalLng, event.data.zoom);
  }
  if (event.data?.type === IITC_IRIS_MESSAGES.clearPortalSelection) {
    clearPortalSelection();
  }
  if (event.data?.type === IITC_IRIS_MESSAGES.zoomPortalRange) {
    selection.zoomSelectedPortalRange();
  }
  if (event.data?.type === IITC_IRIS_MESSAGES.showPortalLink && typeof event.data.contextGuid === 'string') {
    selection.showSelectedPortalLink(event.data.contextGuid);
  }
  if (event.data?.type === IITC_IRIS_MESSAGES.cancelPanelRequests) {
    cancelActivePanelRequests();
  }
  if (event.data?.type === IITC_IRIS_MESSAGES.requestComm) {
    void comm.refreshComm(normalizeCommTab(event.data.commTab), event.data.commOlder === true);
  }
  if (event.data?.type === IITC_IRIS_MESSAGES.commVisibility) {
    comm.setPanelVisibility(event.data.commVisible === true);
  }
  if (event.data?.type === IITC_IRIS_MESSAGES.portalActivityRequest) {
    if (event.data.commVisible === false) {
      if (activityPortalGuid === event.data.portalGuid) activityPortalGuid = undefined;
    } else if (event.data.portalGuid === selection.getSelectedPortal()?.guid) {
      activityPortalGuid = event.data.portalGuid;
      postPortalActivity();
    }
  }
  if (event.data?.type === IITC_IRIS_MESSAGES.sendComm) {
    void comm.sendComm(normalizeCommTab(event.data.commTab), event.data.commMessage);
  }
  if (event.data?.type === IITC_IRIS_MESSAGES.requestScores) {
    void refreshScores();
  }
  if (event.data?.type === IITC_IRIS_MESSAGES.requestPasscode) {
    void redeemPasscode(event.data.passcodeText);
  }
  if (event.data?.type === IITC_IRIS_MESSAGES.cancelPasscode) {
    cancelActivePasscodeFetch();
  }
  if (event.data?.type === IITC_IRIS_MESSAGES.requestInventory) {
    void refreshInventory();
  }
  if (event.data?.type === IITC_IRIS_MESSAGES.requestMissions) {
    void refreshMissions(event.data.missionSource);
  }
  if (event.data?.type === IITC_IRIS_MESSAGES.cancelMissions) {
    missions.cancelRequests();
  }
  if (event.data?.type === IITC_IRIS_MESSAGES.requestMissionDetails) {
    void refreshMissionDetails(event.data.missionGuid);
  }
  if (event.data?.type === IITC_IRIS_MESSAGES.missionZoom) {
    zoomToSelectedMission();
  }
  if (event.data?.type === IITC_IRIS_MESSAGES.searchRequest) {
    void runSearch(event.data.searchTerm, event.data.searchConfirmed === true);
  }
  if (event.data?.type === IITC_IRIS_MESSAGES.searchSelect) {
    selectSearchResult(event.data.searchResult);
  }
  if (event.data?.type === IITC_IRIS_MESSAGES.searchPreview) {
    previewSearchResult(event.data.searchResult);
  }
  if (event.data?.type === IITC_IRIS_MESSAGES.searchClear) {
    clearSearch();
  }
  if (event.data?.type === IITC_IRIS_MESSAGES.searchCancelOnline) {
    cancelOnlineSearch();
  }
  if (event.data?.type === IITC_IRIS_MESSAGES.drawTools && isDrawToolsCommand(event.data)) {
    applyIitcDrawToolsAction(event.data);
  }
  if (event.data?.type === IITC_IRIS_MESSAGES.renderEntities && event.data.entities) {
    renderEntities(event.data.entities);
  }
  if (event.data?.type === IITC_IRIS_MESSAGES.layerSettings && event.data.layerSettings) {
    mapSettings.applyLayerSettings(event.data.layerSettings, event.data.sentAt);
  }
  if (event.data?.type === IITC_IRIS_MESSAGES.layerSettings && event.data.highlighterSettings) {
    mapSettings.applyHighlighterSettings(event.data.highlighterSettings, event.data.sentAt);
  }
  if (event.data?.type === IITC_IRIS_MESSAGES.layerSettings && event.data.baseLayerId) {
    setBaseLayer(event.data.baseLayerId);
  }
  if (event.data?.type === IITC_IRIS_MESSAGES.dataSourceSettings && event.data.dataSource) {
    if (!event.data.refreshMapData && import.meta.env.MODE === 'leaflet-runtime' && window.__registerIrisMapEngine &&
        sameMapDataSource(dataSource, event.data.dataSource)) return;
    dataSource = event.data.dataSource;
    mapRequests.resetForDataSourceChange();
    setAuthRecoveryActive(false);
    scheduleEntityRefresh();
  }
  if (event.data?.type === IITC_IRIS_MESSAGES.lifecycleSettings && event.data.lifecycleSettings) {
    lifecycleSettings = event.data.lifecycleSettings;
    repostLatestEntityStatus();
  }
}

function setAuthRecoveryActive(active: boolean): void {
  if (authRecoveryActive === active) return;
  authRecoveryActive = active;
  if (active) mapRequests.cancelScheduledRefresh();
  comm.authRecoveryChanged(active);
}

function getMapCenterE6(): ReturnType<typeof getViewportCenterE6> {
  return getViewportCenterE6(mapBackend?.getViewport());
}

function boot(): boolean {
  window.clearTimeout(bootRetryTimer);
  bootRetryTimer = undefined;
  const container = document.getElementById('iitc-iris-map');
  if (!container) {
    bootRetryTimer = window.setTimeout(boot, 50);
    return false;
  }
  if (mapLifetime && window.__iitcIrisPageRuntimeInitialized && window.__iitcIrisMapContainer === container && window.__iitcIrisMap) return true;

  // Dispose the old map before creating resources for its replacement.
  if (mapLifetime) mapLifetime.dispose();
  else window.__iitcIrisMap?.remove();

  const restore = engineRestore;
  engineRestore = undefined;
  if (restore?.dataSource) dataSource = restore.dataSource;
  if (restore?.authRequired !== undefined) authRecoveryActive = restore.authRequired;
  let restoringViewport = Boolean(restore?.entities);
  const storedView = restore?.view ?? loadUrlMapView() ?? loadStoredMapView();
  const backend = createLeafletBackend(container, storedView);
  const {map} = backend;
  mapBackend = backend;

  window.__iitcIrisMap = map;
  let removeGestures = (): void => undefined;
  let disconnectViewport = (): void => undefined;
  mapLifetime = createIitcIrisMapLifetime(backend, () => {
    try {
      disposeMapResources(
        () => removeGestures(), () => disconnectViewport(), cancelActivePanelRequests, playerTracker.dispose, comm.dispose, inventory.dispose,
        mapRequests.dispose, invalidateSearch, () => baseLayerController?.dispose(), invalidateRenderContext,
      );
    } finally {
      refreshActivity = undefined;
      activityPortalGuid = undefined;
      searchMap = undefined;
      baseLayerController = undefined;
      latestEntities = undefined;
      userLocation = undefined;
      window.__iitcIrisLayers = undefined;
      window.__iitcIrisMap = undefined;
      window.__iitcIrisMapContainer = undefined;
      window.__iitcIrisPageRuntimeInitialized = false;
      mapBackend = undefined;
      mapLifetime = undefined;
    }
  });
  removeGestures = installContextLongPress(container);
  window.__iitcIrisMapContainer = container;
  searchMap = createLeafletSearchMap(map);
  bindSearchMap(searchMap);
  refreshActivity = createMapRefreshActivity(mapLifetime.signal, () => {
    mapRequests.resumeRefresh();
    comm.scheduleRefresh(1000);
  });
  backend.initializePanes();

  baseLayerController = createBaseLayerController(map, IITC_IRIS_ASSET_BASE_URL, (status) => {
    baseLayerId = status.baseLayerId;
    if (import.meta.env.MODE !== 'leaflet-raster') {
      storeBaseLayerId(baseLayerId);
    }
    window.postMessage({type: IITC_IRIS_MESSAGES.baseLayerStatus, ...status}, '*');
  });
  setBaseLayer(restore?.baseLayerId ?? loadStoredBaseLayerId());
  backend.bindControlsAndContext(openMapContextAtPoint);
  disconnectViewport = backend.subscribeViewport({
    onMoveStart: mapRequests.mapMoveStart,
    onMoveEnd: () => postMapMoved(!restoringViewport),
    onZoomEnd: () => {
      renderIitcDrawTools();
      renderPlayerTracker();
      comm.mapMoved();
    },
  });
  if (restore) {
    if (restore.mapRequest) mapRequests.restoreSnapshot(restore.mapRequest);
    if (restore.inventory) inventory.restore(restore.inventory);
    if (restore.playerTracker) playerTracker.restore(restore.playerTracker);
    if (restore.portal) selectPortal(restore.portal, false);
    else if (selection.getSelectedPortal()) clearPortalSelection();
    if (restore.entities) renderEntities(restore.entities);
    renderLatestTileDebug();
    if (restore.mapStatus) postEntityStatus(restore.mapStatus.status, restore.entities, restore.mapStatus.diagnostics);
    userLocation = restore.userLocation;
    renderUserLocation(userLocation);
  }
  mapLifetime.schedule(() => {
    backend.resize();
    postMapMoved(!restoringViewport);
    if (restoringViewport && restore?.mapRequest) mapRequests.resumeSnapshotRefresh(restore.mapRequest);
    restoringViewport = false;
    postAgentState();
    renderIitcDrawTools();
    renderPlayerTracker();
    postIitcDrawToolsStatus();
    void refreshSubscriptionStatus();
    window.postMessage({type: IITC_IRIS_MESSAGES.pageReady}, '*');
  }, 0);
  window.__iitcIrisPageRuntimeInitialized = true;
  return true;
}

// The bridge survives map replacement. The comparison build can also stop the whole backend.
startOrRegisterMapEngine('leaflet', {
  start(restore, bindComm): boolean {
    engineRestore = restore;
    if (bindComm) comm = bindComm(commOptions);
    else comm ??= createCommRuntime(commOptions);
    window.addEventListener('IITC_IRIS_CONTAINER_READY', boot);
    window.addEventListener('message', handleMessage);
    return boot();
  },
  snapshot: () => ({view: mapBackend?.getViewport(), baseLayerId, entities: latestEntities,
    portal: selection.getSelectedPortal() ?? undefined, dataSource, userLocation, authRequired: authRecoveryActive,
    inventory: inventory.snapshot(), playerTracker: playerTracker.snapshot(),
    mapRequest: mapRequests.getSnapshot(), mapStatus: diagnostics.snapshot()}),
  stop(): void {
    window.removeEventListener('IITC_IRIS_CONTAINER_READY', boot);
    window.removeEventListener('message', handleMessage);
    window.clearTimeout(bootRetryTimer);
    engineRestore = undefined;
    mapLifetime?.dispose();
  },
});
