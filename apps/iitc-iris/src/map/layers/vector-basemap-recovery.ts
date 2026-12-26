import type {Map as VectorMap} from 'maplibre-gl';
import type {IitcIrisBaseLayerError} from '../../messages';

/** Give transient errors/context restoration time, but never leave a blank vector map indefinitely. */
export function watchVectorMap(renderer: VectorMap, fail: (error: IitcIrisBaseLayerError) => void): () => void {
  let timer: number | undefined;
  let lost = false;
  let error = false;
  const clear = (): void => { window.clearTimeout(timer); timer = undefined; };
  const arm = (reason: IitcIrisBaseLayerError, delay: number): void => {
    clear();
    if (!document.hidden) timer = window.setTimeout(() => fail(reason), delay);
  };
  const onError = (): void => { if (!error && !lost) { error = true; arm('load', 2000); } };
  const onIdle = (): void => { if (!lost) { error = false; clear(); } };
  const onLost = (): void => { lost = true; arm('webgl', 5000); };
  const onRestored = (): void => { lost = false; error = false; arm('webgl', 20_000); };
  const onVisibility = (): void => {
    if (document.hidden) { clear(); return; }
    try {
      renderer.resize();
      renderer.triggerRepaint();
      if (lost) arm('webgl', 5000);
      else if (error) arm('load', 2000);
      else if (!renderer.loaded()) arm('load', 20_000);
    } catch { fail('webgl'); }
  };
  renderer.on('error', onError);
  renderer.on('idle', onIdle);
  renderer.on('webglcontextlost', onLost);
  renderer.on('webglcontextrestored', onRestored);
  document.addEventListener('visibilitychange', onVisibility);
  arm('load', 20_000);
  return (): void => {
    clear();
    renderer.off('error', onError);
    renderer.off('idle', onIdle);
    renderer.off('webglcontextlost', onLost);
    renderer.off('webglcontextrestored', onRestored);
    document.removeEventListener('visibilitychange', onVisibility);
  };
}
