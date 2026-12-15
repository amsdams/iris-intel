import L, {type Layer as LeafletLayer, type Map as LeafletMap} from 'leaflet';
import type {IitcIrisRenderEntities, IitcIrisRenderPortal, IitcIrisRenderLink, IitcIrisRenderField,
  IitcIrisSelectedPortal, IitcIrisMissionWaypoint, IitcIrisPortalDetailsState} from '../messages';
import {getLayerPane, type IitcIrisMapLayers} from './map-layers';
import {createIitcGeodesicPolygon, createIitcGeodesicPolyline, createIitcGeodesicCircle} from './leaflet-geodesic';
import {
  findIitcPortalByGuidOrLatLng,
  getIitcMapContextLinkDistanceMeters,
  planIitcPortalLinkNavigation,
  resolveIitcPendingPortalSelection,
  type IitcPortalDetails,
} from '@iris/iitc-core';

interface MapSelectionOptions {
  getPortalDetails?: () => IitcIrisPortalDetailsState | null;
  getMap: () => LeafletMap | undefined;
  getEntities: () => IitcIrisRenderEntities | undefined;
  getPortalRadius: (level: number | undefined, placeholder: boolean) => number;
  isPortalVisible: (portal: IitcIrisRenderPortal) => boolean;
  isLinkVisible: (link: IitcIrisRenderLink) => boolean;
  isFieldVisible: (field: IitcIrisRenderField) => boolean;
  ensureLayers: () => IitcIrisMapLayers;
  clearRenderedLayers: (layers: LeafletLayer[]) => void;
  addRenderedLayer: (layers: LeafletLayer[], layer: LeafletLayer) => void;
  renderEntities: (entities: IitcIrisRenderEntities) => void;
  selectedPortalChanged: () => void;
  refreshSelectedPortalDetails: (guid: string) => Promise<void>;
  clearPortalDetails: () => void;
  cancelActivePortalDetailsFetch: () => void;
  repostLatestEntityStatus: () => void;
}

