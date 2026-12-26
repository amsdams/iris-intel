import {isIitcPlayerTrackerVisibleForZoom} from '@iris/iitc-core';
import {createAgentRuntime} from './agent/agent-runtime';
import {createInventoryRuntime} from './agent/inventory/inventory-runtime';
import {createPasscodeRuntime} from './agent/passcode/passcode-runtime';
import {createCommRuntime, normalizeCommTab, type CommRuntime, type CommRuntimeOptions} from './comm/comm-runtime';
import {createIntelRequest} from './intel/intel-request';
import {createMapContextActions} from './map/map-context-actions';
import {createMapDiagnostics} from './map/map-diagnostics';
import {getViewportCenterE6} from './map/map-backend';
import {createMapViewportSync} from './map/map-viewport-sync';
import {createMapRequest} from './map/map-request';
import {MAP_ENGINE_WEBGL_UNAVAILABLE, sameMapDataSource, startOrRegisterMapEngine, type MapEngineSnapshot} from './map/map-engine-session';
import {createIitcIrisMapLifetime, disposeMapResources, type IitcIrisMapLifetime} from './map/map-runtime-lifetime';
import {createMapRefreshActivity} from './map/map-refresh-activity';
import {createMapSelectionRuntime} from './map/map-selection-runtime';
import {createDrawToolsRuntime} from './map/draw-tools/draw-tools-runtime';
import {getPortalRadius} from './map/entities/portal-marker-style';
import {isFieldVisibleWith, isLinkVisibleWith} from './map/entities/entity-visibility';
import {getPortalHighlighter, normalizePortalHighlighterId} from './map/layers/highlighter-registry';
import {DEFAULT_LAYER_SETTINGS} from './map/layers/layer-registry';
import {normalizeBaseLayerId} from './map/layers/base-layer-settings';
import {watchVectorMap} from './map/layers/vector-basemap-recovery';
import {loadStoredBaseLayerId, loadStoredMapView, loadUrlMapView, storeBaseLayerId} from './map/map-view';
import {createMapLibreBackend, type MapLibreBackend} from './map/maplibre/maplibre-backend';
import {createMapLibreEntityRenderer} from './map/maplibre/maplibre-entity-renderer';
import {createMapLibrePicking} from './map/maplibre/maplibre-map-context';
import {createMapLibreDrawToolsOverlay, createMapLibreSelectionOverlay, createMapLibreUserLocationOverlay,
  getMapLibreDrawToolsMap} from './map/maplibre/maplibre-overlays';
import {createMapLibreSearchMap, createMapLibreSearchOverlay} from './map/maplibre/maplibre-search-map';
import {createMapLibreMissionOverlay} from './map/maplibre/maplibre-mission-overlay';
import {createMapLibrePlayerTracker} from './map/maplibre/maplibre-player-tracker';
import {createMissionsRuntime} from './map/missions/missions-runtime';
import {createScoresRuntime} from './map/scores/scores-runtime';
import {createSearchRuntime} from './map/search/search-runtime';
import type {SearchMap} from './map/search/search-map';
import {readUserLocation, type UserLocation} from './map/user-location';
import {IITC_IRIS_MESSAGES as messages, type IitcIrisBaseLayerId, type IitcIrisDataSourceSettings,
  type IitcIrisLifecycleSettings, type IitcIrisMessage, type IitcIrisRenderEntities, type IitcIrisRenderPortal} from './messages';
import {isDrawToolsCommand} from './messages/draw-tools';
import {createPortalDetailsRuntime} from './portals/portal-details-runtime';

declare global {
  interface Window {
    __iitcIrisMapLibre?: MapLibreBackend['map'];
  }
}

const script = document.currentScript instanceof HTMLScriptElement ? document.currentScript.src : '';
const assetBase = script ? new URL('.', script).href : '';
let backend: MapLibreBackend | undefined;
let searchMap: SearchMap | undefined;
let engineRestore: MapEngineSnapshot | undefined;
let userLocation: UserLocation | undefined;
let container: HTMLElement | undefined;
let lifetime: IitcIrisMapLifetime | undefined;
let refreshActivity: ReturnType<typeof createMapRefreshActivity> | undefined;
let latestEntities: IitcIrisRenderEntities | undefined;
let activityPortalGuid: string | undefined;
let bootRetry: number | undefined;
let dataSource: IitcIrisDataSourceSettings = {mode: 'live'};
let settings = DEFAULT_LAYER_SETTINGS;
let lifecycle: IitcIrisLifecycleSettings = {iitcMovementDelay: false};
let highlighter = getPortalHighlighter('none');
let authRequired = false;
let basemap: IitcIrisBaseLayerId = 'osm';
let stopWatchingBasemap: (() => void) | undefined;

