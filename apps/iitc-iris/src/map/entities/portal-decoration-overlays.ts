import L, {type Layer as LeafletLayer, type Map as LeafletMap} from 'leaflet';
import type {IitcOrnamentVisibilitySettings} from '@iris/iitc-core';
import type {IitcIrisRenderPolicy, IitcIrisRenderPortal} from '../../messages';
import {getLayerPane, type IitcIrisEntityLayerIndex, type IitcIrisMapLayers} from '../leaflet/map-layers';
import {getPortalDecorations, loadOrnamentVisibilitySettings, type Decoration, type OrnamentDiagnostics} from './portal-decoration-specs';
import {createPortalImage, createPortalImageCanvas, type PortalImage} from './portal-image-canvas';
import {clearUnindexedLayers, type EntityLayerSync} from './entity-layer-sync';

export {createEmptyOrnamentDiagnostics, type OrnamentDiagnostics} from './portal-decoration-specs';

interface DecorationOverlayOptions {
  getMap: () => LeafletMap | undefined;
  defaultZoom: number;
  getPortalRadius: (level: number | undefined, isPlaceholder: boolean) => number;
  syncEntityLayers: EntityLayerSync['syncEntityLayers'];
  clearRenderedLayers: (layers: LeafletLayer[]) => void;
}
interface PortalDecorationOverlays {
  loadVisibility: () => IitcOrnamentVisibilitySettings;
  sync: (layers: IitcIrisMapLayers, portals: IitcIrisRenderPortal[], policy: IitcIrisRenderPolicy,
    visibility: IitcOrnamentVisibilitySettings, diagnostics: OrnamentDiagnostics) => void;
  clearUnindexed: (layers: IitcIrisMapLayers) => void;
  resetReferences: () => void;
}

/** Own decoration references/specifications; the image Canvas owns map resources and asynchronous loads. */
export function createPortalDecorationOverlays({getMap, defaultZoom, getPortalRadius,
  syncEntityLayers, clearRenderedLayers}: DecorationOverlayOptions): PortalDecorationOverlays {
  const toLatLng = (latE6: number, lngE6: number): [number, number] => [latE6 / 1e6, lngE6 / 1e6];

  const decorationIndexes: Record<'ornaments' | 'artifacts', IitcIrisEntityLayerIndex> = {
    ornaments: new Map(), artifacts: new Map(),
  };

  const previousDecorations: Record<'ornaments' | 'artifacts', Decoration[]> = {ornaments: [], artifacts: []};

  function syncDecorations(layers: IitcIrisMapLayers, key: 'ornaments' | 'artifacts', decorations: Decoration[]): void {
    syncEntityLayers(
      layers[key], decorationIndexes[key], previousDecorations[key], decorations,
      (a, b) => a.latE6 === b.latE6 && a.lngE6 === b.lngE6 && a.url === b.url && a.size === b.size &&
        a.anchorX === b.anchorX && a.anchorY === b.anchorY && a.opacity === b.opacity && a.zIndexOffset === b.zIndexOffset,
      (decoration) => {
        const map = getMap() as (LeafletMap & {__iitcIrisImageRenderers?: Partial<Record<typeof key, L.Canvas>>}) | undefined;
        if (!map) throw new Error('Cannot create portal decorations without a map');
        const renderers = map.__iitcIrisImageRenderers ??= {};
        const renderer = renderers[key] ??= createPortalImageCanvas(getLayerPane(key), `iitc-iris-${key}-canvas`);
        return createPortalImage(toLatLng(decoration.latE6, decoration.lngE6), decoration, renderer);
      },
    );
    for (const decoration of decorations) {
      for (const layer of decorationIndexes[key].get(decoration.guid) ?? []) {
        const imageLayer = layer as L.CircleMarker & {options: L.CircleMarkerOptions & {portalImage: PortalImage}};
        if (imageLayer.options.portalImage.order === decoration.order) continue;
        imageLayer.options.portalImage.order = decoration.order;
        imageLayer.redraw();
      }
    }
    previousDecorations[key] = decorations;
  }

  function sync(layers: IitcIrisMapLayers, portals: IitcIrisRenderPortal[], renderPolicy: IitcIrisRenderPolicy,
    ornamentVisibility: IitcOrnamentVisibilitySettings, ornamentDiagnostics: OrnamentDiagnostics): void {
    const {artifacts, ornaments} = getPortalDecorations(portals, renderPolicy, getMap()?.getZoom() ?? defaultZoom,
      getPortalRadius, ornamentVisibility, ornamentDiagnostics);
    syncDecorations(layers, 'artifacts', artifacts);
    syncDecorations(layers, 'ornaments', ornaments);
  }

  return {
    loadVisibility: loadOrnamentVisibilitySettings,
    sync,
    clearUnindexed: (layers): void => {
      for (const key of ['ornaments', 'artifacts'] as const) clearUnindexedLayers(layers[key], [decorationIndexes[key]], clearRenderedLayers);
    },
    // Reset only references, including during map replacement. Removal remains explicitly ordered by the caller.
    resetReferences: (): void => {
      decorationIndexes.ornaments.clear();
      decorationIndexes.artifacts.clear();
      previousDecorations.ornaments = [];
      previousDecorations.artifacts = [];
    },
  };
}