/** Page-owned selection survives map replacement; overlays always use current map layers. */
export function createMapSelectionRuntime(options: MapSelectionOptions): {
  getSelectedPortalGuid: () => string | undefined;
  getSelectedPortal: () => IitcIrisSelectedPortal | null;
  hasPendingPortalSelection: () => boolean;
  resolvePendingPortalSelection: (entities: IitcIrisRenderEntities) => void;
  applyPortalDetails: (details: IitcPortalDetails, state: IitcIrisPortalDetailsState) => void;
  selectPortal: typeof selectPortal;
  renderSelectedPortal: typeof renderSelectedPortal;
  zoomSelectedPortalRange: typeof zoomSelectedPortalRange;
  showSelectedPortalLink: typeof showSelectedPortalLink;
  renderSelectedMapObject: typeof renderSelectedMapObject;
  selectMapObject: typeof selectMapObject;
  clearSelectedMapObject: typeof clearSelectedMapObject;
  findPortalByGuidOrLatLng: typeof findPortalByGuidOrLatLng;
  zoomToAndShowPortal: typeof zoomToAndShowPortal;
  selectMissionWaypoint: typeof selectMissionWaypoint;
  clearPortalSelection: typeof clearPortalSelection;
} {
  const {getMap, getEntities, getPortalRadius, isPortalVisible, isLinkVisible, isFieldVisible,
    ensureLayers, clearRenderedLayers, addRenderedLayer, renderEntities, selectedPortalChanged,
    refreshSelectedPortalDetails, clearPortalDetails, cancelActivePortalDetailsFetch, repostLatestEntityStatus} = options;
  let selectedPortalGuid: string | undefined;
  let selectedPortal: IitcIrisSelectedPortal | null = null;
  let selectedMapObject: {type: 'link' | 'field'; guid: string; preview?: boolean} | null = null;
  let pendingPortalSelection: {guid?: string; lat?: number; lng?: number} | null = null;

  function toLatLng(latE6: number, lngE6: number): [number, number] {
    return [latE6 / 1e6, lngE6 / 1e6];
  }

  function toSelectedPortal(portal: IitcIrisRenderPortal): IitcIrisSelectedPortal {
    const latestEntities = getEntities();
    const incomingLinks = latestEntities?.links.filter((link) => link.dGuid === portal.guid) ?? [];
    const outgoingLinks = latestEntities?.links.filter((link) => link.oGuid === portal.guid) ?? [];
    const linkGuids = [...outgoingLinks, ...incomingLinks].map((link) => link.guid);
    const endpointGuids = new Set([...outgoingLinks.map(link => link.dGuid), ...incomingLinks.map(link => link.oGuid)]);
    const titles = new Map<string, string>();
    if (endpointGuids.size) {
      for (const endpoint of latestEntities?.portals ?? []) {
        if (endpointGuids.has(endpoint.guid) && endpoint.title) titles.set(endpoint.guid, endpoint.title);
      }
    }
    const connections = [
      ...outgoingLinks.map(link => ({
        linkGuid: link.guid, direction: 'outgoing' as const, portalGuid: link.dGuid,
        title: link.dGuid ? titles.get(link.dGuid) : undefined, latE6: link.dLatE6, lngE6: link.dLngE6,
        distanceMeters: getIitcMapContextLinkDistanceMeters(link),
      })),
      ...incomingLinks.map(link => ({
        linkGuid: link.guid, direction: 'incoming' as const, portalGuid: link.oGuid,
        title: link.oGuid ? titles.get(link.oGuid) : undefined, latE6: link.oLatE6, lngE6: link.oLngE6,
        distanceMeters: getIitcMapContextLinkDistanceMeters(link),
      })),
    ].sort((a, b) => a.distanceMeters - b.distanceMeters);
    const fieldGuids = latestEntities?.fields
      .filter((field) => field.points.some((point) => point.guid === portal.guid))
      .map((field) => field.guid) ?? [];

    return {
      guid: portal.guid,
      title: portal.title,
      image: portal.image,
      team: portal.team,
      latE6: portal.latE6,
      lngE6: portal.lngE6,
      level: portal.level,
      health: portal.health,
      resCount: portal.resCount,
      mission: portal.mission,
      mission50plus: portal.mission50plus,
      isPlaceholder: portal.isPlaceholder,
      ornaments: portal.ornaments ?? [],
      artifacts: portal.artifacts ?? [],
      links: {
        count: linkGuids.length,
        incoming: incomingLinks.length,
        outgoing: outgoingLinks.length,
        guids: linkGuids,
        connections,
      },
      fields: {
        count: fieldGuids.length,
        guids: fieldGuids,
      },
    };
  }

  function createSelectedPortalMarker(portal: IitcIrisRenderPortal): LeafletLayer {
    const radius = Math.max(10, getPortalRadius(portal.level, portal.isPlaceholder) + 5);
    return L.circleMarker(toLatLng(portal.latE6, portal.lngE6), {
      radius,
      color: '#ff9900',
      fill: false,
      opacity: 1,
      pane: getLayerPane('selectedPortal'),
      weight: 4,
      interactive: false,
    });
  }

  function createSelectedLinkMarker(link: IitcIrisRenderLink): L.Polyline {
    return createIitcGeodesicPolyline([toLatLng(link.oLatE6, link.oLngE6), toLatLng(link.dLatE6, link.dLngE6)], {
      color: '#ff9900',
      opacity: 0.95,
      pane: getLayerPane('selectedMapObject'),
      weight: 5,
      interactive: false,
    });
  }

  function createSelectedFieldMarker(field: IitcIrisRenderField): LeafletLayer {
    return createIitcGeodesicPolygon(field.points.map((point) => toLatLng(point.latE6, point.lngE6)), {
      color: '#ff9900',
      fill: false,
      opacity: 0.95,
      pane: getLayerPane('selectedMapObject'),
      weight: 4,
      interactive: false,
    });
  }

  function renderSelectedPortal(): void {
    const latestEntities = getEntities();
    const layers = ensureLayers();
    clearRenderedLayers(layers.selectedPortal);
    if (!selectedPortalGuid) {
      selectedPortal = null;
      return;
    }

    if (latestEntities?.deletedEntityGuids?.includes(selectedPortalGuid)) {
      clearPortalSelection();
      return;
    }

    const current = latestEntities?.portals.find((candidate) => candidate.guid === selectedPortalGuid);
    const retained = selectedPortal?.guid === selectedPortalGuid ? selectedPortal : undefined;
    // Wider tile coverage can omit portals or replace them with link-endpoint placeholders.
    // Keep the selected portal's known summary, as IITC does, without adding it to viewport counts.
    const portal = current && (!current.isPlaceholder || !retained || retained.isPlaceholder) ? current : retained;
    if (!portal) return;

    selectedPortal = toSelectedPortal(portal);
    if (!isPortalVisible(portal)) return;
    addRenderedLayer(layers.selectedPortal, createSelectedPortalMarker(portal));
    const center = toLatLng(portal.latE6, portal.lngE6);
    const style = {pane: getLayerPane('selectedPortal'), fill: false, interactive: false};
    addRenderedLayer(layers.selectedPortal, L.circle(center, {...style, radius: 40, color: 'orange', weight: 2,
      className: 'iitc-iris-portal-access-range'}));
    const details = options.getPortalDetails?.();
    const range = details?.status === 'ready' && details.guid === portal.guid ? details.statistics?.range : undefined;
    if (range && range.range > 0) addRenderedLayer(layers.selectedPortal,
      createIitcGeodesicCircle(center, range.range, {...style, color: 'red', weight: 3,
        dashArray: range.isLinkable ? undefined : '10,10', className: 'iitc-iris-portal-link-range'}));
  }

  function renderSelectedMapObject(): void {
    const latestEntities = getEntities();
    const layers = ensureLayers();
    clearRenderedLayers(layers.selectedMapObject);
    if (!selectedMapObject || !latestEntities) return;

    if (selectedMapObject.type === 'link') {
      const link = latestEntities.links.find((candidate) => candidate.guid === selectedMapObject?.guid);
      if (link && (selectedMapObject.preview || isLinkVisible(link))) addRenderedLayer(layers.selectedMapObject, createSelectedLinkMarker(link));
      return;
    }

    const field = latestEntities.fields.find((candidate) => candidate.guid === selectedMapObject?.guid);
    if (field && isFieldVisible(field) && field.points.length >= 3) addRenderedLayer(layers.selectedMapObject, createSelectedFieldMarker(field));
  }

  function zoomSelectedPortalRange(): void {
    const map = getMap();
    const details = options.getPortalDetails?.();
    const range = details?.status === 'ready' && details.guid === selectedPortalGuid ? details.statistics?.range.range : undefined;
    if (!map || !selectedPortal || !range) return;
    const circle = createIitcGeodesicCircle(toLatLng(selectedPortal.latE6, selectedPortal.lngE6), range);
    map.fitBounds(circle.getBounds(), {padding: [20, 20], maxZoom: 17});
  }

  function showSelectedPortalLink(guid: string): void {
    const map = getMap();
    if (!map || !selectedPortalGuid) return;
    const link = getEntities()?.links.find(item => item.guid === guid &&
      (item.oGuid === selectedPortalGuid || item.dGuid === selectedPortalGuid));
    if (!link) return;
    const marker = createSelectedLinkMarker(link);
    const layers = ensureLayers();
    selectedMapObject = {type: 'link', guid, preview: true};
    clearRenderedLayers(layers.selectedMapObject);
    addRenderedLayer(layers.selectedMapObject, marker);
    map.fitBounds(marker.getBounds(), {padding: [24, 24], maxZoom: 17});
  }
  function selectMapObject(type: 'link' | 'field', guid: string): void {
    selectedMapObject = {type, guid};
    renderSelectedMapObject();
  }

  function clearSelectedMapObject(): void {
    selectedMapObject = null;
    clearRenderedLayers(ensureLayers().selectedMapObject);
  }

  function selectPortal(portal: IitcIrisRenderPortal, rerender = true): void {
    const latestEntities = getEntities();
    selectedMapObject = null;
    selectedPortalGuid = portal.guid;
    selectedPortal = toSelectedPortal(portal);
    pendingPortalSelection = null;
    selectedPortalChanged();
    void refreshSelectedPortalDetails(portal.guid);
    if (rerender && latestEntities) renderEntities(latestEntities);
    repostLatestEntityStatus();
  }

  function findPortalByGuidOrLatLng(guid: string | undefined, lat: number | undefined, lng: number | undefined): IitcIrisRenderPortal | undefined {
    const latestEntities = getEntities();
    return findIitcPortalByGuidOrLatLng(latestEntities?.portals ?? [], {guid, lat, lng});
  }

  function selectPortalByLatLng(lat: number | undefined, lng: number | undefined): IitcIrisRenderPortal | undefined {
    const latestEntities = getEntities();
    const plan = planIitcPortalLinkNavigation(latestEntities?.portals ?? [], {lat, lng});
    if (plan.portal) {
      selectPortal(plan.portal);
      return plan.portal;
    }
    if (plan.pendingSelection) pendingPortalSelection = plan.pendingSelection;
    return undefined;
  }

  function zoomToAndShowPortal(guid: string | undefined, lat: number | undefined, lng: number | undefined, zoom: number | undefined): void {
    const latestEntities = getEntities();
    const map = getMap();
    if (!map) return;
    const selectedPortal = guid ? undefined : selectPortalByLatLng(lat, lng);
    if (selectedPortal) {
      map.setView(toLatLng(selectedPortal.latE6, selectedPortal.lngE6), zoom ?? Math.max(map.getZoom(), 15));
      return;
    }
    const plan = planIitcPortalLinkNavigation(latestEntities?.portals ?? [], {guid, lat, lng, zoom});
    if (plan.portal) {
      const latLng = toLatLng(plan.portal.latE6, plan.portal.lngE6);
      map.setView(latLng, plan.focus?.zoom ?? Math.max(map.getZoom(), 15));
      selectPortal(plan.portal);
      return;
    }
    if (plan.pendingSelection) pendingPortalSelection = plan.pendingSelection;
    if (!plan.focus) {
      return;
    }
    map.setView([plan.focus.lat, plan.focus.lng], plan.focus.zoom ?? Math.max(map.getZoom(), 15));
  }

  function selectMissionWaypoint(waypoint: IitcIrisMissionWaypoint): void {
    const map = getMap();
    if (!map || waypoint.latE6 === undefined || waypoint.lngE6 === undefined) return;
    zoomToAndShowPortal(
      waypoint.portalGuid,
      waypoint.latE6 / 1_000_000,
      waypoint.lngE6 / 1_000_000,
      Math.max(map.getZoom(), 15),
    );
  }

  function clearPortalSelection(): void {
    if (selectedMapObject?.preview) clearSelectedMapObject();
    selectedPortalGuid = undefined;
    selectedPortal = null;
    pendingPortalSelection = null;
    clearPortalDetails();
    selectedPortalChanged();
    cancelActivePortalDetailsFetch();
    clearRenderedLayers(ensureLayers().selectedPortal);
    repostLatestEntityStatus();
  }

  function applyPortalDetails(details: IitcPortalDetails, state: IitcIrisPortalDetailsState): void {
    const currentEntities = getEntities();
    const portal: IitcIrisRenderPortal | undefined = currentEntities?.portals.find((candidate) => candidate.guid === details.guid)
      ?? (selectedPortal?.guid === details.guid ? selectedPortal : undefined);
    if (currentEntities && portal) {
      portal.title = details.title || portal.title;
      portal.image = details.image || portal.image;
      portal.team = details.team;
      portal.latE6 = details.latE6;
      portal.lngE6 = details.lngE6;
      portal.level = details.level;
      portal.health = details.health;
      portal.resCount = details.resCount;
      portal.mission = details.hasMissionsStartingHere;
      portal.history = state.history;
      portal.isPlaceholder = false;
      selectedPortal = toSelectedPortal(portal);
      renderEntities(currentEntities);
    }
  }

  function resolvePendingPortalSelection(entities: IitcIrisRenderEntities): void {
    if (pendingPortalSelection) {
      const portal = resolveIitcPendingPortalSelection(pendingPortalSelection, entities.portals);
      if (portal) selectPortal(portal, false);
    }
  }

  return {getSelectedPortalGuid: () => selectedPortalGuid, getSelectedPortal: () => selectedPortal,
    hasPendingPortalSelection: () => pendingPortalSelection !== null, resolvePendingPortalSelection, applyPortalDetails,
    selectPortal, renderSelectedPortal, zoomSelectedPortalRange, showSelectedPortalLink, renderSelectedMapObject, selectMapObject, clearSelectedMapObject,
    findPortalByGuidOrLatLng, zoomToAndShowPortal, selectMissionWaypoint, clearPortalSelection};
}