const history = new Map<string, NonNullable<IitcIrisRenderPortal['history']>>();
const radius = (level: number | undefined, placeholder: boolean): number => getPortalRadius(level, placeholder, backend?.getZoom() ?? 16);
const post = (message: IitcIrisMessage): void => window.postMessage(message, '*');
const locationOverlay = createMapLibreUserLocationOverlay(() => backend);
const renderer = createMapLibreEntityRenderer({
  getBackend: () => backend, getEntities: () => latestEntities, getSettings: () => settings, getHighlighter: () => highlighter,
  getPortalHistory: guid => history.get(guid), getPortalKeyCount: guid => inventory.getPortalKeyCount(guid),
  getPlayerTeam: () => getPlayerTeam(),
});
const {isPortalVisible} = renderer;
const {postEntityStatus, repostLatestEntityStatus: publishStatus, getIitcRequestDiagnostics, beginIitcRequest: beginRequest,
  recordStaleGenerationCacheWarmTileKeys, snapshot: snapshotMapStatus} = createMapDiagnostics({
  getLifetime: () => lifetime, getEntities: () => latestEntities, getRequestSnapshot: () => requests.getSnapshot(),
  getRenderDiagnostics: () => ({mutation: null, ornaments: renderer.getOrnamentDiagnostics()}),
  getRenderPolicy: () => ({optionalOverlayMinZoom: 0, detailedPortals: requests.getSnapshot().plan?.tileParams.hasPortals ?? false,
    activeHighlighter: highlighter.id, levelFill: highlighter.levelFill === true, healthFill: highlighter.healthFill === true,
    ornaments: settings.ornaments, artifacts: settings.artifacts, labels: settings.labels}),
  getPortalKeyCount: guid => inventory.getPortalKeyCount(guid), isAuthRecoveryActive: () => authRequired,
  getPlayerTrackerDiagnostics: () => playerTracker.getDiagnostics(), getHighlighterSettings: () => ({active: highlighter.id}),
  getBaseLayerId: () => basemap, getDataSource: () => dataSource, getSelectedPortal: () => selection.getSelectedPortal(),
  getPortalDetails: () => details.getState(), getCommState: () => comm.getState(),
});
function getMapCenterE6(): ReturnType<typeof getViewportCenterE6> {
  return getViewportCenterE6(backend?.getViewport());
}
const {fetchIitcEndpointText, fetchPageEndpointText, postIntelEndpoint} = createIntelRequest({getLifetime: () => lifetime, beginRequest});
const {getIitcAgentState, postAgentState, getPlayerTeam} = createAgentRuntime(() => inventory.getSubscriptionState());
const inventory = createInventoryRuntime({
  getSelectedPortal: () => selection.getSelectedPortal() ?? {}, postIntelEndpoint, getIitcRequestDiagnostics,
  postAgentState, onInventoryChanged: () => {
    renderer.refreshPortalBadges();
    publishStatus();
  },
});
const scores = createScoresRuntime({getMapCenterE6, postIntelEndpoint, getIitcRequestDiagnostics});
const passcode = createPasscodeRuntime({postIntelEndpoint, getIitcRequestDiagnostics});
let comm: CommRuntime;
const commOptions: CommRuntimeOptions = {
  getViewport: () => backend?.getViewport(),
  getLifetime: () => lifetime, fetchIitcEndpointText, fetchPageEndpointText, getIitcRequestDiagnostics,
  isIdle: () => refreshActivity?.isIdle() ?? false,
  isAuthRecoveryActive: () => authRequired,
  isPublicChannelInterested: () => isIitcPlayerTrackerVisibleForZoom(settings, backend?.getZoom()),
  onPublicMessages: messages => {
    playerTracker.processPlayerTrackerCommMessages(messages);
    playerTracker.renderPlayerTracker();
    postPortalActivity();
  },
};

function postPortalActivity(): void {
  const portal = selection.getSelectedPortal();
  if (!portal || portal.guid !== activityPortalGuid) return;
  post({type: messages.portalActivityStatus, portalActivity: {guid: portal.guid, ...comm.getPortalActivity(portal)}});
}

