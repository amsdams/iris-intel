import L, {type Layer as LeafletLayer, type Map as LeafletMap} from 'leaflet';
import type {IitcIrisRenderField, IitcIrisRenderLink, IitcIrisRenderPortal} from '../../messages';
import {getLayerPane, type IitcIrisMapLayers} from './map-layers';
import {createIitcGeodesicCircle, createIitcGeodesicPolygon, createIitcGeodesicPolyline} from './leaflet-geodesic';
import type {MapSelectionOverlay} from '../map-backend';
import {getPortalSelectionRadius, MAP_SELECTION_COLOR, PORTAL_SELECTION_STROKE} from '../map-selection-style';

interface LeafletSelectionOptions {
  getMap: () => LeafletMap | undefined;
  ensureLayers: () => IitcIrisMapLayers;
  getPortalRadius: (level: number | undefined, placeholder: boolean) => number;
  clearRenderedLayers: (layers: LeafletLayer[]) => void;
  addRenderedLayer: (layers: LeafletLayer[], layer: LeafletLayer) => void;
}

export function createLeafletSelectionOverlay({
  getMap, ensureLayers, getPortalRadius, clearRenderedLayers, addRenderedLayer,
}: LeafletSelectionOptions): MapSelectionOverlay {
  const toLatLng = (latE6: number, lngE6: number): [number, number] => [latE6 / 1e6, lngE6 / 1e6];

  function createSelectedPortalMarker(portal: IitcIrisRenderPortal): LeafletLayer {
    const radius = getPortalSelectionRadius(getPortalRadius(portal.level, portal.isPlaceholder));
    return L.circleMarker(toLatLng(portal.latE6, portal.lngE6), {
      radius,
      color: MAP_SELECTION_COLOR,
      fill: false,
      opacity: 1,
      pane: getLayerPane('selectedPortal'),
      weight: PORTAL_SELECTION_STROKE,
      interactive: false,
    });
  }

  function createSelectedLinkMarker(link: IitcIrisRenderLink): L.Polyline {
    return createIitcGeodesicPolyline([toLatLng(link.oLatE6, link.oLngE6), toLatLng(link.dLatE6, link.dLngE6)], {
      color: MAP_SELECTION_COLOR,
      opacity: 0.95,
      pane: getLayerPane('selectedMapObject'),
      weight: 5,
      interactive: false,
    });
  }

  function createSelectedFieldMarker(field: IitcIrisRenderField): LeafletLayer {
    return createIitcGeodesicPolygon(field.points.map((point) => toLatLng(point.latE6, point.lngE6)), {
      color: MAP_SELECTION_COLOR,
      fill: false,
      opacity: 0.95,
      pane: getLayerPane('selectedMapObject'),
      weight: 4,
      interactive: false,
    });
  }

  return {
    clearPortal(): void { clearRenderedLayers(ensureLayers().selectedPortal); },
    drawPortal(portal, linkRange): void {
      const layers = ensureLayers().selectedPortal;
      addRenderedLayer(layers, createSelectedPortalMarker(portal));
      const center = toLatLng(portal.latE6, portal.lngE6);
      const style = {pane: getLayerPane('selectedPortal'), fill: false, interactive: false};
      addRenderedLayer(layers, L.circle(center, {...style, radius: 40, color: 'orange', weight: 2,
        className: 'iitc-iris-portal-access-range'}));
      if (linkRange && linkRange.range > 0) addRenderedLayer(layers,
        createIitcGeodesicCircle(center, linkRange.range, {...style, color: 'red', weight: 3,
          dashArray: linkRange.isLinkable ? undefined : '10,10', className: 'iitc-iris-portal-link-range'}));
    },
    clearObject(): void { clearRenderedLayers(ensureLayers().selectedMapObject); },
    drawLink(link): void { addRenderedLayer(ensureLayers().selectedMapObject, createSelectedLinkMarker(link)); },
    drawField(field): void { addRenderedLayer(ensureLayers().selectedMapObject, createSelectedFieldMarker(field)); },
    fitPortalRange(portal, range): void {
      const map = getMap();
      if (!map) return;
      const circle = createIitcGeodesicCircle(toLatLng(portal.latE6, portal.lngE6), range);
      map.fitBounds(circle.getBounds(), {padding: [20, 20], maxZoom: 17});
    },
    previewLink(link): void {
      const map = getMap();
      if (!map) return;
      const marker = createSelectedLinkMarker(link);
      const layers = ensureLayers().selectedMapObject;
      clearRenderedLayers(layers);
      addRenderedLayer(layers, marker);
      map.fitBounds(marker.getBounds(), {padding: [24, 24], maxZoom: 17});
    },
  };
}
