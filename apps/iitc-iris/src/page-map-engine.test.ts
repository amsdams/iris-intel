import {afterEach, expect, it, vi, type Mock} from 'vitest';
import {MAP_ENGINE_REQUEST, MAP_ENGINE_STATE, type MapEngine, type MapEngineSession, type MapEngineSnapshot} from './map/map-engine-session';

afterEach(() => vi.unstubAllGlobals());

type MockSession = {[Method in keyof MapEngineSession]: Mock<MapEngineSession[Method]>};

async function launchComparison(containerAvailable = true, preferred?: MapEngine): Promise<{
  finishLoad: (id: MapEngine, session: MapEngineSession) => void;
  request: (engine: MapEngine) => void;
  runtime: () => MockSession;
  showContainer: () => void;
  expectSettled: (engine: MapEngine | undefined, error?: string) => Promise<void>;
  getSavedEngine: () => string | undefined;
}> {
  vi.resetModules();
  const scripts = new Map<string, EventTarget>();
  const messages = new EventTarget();
  const engineKey = 'iitc-iris:map-engine';
  const storage = new Map<string, string>(preferred ? [[engineKey, preferred]] : []);
  const browser = {
    location: new URL('https://intel.ingress.com/'),
    postMessage: vi.fn(),
    addEventListener: messages.addEventListener.bind(messages),
    __registerIrisMapEngine: undefined as Window['__registerIrisMapEngine'],
    removeEventListener: messages.removeEventListener.bind(messages),
    localStorage: {getItem: (key: string): string | null => storage.get(key) ?? null,
      setItem: (key: string, value: string): void => { storage.set(key, value); }},
    setTimeout, clearTimeout,
  };
  vi.stubGlobal('window', browser);
  vi.stubGlobal('document', {
    currentScript: {src: 'https://intel.ingress.com/assets/map-engine.js'},
    getElementById: () => containerAvailable ? {} : null,
    createElement: () => Object.assign(new EventTarget(), {src: '', remove: vi.fn()}),
    head: {append: (element: EventTarget & {src: string}) => scripts.set(element.src, element)},
  });
  await import('./page-map-engine');
  function finishLoad(id: MapEngine, session: MapEngineSession): void {
    browser.__registerIrisMapEngine?.(id, session);
    const script = scripts.get(`https://intel.ingress.com/assets/${id}-runtime.js`);
    expect(script).toBeDefined();
    script?.dispatchEvent(new Event('load'));
  }
  function request(engine: MapEngine): void {
    const event = new Event('message');
    Object.assign(event, {source: browser, data: {type: MAP_ENGINE_REQUEST, engine}});
    messages.dispatchEvent(event);
  }
  function runtime(): MockSession {
    return {
      start: vi.fn<MapEngineSession['start']>().mockReturnValue(true),
      stop: vi.fn(),
      snapshot: vi.fn(() => ({})),
    };
  }
  async function expectSettled(engine: MapEngine | undefined, error = ''): Promise<void> {
    await vi.waitFor(() => expect(browser.postMessage).toHaveBeenLastCalledWith(
      {type: MAP_ENGINE_STATE, engine, requested: undefined, error}, browser.location.origin));
  }
  function showContainer(): void {
    containerAvailable = true;
    messages.dispatchEvent(new Event('IITC_IRIS_CONTAINER_READY'));
  }
  return {finishLoad, request, runtime, showContainer, expectSettled, getSavedEngine: () => storage.get(engineKey)};
}

it('keeps Leaflet active when a pending MapLibre load completes after a switch back', async () => {
  const {finishLoad, request, runtime, expectSettled, getSavedEngine} = await launchComparison();
  const leaflet = runtime();
  const maplibre = runtime();
  finishLoad('leaflet', leaflet);
  await expectSettled('leaflet');

  request('maplibre');
  request('leaflet');
  finishLoad('maplibre', maplibre);
  await expectSettled('leaflet');
  expect(leaflet.start).toHaveBeenCalledTimes(1);
  expect(leaflet.stop).toHaveBeenCalledTimes(0);
  expect(maplibre.start).toHaveBeenCalledTimes(0);
  expect(getSavedEngine()).toBe('leaflet');

  request('maplibre');
  await expectSettled('maplibre');
  expect(maplibre.start).toHaveBeenCalledTimes(1);
  expect(getSavedEngine()).toBe('maplibre');
  expect(leaflet.stop).toHaveBeenCalledTimes(1);
});