const details = createPortalDetailsRuntime({
  getPlayer: getIitcAgentState,
  getSelectedPortalGuid: () => selection.getSelectedPortalGuid(),
  getSelectedPortal: () => selection.getSelectedPortal(),
  portalHistoryByGuid: history, fetchIitcEndpointText, repostLatestEntityStatus: publishStatus,
  onDetailsLoaded: (data, state) => selection.applyPortalDetails(data, state),
});
const selection = createMapSelectionRuntime({
  getPortalDetails: details.getState, getCamera: () => backend, getEntities: () => latestEntities,
  overlay: createMapLibreSelectionOverlay(() => backend, radius),
  isPortalVisible, isLinkVisible: link => isLinkVisibleWith(settings, link), isFieldVisible: field => isFieldVisibleWith(settings, field),
  selectedPortalChanged: inventory.selectedPortalChanged, renderEntities,
  refreshSelectedPortalDetails: details.refreshSelectedPortalDetails, clearPortalDetails: details.clearState,
  cancelActivePortalDetailsFetch: details.cancelActivePortalDetailsFetch, repostLatestEntityStatus: publishStatus,
});
const playerTracker = createMapLibrePlayerTracker({getBackend: () => backend, getLayerSettings: () => settings,
  repostLatestEntityStatus: publishStatus, zoomToAndShowPortal: selection.zoomToAndShowPortal, assets: assetBase});
const drawing = createDrawToolsRuntime({
  getMap: () => backend ? getMapLibreDrawToolsMap(backend) : undefined,
  getEntities: () => latestEntities, getLayerSettings: () => settings,
  hasIncompletePortalData: () => requests.getSnapshot().plan?.tileParams.hasPortals === false,
  isLinkVisible: link => isLinkVisibleWith(settings, link),
  overlay: createMapLibreDrawToolsOverlay(() => backend),
});
const search = createSearchRuntime({
  getMap: () => searchMap, getLifetime: () => lifetime, getPortals: () => latestEntities?.portals ?? [],
  getPortalRadius: radius, selectPortal: selection.selectPortal, overlay: createMapLibreSearchOverlay(() => backend),
});
const missionOverlay = createMapLibreMissionOverlay({getBackend: () => backend,
  getPortals: () => latestEntities?.portals ?? [], getPortalRadius: radius});
const missions = createMissionsRuntime({
  getBounds: () => backend?.getViewport().bounds,
  getSelectedPortal: () => selection.getSelectedPortal() ?? {},
  postIntelEndpoint,
  getIitcRequestDiagnostics,
  clearMissionOverlay: missionOverlay.clear, renderMissionOverlay: missionOverlay.draw, panToMissionStart: missionOverlay.focusStart,
});
const {hitTest, pickPortal} = createMapLibrePicking({
  getBackend: () => backend, getEntities: () => latestEntities, getSettings: () => settings,
  isPortalVisible, pickWaypoint: missionOverlay.pick,
});
const context = createMapContextActions({
  getZoom: () => backend?.getZoom(), getEntities: () => latestEntities, hitTest,
  selectPortal: selection.selectPortal, selectMapObject: selection.selectMapObject, clearSelectedMapObject: selection.clearSelectedMapObject,
  zoomToAndShowPortal: selection.zoomToAndShowPortal, findPortalByGuidOrLatLng: selection.findPortalByGuidOrLatLng,
});
const requests = createMapRequest({
  getViewport: () => backend?.getViewport(), getZoom: () => backend?.getZoom(), getLifetime: () => lifetime,
  getDataSource: () => dataSource, getLifecycleSettings: () => lifecycle, isAuthRecoveryActive: () => authRequired,
  isIdle: () => refreshActivity?.isIdle() ?? false,
  getEntities: () => latestEntities, portalHistoryByGuid: history, fetchIitcEndpointText, renderEntities,
  renderTileDebug: renderer.renderTileDebug, recordStaleGenerationCacheWarmTileKeys,
  clearAllRenderedLayers: () => {
    renderEntities({generation: 0, portals: [], links: [], fields: []});
    renderer.clearTileDebug();
  },
  postEntityStatus: (next, entities, diagnostics, auth = false) => {
    if (authRequired !== auth) {
      authRequired = auth;
      if (auth) requests.cancelScheduledRefresh();
      comm.authRecoveryChanged(auth);
    }
    postEntityStatus(next, entities ?? latestEntities, diagnostics);
  },
});

