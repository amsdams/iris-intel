import {h} from 'preact';
import {useEffect, useRef, useState} from 'preact/hooks';
import {ANDROID_ASSET_BASE, isAndroidHost} from '../../platform/assets';
import {ActionButton} from '../../ui/action-button';
import {Section} from '../../ui/section';
import {checkBrowserUpdates, getInstalledBrowserBuild, type BrowserUpdateResult} from './browser-updates';

export function UpdateControls(): h.JSX.Element {
  const android = isAndroidHost();
  const [result, setResult] = useState<BrowserUpdateResult>({message: ''});
  const [checking, setChecking] = useState(false);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => (): void => {
    const request = pending.current;
    pending.current = null;
    request?.abort();
  }, []);

  async function check(): Promise<void> {
    if (pending.current) return;
    const request = new AbortController();
    pending.current = request;
    const timeout = window.setTimeout(() => request.abort(), 10_000);
    setChecking(true);
    setResult({message: 'Checking for updates…'});
    try {
      const update = await checkBrowserUpdates(request.signal);
      if (pending.current === request) setResult(update);
    } catch {
      if (pending.current === request) setResult({message: 'Could not check for updates. Try again or open Releases.'});
    } finally {
      window.clearTimeout(timeout);
      if (pending.current === request) {
        pending.current = null;
        setChecking(false);
      }
    }
  }

  const androidVersion = android
    ? document.querySelector<HTMLMetaElement>('meta[name="iitc-iris-asset-base"]')?.dataset.irisAndroidVersion
    : undefined;
  const {version, build} = getInstalledBrowserBuild();
  return <Section titleHeading="Updates">
    <p>{android ? 'Android version' : 'Extension version'} {androidVersion ?? version}
      {!android && build !== undefined && ` (build ${build})`}</p>
    {android
      ? <a href={`${ANDROID_ASSET_BASE}check-for-updates`}>Check for updates</a>
      : <ActionButton onClick={() => {void check();}} disabled={checking}>Check for updates</ActionButton>}
    {!android && <div role="status">{result.message}{result.releaseUrl && <> <a href={result.releaseUrl}
      target="_blank" rel="noopener noreferrer">Open release</a></>}</div>}
  </Section>;
}
