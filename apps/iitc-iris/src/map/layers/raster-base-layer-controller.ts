import type {Map as LeafletMap, TileLayer} from 'leaflet';
import type {createBaseLayerController as createStandardController} from './base-layer-controller';
import {createRasterBaseLayer} from './raster-base-layer';

export const createBaseLayerController: typeof createStandardController = (map: LeafletMap, _assetBaseUrl, onStatus) => {
  let layer: TileLayer | undefined;
  let disposed = false;

  return {
    select(requestedId): void {
      if (disposed) return;
      if (!layer) {
        layer = createRasterBaseLayer('osm').addTo(map);
        map.setMaxZoom(19);
      }
      onStatus({baseLayerId: 'osm', baseLayerRequestedId: requestedId});
    },
    dispose(): void {
      disposed = true;
      layer?.remove();
      layer = undefined;
    },
  };
};
