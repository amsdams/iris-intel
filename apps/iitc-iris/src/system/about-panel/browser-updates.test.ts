import {afterEach, describe, expect, it, vi} from 'vitest';
import {checkBrowserUpdates, getInstalledBrowserBuild} from './browser-updates';

afterEach(() => vi.unstubAllGlobals());

function published(version: string, build: number): Response {
  return Response.json({body: `<!-- iris-browser-build: ${version} ${build} -->\nRelease notes`, assets: [
    {name: 'iitc-iris-chrome.zip', state: 'uploaded'}, {name: 'iitc-iris-firefox.xpi', state: 'uploaded'},
  ]});
}

describe('browser updates', () => {
  it('reads a packaged build number from the installed manifest', () => {
    vi.stubGlobal('chrome', {runtime: {getManifest: () => ({version: '0.6.1', version_name: '0.6.1 (build 321)'})}});
    expect(getInstalledBrowserBuild()).toEqual({version: '0.6.1', build: 321});
  });

  it('checks rolling builds of the same version with public requests on demand', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(published('0.6.1', 322))
      .mockResolvedValueOnce(published('0.6.1', 321))
      .mockResolvedValueOnce(published('0.6.1', 320));
    vi.stubGlobal('fetch', fetch);
    const signal = new AbortController().signal;
    const installed = {version: '0.6.1', build: 321};
    await expect(checkBrowserUpdates(signal, installed)).resolves.toContain('Browser update available');
    await expect(checkBrowserUpdates(signal, installed)).resolves.toContain('You have the latest browser build');
    await expect(checkBrowserUpdates(signal, installed)).resolves.toContain('This installation is newer');
    expect(fetch).toHaveBeenCalledWith('https://api.github.com/repos/amsdams/iris-intel/releases/tags/latest',
      {credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal});
  });

  it('distinguishes older release metadata and unnumbered installations from current builds', async () => {
    vi.stubGlobal('fetch', vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(Response.json({body: 'Release notes', assets: []}))
      .mockResolvedValueOnce(published('0.6.1', 321))
      .mockResolvedValueOnce(published('0.10.0', 1)));
    const signal = new AbortController().signal;
    await expect(checkBrowserUpdates(signal, {version: '0.6.1'})).resolves.toContain('no browser build information');
    await expect(checkBrowserUpdates(signal, {version: '0.6.1'})).resolves.toContain('no build number to compare');
    await expect(checkBrowserUpdates(signal, {version: '0.9.0'})).resolves.toContain('Browser update available');
  });
});
