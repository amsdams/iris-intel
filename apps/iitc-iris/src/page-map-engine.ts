import {DEFAULT_MAP_ENGINE, isMapEngine, MAP_ENGINE_REQUEST, MAP_ENGINE_STATE, MAP_ENGINE_WEBGL_UNAVAILABLE,
  type MapEngine, type MapEngineSession} from './map/map-engine-session';
import {createPageCommBinding} from './comm/comm-map-binding';
import {readLocalStorage, writeLocalStorage} from './platform/storage';

const script = document.currentScript as HTMLScriptElement | null;
const assets = script?.src ? new URL('.', script.src).href : window.location.href;
const sessions = new Map<MapEngine, MapEngineSession>();
const loading = new Map<MapEngine, Promise<MapEngineSession>>();
const bindComm = createPageCommBinding();
const engineStorageKey = 'iitc-iris:map-engine';
let engine: MapEngine | undefined;
let requested: MapEngine | undefined;
let active: MapEngineSession | undefined;
let error = '';
let generation = 0;

window.__registerIrisMapEngine = (id, session): void => { sessions.set(id, session); };

function publish(): void {
  window.postMessage({type: MAP_ENGINE_STATE, engine, requested, error}, window.location.origin);
}

function load(id: MapEngine): Promise<MapEngineSession> {
  const known = sessions.get(id);
  if (known) return Promise.resolve(known);
  const pending = loading.get(id);
  if (pending) return pending;
  const promise = new Promise<MapEngineSession>((resolve, reject) => {
    const element = document.createElement('script');
    element.src = new URL(`${id}-runtime.js`, assets).href;
    const cleanup = (): void => {
      window.clearTimeout(timeout);
      element.remove();
      loading.delete(id);
    };
    const timeout = window.setTimeout(() => {
      cleanup();
      reject(new Error('The map engine took too long to load.'));
    }, 10000);
    element.addEventListener('load', () => {
      cleanup();
      const session = sessions.get(id);
      if (session) resolve(session);
      else reject(new Error('The map engine failed to register.'));
    }, {once: true});
    element.addEventListener('error', () => {
      cleanup();
      reject(new Error('The map engine could not load.'));
    }, {once: true});
    document.head.append(element);
  });
  loading.set(id, promise);
  return promise;
}

function waitForMapContainer(): Promise<void> {
  if (document.getElementById('iitc-iris-map')) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const cleanup = (): void => {
      window.clearTimeout(timeout);
      window.removeEventListener('IITC_IRIS_CONTAINER_READY', ready);
    };
    const ready = (): void => {
      if (!document.getElementById('iitc-iris-map')) return;
      cleanup();
      resolve();
    };
    const timeout = window.setTimeout(() => {
      cleanup();
      reject(new Error('The map container did not become ready.'));
    }, 10000);
    window.addEventListener('IITC_IRIS_CONTAINER_READY', ready);
  });
}

function failureMessage(failure: unknown): string {
  return failure instanceof Error ? failure.message : 'Map engine unavailable.';
}

function activate(id: MapEngine, next: MapEngineSession): void {
  const previous = active;
  const previousEngine = engine;
  const snapshot = previous?.snapshot();
  let starting = false;
  try {
    previous?.stop();
    starting = true;
    if (!next.start(snapshot, bindComm)) throw new Error('The map engine did not initialize.');
    active = next;
    engine = id;
  } catch (failure) {
    active = undefined;
    engine = undefined;
    let cleanupError = '';
    if (starting) {
      try { next.stop(); }
      catch { cleanupError = ' The failed engine could not finish cleanup.'; }
    }
    if (previous) {
      try {
        if (!previous.start(snapshot, bindComm)) throw new Error('The previous map engine did not initialize.', {cause: failure});
        active = previous;
        engine = previousEngine;
      } catch (recoveryFailure) {
        try { previous.stop(); } catch { /* The previous engine is still unavailable. */ }
        throw new Error(`${failureMessage(failure)}${cleanupError} The previous map engine could not recover.`,
          {cause: recoveryFailure});
      }
    }
    throw new Error(`${failureMessage(failure)}${cleanupError}`, {cause: failure});
  }
}

async function select(id: MapEngine, {notice = '', remember = false, restoring = false} = {}): Promise<void> {
  if (id === requested || (!requested && engine === id)) return;
  const attempt = ++generation;
  requested = id;
  error = notice;
  publish();
  try {
    const [next] = await Promise.all([load(id), waitForMapContainer()]);
    if (attempt !== generation) return;
    if (next !== active) activate(id, next);
    if (remember) writeLocalStorage(storage => storage?.setItem(engineStorageKey, id));
  } catch (failure) {
    if (attempt !== generation) return;
    error = failureMessage(failure);
    if (restoring && id !== DEFAULT_MAP_ENGINE) {
      requested = undefined;
      return select(DEFAULT_MAP_ENGINE, {notice: `${error} Switched to Leaflet Canvas.`, remember: true});
    }
  }
  if (attempt === generation) {
    requested = undefined;
    publish();
  }
}

window.addEventListener('message', (event: MessageEvent<{type?: unknown; engine?: unknown}>) => {
  if (event.source !== window) return;
  if (event.data?.type === MAP_ENGINE_WEBGL_UNAVAILABLE) {
    if (engine === 'maplibre' && !requested) {
      void select(DEFAULT_MAP_ENGINE, {notice: 'WebGL did not recover. Switched to Leaflet Canvas.', remember: true});
    }
    return;
  }
  if (event.data?.type !== MAP_ENGINE_REQUEST) return;
  const id = event.data.engine;
  if (isMapEngine(id)) void select(id, {remember: true});
  else publish();
});
const storedEngine = readLocalStorage(storage => storage?.getItem(engineStorageKey), () => null);
void select(isMapEngine(storedEngine) ? storedEngine : DEFAULT_MAP_ENGINE, {restoring: true});