it('starts in the saved renderer and falls back to Leaflet if it cannot initialize', async () => {
  const {finishLoad, runtime, expectSettled, getSavedEngine} = await launchComparison(true, 'maplibre');
  const maplibre = runtime();
  maplibre.start.mockReturnValue(false);
  finishLoad('maplibre', maplibre);
  await vi.waitFor(() => expect(maplibre.stop).toHaveBeenCalled());
  finishLoad('leaflet', runtime());
  await expectSettled('leaflet', 'The map engine did not initialize. Switched to Leaflet Canvas.');
  expect(getSavedEngine()).toBe('leaflet');
});

it('restores the previous runtime using the same snapshot when activation fails', async () => {
  const {finishLoad, request, runtime, expectSettled} = await launchComparison();
  const snapshot: MapEngineSnapshot = {view: {lat: 52.37, lng: 4.89, zoom: 16},
    entities: {generation: 83, portals: [], links: [], fields: []}, userLocation: {lat: 52.37, lng: 4.89, accuracy: 15}};
  const leaflet = runtime();
  const maplibre = runtime();
  maplibre.start.mockReturnValueOnce(false);
  finishLoad('leaflet', leaflet);
  await expectSettled('leaflet');

  request('maplibre');
  leaflet.snapshot.mockReturnValue(snapshot);
  finishLoad('maplibre', maplibre);
  await expectSettled('leaflet', 'The map engine did not initialize.');
  expect(leaflet.stop).toHaveBeenCalledTimes(1);
  expect(maplibre.start.mock.calls[0]?.[0]).toBe(snapshot);
  expect(maplibre.stop).toHaveBeenCalledTimes(1);
  expect(leaflet.start.mock.calls[1]?.[0]).toBe(snapshot);
  expect(leaflet.start.mock.calls[1]?.[1]).toBe(maplibre.start.mock.calls[0]?.[1]);
});

it('waits for the container and uses the engine readiness result', async () => {
  const {finishLoad, runtime, showContainer, expectSettled} = await launchComparison(false);
  const leaflet = runtime();
  finishLoad('leaflet', leaflet);
  await Promise.resolve();
  expect(leaflet.start).not.toHaveBeenCalled();
  showContainer();
  await expectSettled('leaflet');
});

it('restarts the previous engine if its teardown throws', async () => {
  const {finishLoad, request, runtime, expectSettled} = await launchComparison();
  const leaflet = runtime();
  const maplibre = runtime();
  leaflet.stop.mockImplementationOnce(() => { throw new Error('Teardown failed.'); });
  finishLoad('leaflet', leaflet);
  await expectSettled('leaflet');
  request('maplibre');
  finishLoad('maplibre', maplibre);
  await expectSettled('leaflet', 'Teardown failed.');
  expect(maplibre.start).not.toHaveBeenCalled();
  expect(leaflet.start).toHaveBeenCalledTimes(2);
});

it('publishes no active engine if both activation and rollback fail', async () => {
  const {finishLoad, request, runtime, expectSettled} = await launchComparison();
  const leaflet = runtime();
  const maplibre = runtime();
  maplibre.start.mockReturnValue(false);
  finishLoad('leaflet', leaflet);
  await expectSettled('leaflet');
  leaflet.start.mockReturnValueOnce(false);
  request('maplibre');
  finishLoad('maplibre', maplibre);
  await expectSettled(undefined, 'The map engine did not initialize. The previous map engine could not recover.');
});

it('still restarts the previous engine when failed activation also throws during cleanup', async () => {
  const {finishLoad, request, runtime, expectSettled} = await launchComparison();
  const leaflet = runtime();
  const maplibre = runtime();
  maplibre.start.mockImplementationOnce(() => { throw new Error('Activation failed.'); });
  maplibre.stop.mockImplementationOnce(() => { throw new Error('Cleanup failed.'); });
  finishLoad('leaflet', leaflet);
  await expectSettled('leaflet');
  request('maplibre');
  finishLoad('maplibre', maplibre);
  await expectSettled('leaflet', 'Activation failed. The failed engine could not finish cleanup.');
  expect(leaflet.start).toHaveBeenCalledTimes(2);
});
