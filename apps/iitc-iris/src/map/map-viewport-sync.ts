import {IITC_IRIS_MESSAGES, type IitcIrisMessage} from '../messages';
import type {MapBackend} from './map-backend';
import type {createMapRequest} from './map-request';
import {storeMapView, syncIntelMapCookies, syncUrlMapView} from './map-view';

/** Publish a settled viewport from any engine before scheduling the shared Intel refresh. */
export function createMapViewportSync({getCamera, requests, onMoved}: {
  getCamera: () => Pick<MapBackend, 'getViewport'> | undefined;
  requests: Pick<ReturnType<typeof createMapRequest>, 'mapMoveEnd' | 'getMoveRefreshDelayMs' | 'scheduleEntityRefresh'>;
  onMoved: () => void;
}): (refresh?: boolean) => void {
  return (refresh = true): void => {
    const camera = getCamera();
    if (!camera) return;
    requests.mapMoveEnd();
    const {bounds, ...view} = camera.getViewport();
    storeMapView(view);
    syncIntelMapCookies(view);
    syncUrlMapView(view);
    window.postMessage({type: IITC_IRIS_MESSAGES.mapMoved, ...view, bounds} satisfies IitcIrisMessage, '*');
    if (refresh) requests.scheduleEntityRefresh(requests.getMoveRefreshDelayMs());
    onMoved();
  };
}
