import {afterEach, expect, it, vi} from 'vitest';
import type {MapBackend, MapViewport, MapViewportEvents} from './map-backend';
import {createIitcIrisMapLifetime} from './map-runtime-lifetime';
import {createMapViewportSync} from './map-viewport-sync';
import {storeMapView, syncIntelMapCookies, syncUrlMapView} from './map-view';

vi.mock('./map-view', () => ({storeMapView: vi.fn(), syncIntelMapCookies: vi.fn(), syncUrlMapView: vi.fn()}));
afterEach(() => vi.unstubAllGlobals());

it('runs the shared viewport workflow and cleanup for a backend with no engine objects', () => {
  const viewport: MapViewport = {lat: 52, lng: 4, zoom: 16, bounds: {south: 51, west: 3, north: 53, east: 5}};
  let events: MapViewportEvents | undefined;
  const clearEvents = vi.fn(() => { events = undefined; });
  const disconnectRemoval = vi.fn();
  const remove = vi.fn();
  const backend: MapBackend = {
    getViewport: () => viewport, getZoom: () => viewport.zoom, setView: vi.fn(), panBy: vi.fn(), resize: vi.fn(),
    subscribeViewport(next): () => void { events = next; return clearEvents; },
    onRemove: () => disconnectRemoval, remove,
  };
  const requests = {mapMoveEnd: vi.fn(), getMoveRefreshDelayMs: vi.fn(() => 250), scheduleEntityRefresh: vi.fn()};
  const onMoved = vi.fn();
  const postMessage = vi.fn();
  vi.stubGlobal('window', {postMessage});
  const moveEnd = createMapViewportSync({getCamera: () => backend, requests, onMoved});
  const lifetime = createIitcIrisMapLifetime(backend, backend.subscribeViewport({
    onMoveStart: vi.fn(), onMoveEnd: moveEnd, onZoomEnd: vi.fn(),
  }));

  moveEnd(false);
  expect(requests.scheduleEntityRefresh).not.toHaveBeenCalled();
  events?.onMoveEnd();
  expect(requests.mapMoveEnd).toHaveBeenCalledTimes(2);
  expect(requests.scheduleEntityRefresh).toHaveBeenCalledExactlyOnceWith(250);
  expect(onMoved).toHaveBeenCalledTimes(2);
  expect(postMessage).toHaveBeenLastCalledWith({type: 'IITC_IRIS_MAP_MOVED', ...viewport}, '*');
  for (const publish of [storeMapView, syncIntelMapCookies, syncUrlMapView]) {
    expect(publish).toHaveBeenLastCalledWith({lat: 52, lng: 4, zoom: 16});
  }

  lifetime.dispose();
  expect(clearEvents).toHaveBeenCalledOnce();
  expect(disconnectRemoval).toHaveBeenCalledOnce();
  expect(remove).toHaveBeenCalledOnce();
});
