import {h} from 'preact';
import {useEffect, useState} from 'preact/hooks';
import {DEFAULT_MAP_ENGINE, isMapEngine, MAP_ENGINES, MAP_ENGINE_REQUEST, MAP_ENGINE_STATE, type MapEngine} from '../../map/map-engine-session';
import {Section} from '../../ui/section';

interface EngineStatus {
  engine?: MapEngine;
  requested?: MapEngine;
  error?: string;
}

/** Shown only when the comparison entry point announces itself. */
export function MapEngineSelector(): h.JSX.Element | null {
  const [status, setStatus] = useState<EngineStatus>();
  useEffect(() => {
    const receive = (event: MessageEvent<{type?: unknown; engine?: unknown; requested?: unknown; error?: unknown}>): void => {
      if (event.source !== window || event.data?.type !== MAP_ENGINE_STATE) return;
      const {engine, requested, error} = event.data;
      setStatus({
        engine: isMapEngine(engine) ? engine : undefined,
        requested: isMapEngine(requested) ? requested : undefined,
        error: typeof error === 'string' ? error : undefined,
      });
    };
    window.addEventListener('message', receive);
    window.postMessage({type: MAP_ENGINE_REQUEST}, window.location.origin);
    return (): void => window.removeEventListener('message', receive);
  }, []);
  if (!status) return null;

  return <Section titleHeading="Map engine">
    <select aria-label="Map engine" className="iitc-iris-control iitc-iris-input-surface"
      value={status.requested ?? status.engine ?? DEFAULT_MAP_ENGINE}
      onChange={event => window.postMessage({type: MAP_ENGINE_REQUEST, engine: event.currentTarget.value}, window.location.origin)}>
      {Object.entries(MAP_ENGINES).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
    </select>
    {status.requested && <p role="status">Loading map engine…</p>}
    {status.error && <p role="alert">{status.error}</p>}
  </Section>;
}
