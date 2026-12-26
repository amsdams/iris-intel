import type {Layer, Map as LeafletMap, MaplibreGL} from 'leaflet';
import type {IitcIrisBaseLayerId, IitcIrisBaseLayerError} from '../../messages';
import {createBaseLayer} from './base-layers';
import {isRasterBasemap} from './base-layer-settings';
import {watchVectorMap} from './vector-basemap-recovery';

export interface BaseLayerStatus {
  baseLayerId: IitcIrisBaseLayerId;
  baseLayerRequestedId: IitcIrisBaseLayerId;
  baseLayerError?: IitcIrisBaseLayerError;
}

/** Own exactly one base layer and its recovery resources for this Leaflet map. */
export function createBaseLayerController(
  map: LeafletMap,
  assetBaseUrl: string,
  onStatus: (status: BaseLayerStatus) => void,
): {select: (id: IitcIrisBaseLayerId) => void; dispose: () => void} {
  let layer: Layer | undefined;
  let selected: IitcIrisBaseLayerId | undefined;
  let generation = 0;
  let disposed = false;
  let stopWatching: (() => void) | undefined;
  let failureTimer: number | undefined;

  const clear = (): void => {
    window.clearTimeout(failureTimer);
    failureTimer = undefined;
    stopWatching?.();
    stopWatching = undefined;
    if (layer) map.removeLayer(layer);
    layer = undefined;
  };
  const select = (id: IitcIrisBaseLayerId, recoveredFrom?: IitcIrisBaseLayerId, error?: IitcIrisBaseLayerError): void => {
    if (disposed || (layer && selected === id)) return;
    const owner = ++generation;
    clear();
    selected = id;
    const fail = (reason: IitcIrisBaseLayerError): void => {
      if (disposed || owner !== generation || id === 'osm' || failureTimer !== undefined) return;
      // Defer removal until Leaflet/MapLibre has finished its current add/event call.
      failureTimer = window.setTimeout(() => {
        failureTimer = undefined;
        if (!disposed && owner === generation) select('osm', id, reason);
      }, 0);
    };
    try {
      layer = createBaseLayer(id, assetBaseUrl);
      const current = layer;
      const onInitializationError = (): void => fail('webgl');
      current.on('baseerror', onInitializationError);
      stopWatching = (): void => { current.off('baseerror', onInitializationError); };
      current.addTo(map);
      if (!isRasterBasemap(id)) {
        const renderer = (current as MaplibreGL).getMaplibreMap();
        if (renderer) {
          const unwatch = watchVectorMap(renderer, fail);
          stopWatching = (): void => { current.off('baseerror', onInitializationError); unwatch(); };
        } else fail('webgl');
      }
      map.setMaxZoom(isRasterBasemap(id) ? 19 : 20);
      onStatus({baseLayerId: id, baseLayerRequestedId: recoveredFrom ?? id, baseLayerError: error});
    } catch {
      if (id !== 'osm') fail('load');
    }
  };
  return {
    select,
    dispose(): void {
      if (disposed) return;
      disposed = true;
      generation += 1;
      clear();
    },
  };
}