function renderEntities(entities: IitcIrisRenderEntities): void {
  latestEntities = entities;
  if (!backend) return;
  renderer.renderEntities(entities);
  selection.resolvePendingPortalSelection(entities);
  selection.renderSelectedPortal();
  selection.renderSelectedMapObject();
  drawing.renderIitcDrawTools();
}

function renderTileDebug(plan?: Parameters<typeof renderer.renderTileDebug>[0], response?: Parameters<typeof renderer.renderTileDebug>[1]): void {
  if (plan && response) renderer.renderTileDebug(plan, response);
  else renderer.clearTileDebug();
}

const moveEnd = createMapViewportSync({getCamera: () => backend, requests, onMoved: () => comm.mapMoved()});

function setBasemap(id: IitcIrisBaseLayerId): void {
  if (id !== basemap) {
    stopWatchingBasemap?.();
    stopWatchingBasemap = undefined;
  }
  basemap = id;
  backend?.setBasemap(id);
  if (backend) storeBaseLayerId(id);
  if (backend && id !== 'osm' && !stopWatchingBasemap) {
    stopWatchingBasemap = watchVectorMap(backend.map, error => {
      if (error !== 'load' || basemap !== id) return;
      stopWatchingBasemap?.();
      stopWatchingBasemap = undefined;
      basemap = 'osm';
      backend?.setBasemap('osm');
      storeBaseLayerId('osm');
      post({type: messages.baseLayerStatus, baseLayerId: 'osm', baseLayerRequestedId: id, baseLayerError: error});
    });
  }
  post({type: messages.baseLayerStatus, baseLayerId: id, baseLayerRequestedId: id});
}

function boot(): boolean {
  window.clearTimeout(bootRetry);
  const host = document.getElementById('iitc-iris-map');
  if (!host) {
    bootRetry = window.setTimeout(boot, 50);
    return false;
  }
  if (container === host && backend && window.__iitcIrisPageRuntimeInitialized) return true;
  lifetime?.dispose();
  container = host;
  const restore = engineRestore;
  engineRestore = undefined;
  if (restore?.dataSource) dataSource = restore.dataSource;
  if (restore?.authRequired !== undefined) authRequired = restore.authRequired;
  let restoringViewport = Boolean(restore?.entities);
  const view = restore?.view ?? loadUrlMapView() ?? loadStoredMapView();
  basemap = restore?.baseLayerId ?? loadStoredBaseLayerId();
  try {
    backend = createMapLibreBackend(host, view, basemap, assetBase);
  } catch (error) {
    postEntityStatus(error instanceof Error ? error.message : 'MapLibre could not start', latestEntities);
    return false;
  }
  const {map} = backend;
  window.__iitcIrisMapLibre = map;
  let removeGestures = (): void => undefined;
  let disconnectViewport = (): void => undefined;
  lifetime = createIitcIrisMapLifetime(backend, () => {
    try {
      disposeMapResources(
        () => stopWatchingBasemap?.(), () => removeGestures(), () => disconnectViewport(), requests.dispose,
        details.cancelActivePortalDetailsFetch, search.invalidateSearch, missions.cancelRequests, missionOverlay.clear,
        comm.dispose, playerTracker.dispose, renderer.dispose, scores.cancelActiveScoresFetch,
        passcode.cancelActivePasscodeFetch, inventory.dispose, locationOverlay.dispose,
      );
    } finally {
      stopWatchingBasemap = undefined;
      activityPortalGuid = undefined;
      userLocation = undefined;
      refreshActivity = undefined;
      searchMap = undefined;
      lifetime = undefined;
      backend = undefined;
      window.__iitcIrisMapLibre = undefined;
      window.__iitcIrisPageRuntimeInitialized = false;
    }
  });
  removeGestures = context.installContextLongPress(host);
  setBasemap(basemap);
  refreshActivity = createMapRefreshActivity(lifetime.signal, () => {
    requests.resumeRefresh();
    comm.scheduleRefresh(1000);
  });
  searchMap = createMapLibreSearchMap(backend);
  search.bindMap(searchMap);
  disconnectViewport = backend.subscribeViewport({
    onMoveStart: requests.mapMoveStart,
    onMoveEnd: () => moveEnd(!restoringViewport),
    onZoomEnd: () => {
      if (latestEntities) renderEntities(latestEntities);
      playerTracker.renderPlayerTracker();
    },
  });
  map.on('click', ({point, originalEvent}) => {
    if (originalEvent.target instanceof Element &&
      originalEvent.target.closest('.iitc-iris-maplibre-player-tracker-marker, .iitc-iris-player-tracker-maplibre-popup')) return;
    if (context.isPortalClickSuppressed()) return;
    const waypoint = missionOverlay.pick(point.x, point.y);
    if (waypoint) {
      selection.selectMissionWaypoint(waypoint);
      return;
    }
    const portal = pickPortal(point.x, point.y);
    if (portal) selection.selectPortal(portal);
  });
  let recoveryTimer: number | undefined;
  map.on('webglcontextlost', () => {
    postEntityStatus('MapLibre WebGL context lost', latestEntities);
    lifetime?.cancelScheduled(recoveryTimer);
    recoveryTimer = lifetime?.schedule(() => {
      window.postMessage({type: MAP_ENGINE_WEBGL_UNAVAILABLE}, window.location.origin);
    }, 5000);
  });
  map.on('webglcontextrestored', () => {
    lifetime?.cancelScheduled(recoveryTimer);
    recoveryTimer = undefined;
    if (latestEntities) renderEntities(latestEntities);
    playerTracker.renderPlayerTracker();
    missionOverlay.draw(missions.getState().selectedMission);
    moveEnd(!restoringViewport);
  });
  if (restore) {
    if (restore.mapRequest) {
      requests.restoreSnapshot(restore.mapRequest);
      renderTileDebug(restore.mapRequest.plan, restore.mapRequest.response);
    }
    if (restore.inventory) inventory.restore(restore.inventory);
    if (restore.playerTracker) playerTracker.restore(restore.playerTracker);
    latestEntities = restore.entities;
    if (restore.portal) selection.selectPortal(restore.portal, false);
    else if (selection.getSelectedPortal()) selection.clearPortalSelection();
    userLocation = restore.userLocation;
    locationOverlay.render(userLocation);
    if (restore.mapStatus) postEntityStatus(restore.mapStatus.status, restore.entities, restore.mapStatus.diagnostics);
  }
  lifetime.schedule(() => {
    backend?.resize();
    moveEnd(!restoringViewport);
    if (restoringViewport && restore?.mapRequest) requests.resumeSnapshotRefresh(restore.mapRequest);
    restoringViewport = false;
    if (latestEntities) renderEntities(latestEntities);
    playerTracker.renderPlayerTracker();
    drawing.postIitcDrawToolsStatus();
    postAgentState();
    void inventory.refreshSubscriptionStatus();
    post({type: messages.pageReady});
  }, 0);
  window.__iitcIrisPageRuntimeInitialized = true;
  return true;
}

