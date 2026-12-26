import type {Layer, Map as LeafletMap} from 'leaflet';
import {MaplibreGL} from '@maplibre/maplibre-gl-leaflet';
import {setWorkerUrl} from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import type {IitcIrisBaseLayerId} from '../../messages';
import {createRasterBaseLayer} from './raster-base-layer';
import {isRasterBasemap, openFreeMapStyle, OPENFREEMAP_ATTRIBUTION} from './base-layer-settings';

// The binding assumes WebGL initialization succeeded in onRemove. Keep a failed
// initialization removable through Leaflet's normal lifecycle, without private fields.
class OpenFreeMapLayer extends MaplibreGL {
  override onAdd(map: LeafletMap): this {
    try { super.onAdd(map); }
    catch { this.fire('baseerror'); }
    return this;
  }

  override onRemove(map: LeafletMap): this {
    if (this.getMaplibreMap()) super.onRemove(map);
    else this.getContainer()?.remove();
    return this;
  }
}

export function createBaseLayer(id: IitcIrisBaseLayerId, assetBaseUrl: string): Layer {
  if (isRasterBasemap(id)) return createRasterBaseLayer(id);

  // A standalone classic worker also works when the page runtime comes from an extension origin.
  setWorkerUrl(new URL(workerUrl, assetBaseUrl || window.location.href).href);
  return new OpenFreeMapLayer({
    style: openFreeMapStyle(id),
    interactive: false,
    attributionControl: {
      customAttribution: OPENFREEMAP_ATTRIBUTION,
    },
  });
}
