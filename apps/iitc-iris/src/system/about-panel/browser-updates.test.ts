import {afterEach, describe, expect, it, vi} from 'vitest';
import {checkBrowserUpdates, getInstalledBrowserBuild} from './browser-updates';

afterEach(() => vi.unstubAllGlobals());
const commit = 'a'.repeat(40);
const api = 'https://api.github.com/repos/amsdams/iris-intel';
const snapshot = `${api}/releases/tags/iris-build-${commit}`;

function pointer(): Response {
  return Response.json({ref: 'refs/tags/latest', object: {type: 'commit', sha: commit}});
}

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
      .mockResolvedValueOnce(pointer()).mockResolvedValueOnce(published('0.6.1', 322))
      .mockResolvedValueOnce(pointer()).mockResolvedValueOnce(published('0.6.1', 321))
      .mockResolvedValueOnce(pointer()).mockResolvedValueOnce(published('0.6.1', 320));
    vi.stubGlobal('fetch', fetch);
    const signal = new AbortController().signal;
    const installed = {version: '0.6.1', build: 321};
    const update = await checkBrowserUpdates(signal, installed);
    expect(update.message).toContain('Browser update available');
    expect(update.releaseUrl).toBe(`https://github.com/amsdams/iris-intel/releases/tag/iris-build-${commit}`);
    expect((await checkBrowserUpdates(signal, installed)).message).toContain('You have the latest browser build');
    expect((await checkBrowserUpdates(signal, installed)).message).toContain('This installation is newer');
    expect(fetch).toHaveBeenCalledWith(snapshot,
      {credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal});
    expect(fetch.mock.calls.map(([url]) => url)).not.toContain(`${api}/releases/tags/latest`);
  });

  it('distinguishes older release metadata and unnumbered installations from current builds', async () => {
    vi.stubGlobal('fetch', vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(pointer()).mockResolvedValueOnce(new Response(null, {status: 404}))
      .mockResolvedValueOnce(Response.json({body: 'Release notes', assets: []}))
      .mockResolvedValueOnce(pointer()).mockResolvedValueOnce(published('0.6.1', 321))
      .mockResolvedValueOnce(pointer()).mockResolvedValueOnce(published('0.10.0', 1)));
    const signal = new AbortController().signal;
    expect((await checkBrowserUpdates(signal, {version: '0.6.1'})).message).toContain('no browser build information');
    expect((await checkBrowserUpdates(signal, {version: '0.6.1'})).message).toContain('no build number to compare');
    expect((await checkBrowserUpdates(signal, {version: '0.9.0'})).message).toContain('Browser update available');
  });

  it('fails closed for a malformed pointer or unavailable verified snapshot', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(Response.json({ref: 'refs/tags/latest', object: {type: 'commit', sha: 'not-a-sha'}}))
      .mockResolvedValueOnce(pointer()).mockResolvedValueOnce(new Response(null, {status: 503}))
      .mockResolvedValueOnce(pointer()).mockResolvedValueOnce(Response.json(null));
    vi.stubGlobal('fetch', fetch);
    const signal = new AbortController().signal;
    await expect(checkBrowserUpdates(signal)).rejects.toThrow('Invalid rolling release pointer');
    await expect(checkBrowserUpdates(signal)).rejects.toThrow('503');
    expect((await checkBrowserUpdates(signal)).message).toContain('no browser build information');
    expect(fetch).toHaveBeenCalledTimes(5);
  });
});