function onMessage(event: MessageEvent<IitcIrisMessage>): void {
  if (event.source !== window) return;
  const message = event.data;
  switch (message?.type) {
    case messages.setView:
      if (typeof message.lat === 'number' && typeof message.lng === 'number') {
        backend?.setView({lat: message.lat, lng: message.lng}, message.zoom);
      }
      break;
    case messages.panBy:
      if (typeof message.panX === 'number' && typeof message.panY === 'number') backend?.panBy(message.panX, message.panY);
      break;
    case messages.setUserLocation:
      userLocation = readUserLocation(message);
      locationOverlay.render(userLocation);
      break;
    case messages.zoomToAndShowPortal:
      selection.zoomToAndShowPortal(message.portalGuid, message.portalLat, message.portalLng, message.zoom);
      break;
    case messages.clearPortalSelection: selection.clearPortalSelection(); break;
    case messages.zoomPortalRange: selection.zoomSelectedPortalRange(); break;
    case messages.showPortalLink:
      if (message.contextGuid) selection.showSelectedPortalLink(message.contextGuid);
      break;
    case messages.cancelPanelRequests:
      details.cancelActivePortalDetailsFetch();
      search.cancelOnlineSearch();
      missions.cancelRequests();
      comm.cancelActiveCommFetch();
      scores.cancelActiveScoresFetch();
      passcode.cancelActivePasscodeFetch();
      inventory.cancelActiveInventoryFetch();
      break;
    case messages.requestComm: void comm.refreshComm(normalizeCommTab(message.commTab), message.commOlder === true); break;
    case messages.commVisibility: comm.setPanelVisibility(message.commVisible === true); break;
    case messages.portalActivityRequest:
      if (message.commVisible === false) {
        if (activityPortalGuid === message.portalGuid) activityPortalGuid = undefined;
      } else if (message.portalGuid === selection.getSelectedPortal()?.guid) {
        activityPortalGuid = message.portalGuid;
        postPortalActivity();
      }
      break;
    case messages.sendComm: void comm.sendComm(normalizeCommTab(message.commTab), message.commMessage); break;
    case messages.requestScores: void scores.refreshScores(); break;
    case messages.requestPasscode: void passcode.redeemPasscode(message.passcodeText); break;
    case messages.cancelPasscode: passcode.cancelActivePasscodeFetch(); break;
    case messages.requestInventory: void inventory.refreshInventory(); break;
    case messages.requestMissions: void missions.refreshMissions(message.missionSource); break;
    case messages.requestMissionDetails: void missions.refreshMissionDetails(message.missionGuid); break;
    case messages.missionZoom: missionOverlay.fit(missions.getState().selectedMission); break;
    case messages.cancelMissions: missions.cancelRequests(); break;
    case messages.searchRequest: void search.runSearch(message.searchTerm, message.searchConfirmed === true); break;
    case messages.searchSelect: search.selectSearchResult(message.searchResult); break;
    case messages.searchPreview: search.previewSearchResult(message.searchResult); break;
    case messages.searchClear: search.clearSearch(); break;
    case messages.searchCancelOnline: search.cancelOnlineSearch(); break;
    case messages.drawTools:
      if (isDrawToolsCommand(message)) drawing.applyIitcDrawToolsAction(message);
      break;
    case messages.drawToolsEditing:
      if (typeof message.drawToolsEditing === 'boolean') backend?.setDrawingActive(message.drawToolsEditing);
      break;
    case messages.renderEntities:
      if (message.entities) renderEntities(message.entities);
      break;
    case messages.layerSettings:
      if (message.layerSettings) {
        const previous = settings;
        settings = message.layerSettings;
        if (settings.tiles !== previous.tiles) {
          const {plan, response} = requests.getSnapshot();
          renderTileDebug(plan, response);
        }
        if (settings.playerTracker !== previous.playerTracker || settings.playerTrackerActive !== previous.playerTrackerActive ||
          settings.playerTrackerResistance !== previous.playerTrackerResistance ||
          settings.playerTrackerEnlightened !== previous.playerTrackerEnlightened ||
          settings.playerTrackerMachina !== previous.playerTrackerMachina) {
          playerTracker.renderPlayerTracker();
          comm.scheduleRefresh(250);
        }
      }
      if (message.highlighterSettings) highlighter = getPortalHighlighter(normalizePortalHighlighterId(message.highlighterSettings.active));
      if (message.baseLayerId) setBasemap(normalizeBaseLayerId(message.baseLayerId));
      if (latestEntities) renderEntities(latestEntities);
      break;
    case messages.lifecycleSettings:
      if (message.lifecycleSettings) lifecycle = message.lifecycleSettings;
      break;
    case messages.dataSourceSettings:
      if (message.dataSource) {
        if (!message.refreshMapData && window.__registerIrisMapEngine && sameMapDataSource(dataSource, message.dataSource)) break;
        dataSource = message.dataSource;
        requests.resetForDataSourceChange();
        userLocation = undefined;
        locationOverlay.render();
        authRequired = false;
        comm.authRecoveryChanged(false);
        requests.scheduleEntityRefresh();
      }
      break;
  }
}

startOrRegisterMapEngine('maplibre', {
  start(restore, bindComm): boolean {
    engineRestore = restore;
    if (bindComm) comm = bindComm(commOptions);
    else comm ??= createCommRuntime(commOptions);
    window.addEventListener('IITC_IRIS_CONTAINER_READY', boot);
    window.addEventListener('message', onMessage);
    return boot();
  },
  snapshot: () => ({view: backend?.getViewport(), baseLayerId: basemap, entities: latestEntities,
    portal: selection.getSelectedPortal() ?? undefined, dataSource, userLocation, authRequired: authRequired,
    inventory: inventory.snapshot(), playerTracker: playerTracker.snapshot(),
    mapRequest: requests.getSnapshot(), mapStatus: snapshotMapStatus()}),
  stop(): void {
    window.removeEventListener('IITC_IRIS_CONTAINER_READY', boot);
    window.removeEventListener('message', onMessage);
    window.clearTimeout(bootRetry);
    engineRestore = undefined;
    lifetime?.dispose();
  },
});
