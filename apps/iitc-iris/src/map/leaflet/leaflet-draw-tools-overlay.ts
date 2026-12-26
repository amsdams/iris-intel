import L, {type Layer as LeafletLayer, type Map as LeafletMap} from 'leaflet';
import {type IitcDrawToolsMarker, type IitcDrawToolsPolyline} from '@iris/iitc-core';
import type {IitcIrisRenderLink} from '../../messages';
import {createIitcGeodesicPolyline} from './leaflet-geodesic';
import type {DrawToolsMap, DrawToolsOverlay} from '../map-backend';

import {DRAW_TOOLS_LINE_WEIGHT, DRAW_TOOLS_LINE_OPACITY, DRAW_TOOLS_CROSSING_COLOR, DRAW_TOOLS_HIGHLIGHT_COLOR,
  drawToolsMarkerSvg, getDrawToolsRenderColor} from '../draw-tools/draw-tools-style';

export function getLeafletDrawToolsMap(map: LeafletMap): DrawToolsMap {
  let bounds: L.LatLngBounds | undefined;
  return {
    contains: ({lat, lng}) => (bounds ??= map.getBounds()).contains([lat, lng]),
    project: ({lat, lng}) => map.project([lat, lng]),
    unproject: ({x, y}) => map.unproject([x, y]),
    distance: (a, b) => map.distance([a.lat, a.lng], [b.lat, b.lng]),
  };
}

export function createLeafletDrawToolsOverlay(
  pane: string,
  clear: () => void,
  addLayer: (layer: LeafletLayer) => void,
): DrawToolsOverlay {
  const toLatLng = (latE6: number, lngE6: number): [number, number] => [latE6 / 1e6, lngE6 / 1e6];

  function createIitcDrawToolsMarkerIcon(color: string | undefined): L.DivIcon {
    return L.divIcon({
      className: 'iitc-iris-draw-tools-marker',
      html: drawToolsMarkerSvg(color),
      iconSize: [25, 41],
      iconAnchor: [12, 41],
    });
  }

  function createIitcDrawToolsPolyline(item: IitcDrawToolsPolyline): LeafletLayer {
    return createIitcGeodesicPolyline(item.latLngs.map((latLng) => [latLng.lat, latLng.lng]), {
      pane,
      color: getDrawToolsRenderColor(item.color),
      weight: DRAW_TOOLS_LINE_WEIGHT,
      opacity: DRAW_TOOLS_LINE_OPACITY,
      fill: false,
      interactive: false,
    });
  }

  function createHighlightedIitcDrawToolsPolyline(item: IitcDrawToolsPolyline): LeafletLayer {
    return createIitcGeodesicPolyline(item.latLngs.map((latLng) => [latLng.lat, latLng.lng]), {
      pane,
      color: DRAW_TOOLS_HIGHLIGHT_COLOR,
      weight: DRAW_TOOLS_LINE_WEIGHT + 5,
      opacity: 0.95,
      fill: false,
      interactive: false,
    });
  }

  function createIitcDrawToolsCrossingLink(link: IitcIrisRenderLink): LeafletLayer {
    return createIitcGeodesicPolyline([toLatLng(link.oLatE6, link.oLngE6), toLatLng(link.dLatE6, link.dLngE6)], {
      pane,
      color: DRAW_TOOLS_CROSSING_COLOR,
      opacity: 0.95,
      weight: 4,
      dashArray: '4,4',
      interactive: false,
    });
  }

  function createIitcDrawToolsMarker(item: IitcDrawToolsMarker): LeafletLayer {
    return L.marker([item.latLng.lat, item.latLng.lng], {
      pane,
      icon: createIitcDrawToolsMarkerIcon(item.color),
      interactive: false,
      keyboard: false,
      zIndexOffset: 2000,
    });
  }

  function createHighlightedIitcDrawToolsMarker(item: IitcDrawToolsMarker): LeafletLayer {
    return L.circleMarker([item.latLng.lat, item.latLng.lng], {
      pane,
      radius: 16,
      color: DRAW_TOOLS_HIGHLIGHT_COLOR,
      weight: 3,
      opacity: 0.95,
      fill: false,
      interactive: false,
    });
  }

  return {
    clear,
    drawLine: (item) => addLayer(createIitcDrawToolsPolyline(item)),
    drawMarker: (item) => addLayer(createIitcDrawToolsMarker(item)),
    drawCrossing: (link) => addLayer(createIitcDrawToolsCrossingLink(link)),
    highlightLine: (item) => addLayer(createHighlightedIitcDrawToolsPolyline(item)),
    highlightMarker: (item) => addLayer(createHighlightedIitcDrawToolsMarker(item)),
  };
}
