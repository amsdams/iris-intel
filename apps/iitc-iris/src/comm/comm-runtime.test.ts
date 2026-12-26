import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {createCommRuntime, normalizeCommTab} from './comm-runtime';
import {createPageCommBinding} from './comm-map-binding';
import type {MapViewport} from '../map/map-backend';
import type {IitcIrisRequestDiagnostics} from '../messages';

type Options = Parameters<typeof createCommRuntime>[0];
function viewport(bounds: MapViewport['bounds'] = {south: 51, west: 3, north: 53, east: 5}): MapViewport {
  return {lat: 52, lng: 4, zoom: 16, bounds};
}
function message(guid = 'new', time = 2000): unknown[] {
  return [guid, time, {plext: {text: guid, categories: 1, team: 'RESISTANCE', plextType: 'SYSTEM_BROADCAST',
    markup: [['PLAYER', {plain: 'Agent', team: 'RESISTANCE'}], ['TEXT', {plain: ' captured '}],
      ['PORTAL', {name: 'Portal', address: 'Street', latE6: 52000000, lngE6: 4000000}]]}}];
}
function reply(body: unknown, status = 200): {response: Response; text: string} {
  const response = Response.json(body, {status});
  return {response, text: JSON.stringify(body)};
}

describe('COMM runtime ownership', () => {
  let options: Options;
  let fetchText: ReturnType<typeof vi.fn<Options['fetchIitcEndpointText']>>;
  let runtime: ReturnType<typeof createCommRuntime>;
  let lifetime: AbortController;
  let params: {CURRENT_VERSION: string};
  let stored: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    vi.useFakeTimers();
    lifetime = new AbortController();
    params = {CURRENT_VERSION: 'version'};
    stored = vi.fn().mockReturnValue('faction');
    vi.stubGlobal('window', {postMessage: vi.fn(), localStorage: {getItem: stored}, niantic_params: params});
    vi.stubGlobal('document', {cookie: 'csrftoken=token', querySelectorAll: () => []});
    fetchText = vi.fn<Options['fetchIitcEndpointText']>().mockImplementation(async (endpoint) =>
      reply({result: endpoint === 'sendPlext' ? true : [message()]}));
    options = {getViewport: (): MapViewport => viewport(),
      getLifetime: (): ReturnType<Options['getLifetime']> => ({signal: lifetime.signal,
        schedule: (callback, delay) => Number(setTimeout(callback, delay)), cancelScheduled: timer => clearTimeout(timer)}),
      fetchIitcEndpointText: fetchText, getIitcRequestDiagnostics: (): IitcIrisRequestDiagnostics => ({}) as IitcIrisRequestDiagnostics,
      onPublicMessages: vi.fn()};
    runtime = createCommRuntime(options);
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it('retains the stored tab and tolerates unavailable storage', () => {
    expect(runtime.getState()).toMatchObject({status: 'idle', tab: 'faction'});
    expect(stored).toHaveBeenCalledWith('iitc-chat-tab');
    stored.mockImplementation(() => {throw new Error('blocked');});
    expect(createCommRuntime(options).getState().tab).toBe('all');
    expect(normalizeCommTab('invalid')).toBe('all');
    expect(normalizeCommTab('alerts')).toBe('alerts');
  });

  it('does not postpone tracker polling while the user repeatedly loads faction history', async () => {
    options.isPublicChannelInterested = (): boolean => true;
    runtime = createCommRuntime(options);
    await runtime.refreshComm('faction');
    for (let index = 0; index < 4; index += 1) {
      await vi.advanceTimersByTimeAsync(30_000);
      await runtime.refreshComm('faction', true);
    }
    const publicRequests = fetchText.mock.calls.filter(([, init]) => (JSON.parse(String(init.body)) as {tab: string}).tab === 'all');
    expect(publicRequests).toHaveLength(3);
  });

  it('reports malformed responses without losing loaded messages or advancing their cursor', async () => {
    await runtime.refreshComm('all');
    fetchText.mockResolvedValueOnce(reply({unexpected: true}));
    await runtime.refreshComm('all');
    expect(runtime.getState()).toMatchObject({status: 'error', messages: 1, newestTimestamp: 2000, error: 'getPlexts returned malformed messages'});
    expect(options.onPublicMessages).toHaveBeenCalledOnce();
    fetchText.mockResolvedValueOnce(reply({result: []}));
    await runtime.refreshComm('all');
    expect(JSON.parse(String(fetchText.mock.lastCall?.[1].body)) as unknown).toMatchObject({minTimestampMs: 2000});
    expect(runtime.getState()).toMatchObject({status: 'ready', messages: 1});
    expect(options.onPublicMessages).toHaveBeenLastCalledWith([]);
  });

  it('retains failed send metadata in its channel across polling and channel switches', async () => {
    fetchText.mockResolvedValueOnce(reply({error: 'offline'}));
    await runtime.sendComm('all', 'recover me');
    await runtime.refreshComm('faction');
    expect(runtime.getState().sendText).toBeUndefined();
    await runtime.refreshComm('all');
    expect(runtime.getState()).toMatchObject({sendStatus: 'error', sendText: 'recover me', sendError: 'offline'});
  });

  it('derives portal activity only from the raw public buffer, independently of faction chat', async () => {
    await runtime.refreshComm('faction');
    expect(runtime.getPortalActivity({guid: 'p', latE6: 52000000, lngE6: 4000000}).recent).toEqual([]);
    await runtime.refreshComm('all');
    expect(runtime.getPortalActivity({guid: 'p', latE6: 52000000, lngE6: 4000000})).toMatchObject({total: 1, recent: [{id: 'new'}]});
    expect(runtime.getPortalActivity({guid: 'p', latE6: 53000000, lngE6: 5000000}).recent).toEqual([]);
  });

  it('bounds portal activity to the latest 100 public system events and clears it after changing areas', async () => {
    const getViewport = vi.fn(options.getViewport);
    runtime = createCommRuntime({...options, getViewport});
    const rows = Array.from({length: 105}, (_, index) => message(`event-${index}`, 1000 + index)).reverse();
    const privateRow = message('secure', 3000);
    (privateRow[2] as {plext: {categories: number}}).plext.categories = 3;
    const chatRow = message('chat', 4000);
    (chatRow[2] as {plext: {plextType: string}}).plext.plextType = 'PLAYER_GENERATED';
    fetchText.mockResolvedValueOnce(reply({result: [chatRow, privateRow, ...rows]}));
    await runtime.refreshComm('all');
    const portal = {guid: 'p', latE6: 52000000, lngE6: 4000000};
    const activity = runtime.getPortalActivity(portal);
    expect(activity.total).toBe(105);
    expect(activity.recent).toHaveLength(100);
    expect(activity.recent[0].id).toBe('event-5');
    expect(activity.recent[99].id).toBe('event-104');
    getViewport.mockReturnValue(viewport({south: 50, west: 2, north: 54, east: 6}));
    runtime.mapMoved();
    expect(runtime.getPortalActivity(portal)).toEqual({total: 0, recent: []});
  });

  it('uses authenticated channel requests and preserves portal/player previews', async () => {
    await runtime.refreshComm('all');
    const [endpoint, init, group] = fetchText.mock.calls[0];
    expect({endpoint, group, method: init.method, credentials: init.credentials, headers: init.headers}).toMatchObject({
      endpoint: 'getPlexts', group: 'comm-all', method: 'POST', credentials: 'include', headers: {'X-CSRFToken': 'token'}});
    expect(JSON.parse(String(init.body)) as unknown).toMatchObject({v: 'version', tab: 'all', minLatE6: 51000000,
      maxLngE6: 5000000, minTimestampMs: -1, maxTimestampMs: -1});
    expect(runtime.getState()).toMatchObject({status: 'ready', tab: 'all', messages: 1,
      recent: [{id: 'new', player: 'Agent', players: ['Agent'], portals: [{name: 'Portal', address: 'Street'}]}]});
    expect(options.onPublicMessages).toHaveBeenCalledOnce();
  });

  it('uses one public request for the panel and tracker and publishes its buffer', async () => {
    options.isPublicChannelInterested = (): boolean => true;
    runtime = createCommRuntime(options);
    runtime.scheduleRefresh(0);
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchText).toHaveBeenCalledOnce();
    expect(runtime.getState().messages).toBe(0); // The stored panel tab is faction.
    await runtime.refreshComm('all');
    expect(runtime.getState().messages).toBe(1);
    expect(JSON.parse(String(fetchText.mock.calls[1][1].body)) as unknown).toMatchObject({
      tab: 'all', minTimestampMs: 2000, plextContinuationGuid: 'new', ascendingTimestampOrder: true});
  });

  it('requests older history using the existing oldest timestamp and preserves deduplication', async () => {
    await runtime.refreshComm('all');
    fetchText.mockResolvedValueOnce(reply({result: [message(), message('old', 1000)]}));
    await runtime.refreshComm('all', true);
    expect(JSON.parse(String(fetchText.mock.calls[1][1].body)) as unknown).toMatchObject({
      maxTimestampMs: 2000, plextContinuationGuid: 'new'});
    expect(runtime.getState()).toMatchObject({messages: 2, requestOlder: true, oldMessagesWereAdded: true});
  });

  it('publishes background public updates and polls faction alongside an interested tracker', async () => {
    let interested = true;
    options.isPublicChannelInterested = (): boolean => interested;
    runtime = createCommRuntime(options);
    await runtime.refreshComm('all');
    fetchText.mockResolvedValue(reply({result: [message('later', 3000)]}));
    await vi.advanceTimersByTimeAsync(40_000);
    expect(runtime.getState()).toMatchObject({tab: 'all', messages: 2});
    expect(options.onPublicMessages).toHaveBeenCalledTimes(2);
    await runtime.refreshComm('faction');
    const before = fetchText.mock.calls.length;
    await vi.advanceTimersByTimeAsync(40_000);
    const tabs = fetchText.mock.calls.slice(before).map(([, init]) => (JSON.parse(String(init.body)) as {tab: string}).tab);
    expect(tabs.sort()).toEqual(['all', 'faction']);
    expect(runtime.getState().tab).toBe('faction');
    runtime.cancelActiveCommFetch();
    interested = false;
    runtime.scheduleRefresh();
    await vi.advanceTimersByTimeAsync(80_000);
    expect(fetchText.mock.calls.length).toBe(before + 2);
  });

  it('shares an in-flight public fetch and preserves an older-history request during a polling tick', async () => {
    options.isPublicChannelInterested = (): boolean => true;
    runtime = createCommRuntime(options);
    let finish!: (value: Awaited<ReturnType<Options['fetchIitcEndpointText']>>) => void;
    fetchText.mockReturnValueOnce(new Promise(resolve => {finish = resolve;}));
    runtime.scheduleRefresh(0);
    await vi.advanceTimersByTimeAsync(0);
    const foreground = runtime.refreshComm('all');
    expect(fetchText).toHaveBeenCalledOnce();
    finish(reply({result: [message()]}));
    await foreground;
    expect(runtime.getState().messages).toBe(1);
    fetchText.mockReturnValueOnce(new Promise(resolve => {finish = resolve;}));
    const older = runtime.refreshComm('all', true);
    runtime.scheduleRefresh(0);
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchText).toHaveBeenCalledTimes(2);
    finish(reply({result: [message('old', 1000)]}));
    await older;
    expect(runtime.getState()).toMatchObject({messages: 2, requestOlder: true, oldMessagesWereAdded: true});
  });

  it('drops late old-area responses, preserves alerts, and requests initial public/faction data in a new area', async () => {
    let bounds = {south: 51, west: 3, north: 53, east: 5};
    options.getViewport = (): MapViewport => viewport(bounds);
    runtime = createCommRuntime(options);
    await runtime.refreshComm('faction');
    await runtime.refreshComm('alerts');
    let finish!: (value: Awaited<ReturnType<Options['fetchIitcEndpointText']>>) => void;
    fetchText.mockReturnValueOnce(new Promise(resolve => {finish = resolve;}));
    const old = runtime.refreshComm('all');
    bounds = {south: 40, west: 1, north: 42, east: 3};
    runtime.mapMoved();
    finish(reply({result: [message('stale')]}));
    await old;
    expect(options.onPublicMessages).toHaveBeenCalledExactlyOnceWith([]);
    await runtime.refreshComm('all');
    await runtime.refreshComm('faction');
    await runtime.refreshComm('alerts');
    const payloads = fetchText.mock.calls.slice(-3).map(([, init]) => JSON.parse(String(init.body)) as {minTimestampMs: number; plextContinuationGuid?: string});
    expect(payloads[0]).toMatchObject({minTimestampMs: -1});
    expect(payloads[0].plextContinuationGuid).toBeUndefined();
    expect(payloads[1]).toMatchObject({minTimestampMs: -1});
    expect(payloads[2]).toMatchObject({minTimestampMs: 2000});
  });

  it('stops hidden-panel polling while retaining tracker interest and cancels it when the tracker is disabled', async () => {
    let interested = true;
    options.isPublicChannelInterested = (): boolean => interested;
    runtime = createCommRuntime(options);
    await runtime.refreshComm('faction');
    runtime.setPanelVisibility(false);
    const before = fetchText.mock.calls.length;
    await vi.advanceTimersByTimeAsync(40_000);
    expect(fetchText.mock.calls.slice(before).map(([, init]) => (JSON.parse(String(init.body)) as {tab: string}).tab)).toEqual(['all']);
    let finish!: (value: Awaited<ReturnType<Options['fetchIitcEndpointText']>>) => void;
    fetchText.mockReturnValueOnce(new Promise(resolve => {finish = resolve;}));
    await vi.advanceTimersByTimeAsync(40_000);
    const signal = fetchText.mock.lastCall?.[1].signal;
    interested = false;
    runtime.scheduleRefresh();
    expect(signal?.aborted).toBe(true);
    finish(reply({result: [message('disabled')]}));
    await vi.advanceTimersByTimeAsync(40_000);
    expect(options.onPublicMessages).toHaveBeenCalledOnce();
  });

  it('keeps a late send from reactivating a closed panel or switching the current channel', async () => {
    await runtime.refreshComm('all');
    let finish!: (value: Awaited<ReturnType<Options['fetchIitcEndpointText']>>) => void;
    fetchText.mockReturnValueOnce(new Promise(resolve => {finish = resolve;}));
    const sending = runtime.sendComm('all', 'hello');
    await runtime.refreshComm('faction');
    finish(reply({result: true}));
    await sending;
    expect(runtime.getState().tab).toBe('faction');
    runtime.setPanelVisibility(false);
    const before = fetchText.mock.calls.length;
    await vi.advanceTimersByTimeAsync(80_000);
    expect(fetchText).toHaveBeenCalledTimes(before);
  });

  it('stops during idle, auth and map disposal, and never applies a late old-map response', async () => {
    let idle = true;
    options.isIdle = (): boolean => idle;
    options.isPublicChannelInterested = (): boolean => true;
    runtime = createCommRuntime(options);
    runtime.scheduleRefresh(0);
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchText).not.toHaveBeenCalled();
    idle = false;
    let finish!: (value: Awaited<ReturnType<Options['fetchIitcEndpointText']>>) => void;
    fetchText.mockReturnValueOnce(new Promise(resolve => {finish = resolve;}));
    const pending = runtime.refreshComm('all');
    lifetime.abort();
    runtime.dispose();
    finish(reply({result: [message()]}));
    await pending;
    expect(options.onPublicMessages).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(80_000);
    expect(fetchText).toHaveBeenCalledOnce();
    lifetime = new AbortController();
    fetchText.mockResolvedValue(reply('<html>login'));
    fetchText.mockResolvedValueOnce({response: new Response('<html>login'), text: '<html>login'});
    await runtime.refreshComm('all');
    await vi.advanceTimersByTimeAsync(80_000);
    expect(fetchText).toHaveBeenCalledTimes(2);
  });

  it('pauses pending reads on auth recovery and resumes the already-open channel', async () => {
    let recovering = false;
    options.isAuthRecoveryActive = (): boolean => recovering;
    runtime = createCommRuntime(options);
    await runtime.refreshComm('faction');
    const before = runtime.getState().recent;
    let finish!: (value: Awaited<ReturnType<Options['fetchIitcEndpointText']>>) => void;
    fetchText.mockReturnValueOnce(new Promise(resolve => {finish = resolve;}));
    const pending = runtime.refreshComm('faction');
    recovering = true;
    runtime.authRecoveryChanged(true);
    finish(reply({result: [message('obsolete')]}));
    await pending;
    expect(runtime.getState().recent).toEqual(before);
    await vi.advanceTimersByTimeAsync(40_000);
    expect(fetchText).toHaveBeenCalledTimes(2);
    recovering = false;
    runtime.authRecoveryChanged(false);
    await vi.advanceTimersByTimeAsync(250);
    expect(fetchText).toHaveBeenCalledTimes(3);
    expect(runtime.getState().tab).toBe('faction');
  });

  it('ignores a queued history request for a channel the user has left', async () => {
    await runtime.refreshComm('all');
    await runtime.refreshComm('faction');
    await runtime.refreshComm('all', true);
    expect(runtime.getState().tab).toBe('faction');
    runtime.setPanelVisibility(false);
    await runtime.refreshComm('faction', true);
    expect(fetchText).toHaveBeenCalledTimes(2);
  });

  it('ignores superseded responses and cancels panel fetching', async () => {
    let finish!: (value: Awaited<ReturnType<Options['fetchIitcEndpointText']>>) => void;
    fetchText.mockReturnValueOnce(new Promise(resolve => {finish = resolve;}));
    const pending = runtime.refreshComm('all');
    await runtime.refreshComm('faction');
    expect(fetchText.mock.calls[0][1].signal?.aborted).toBe(true);
    finish(reply({result: [message('late')]}));
    await pending;
    expect(runtime.getState().tab).toBe('faction');
    expect(options.onPublicMessages).not.toHaveBeenCalled();
    fetchText.mockReturnValueOnce(new Promise(resolve => {finish = resolve;}));
    const cancelled = runtime.refreshComm('alerts');
    runtime.cancelActiveCommFetch();
    finish(reply({result: []}));
    await cancelled;
    expect(fetchText.mock.calls[2][1].signal?.aborted).toBe(true);
    expect(runtime.getState().status).not.toBe('loading');
  });

  it('resets local history when map replacement changes the area', async () => {
    let currentMap = options.getViewport();
    runtime = createCommRuntime({...options, getViewport: () => currentMap});
    await runtime.refreshComm('all');
    currentMap = undefined;
    runtime.mapMoved();
    currentMap = viewport({south: 50, west: 2, north: 54, east: 6});
    lifetime.abort();
    lifetime = new AbortController();
    await runtime.refreshComm('all');
    expect(JSON.parse(String(fetchText.mock.calls[1][1].body)) as unknown).toMatchObject({minTimestampMs: -1, minLatE6: 50000000, maxLngE6: 6000000});
  });

  it('reports missing version and CSRF as authentication failures', async () => {
    params.CURRENT_VERSION = '';
    await runtime.refreshComm('all');
    expect(runtime.getState()).toMatchObject({status: 'auth', error: 'missing Intel version'});
    expect(fetchText).not.toHaveBeenCalled();
    params.CURRENT_VERSION = 'version';
    vi.stubGlobal('document', {cookie: '', querySelectorAll: () => []});
    await runtime.refreshComm('all');
    expect(runtime.getState()).toMatchObject({status: 'auth', error: 'getPlexts missing csrftoken'});
  });

  it('preserves HTML authentication and HTTP/server error classification', async () => {
    fetchText.mockResolvedValueOnce({response: new Response('<html>login'), text: '<html>login'})
      .mockResolvedValueOnce({response: new Response('broken', {status: 503}), text: 'broken'})
      .mockResolvedValueOnce(reply({error: 'server error'}));
    await runtime.refreshComm('all');
    expect(runtime.getState().status).toBe('auth');
    await runtime.refreshComm('all');
    expect(runtime.getState()).toMatchObject({status: 'error', error: 'getPlexts HTTP 503'});
    await runtime.refreshComm('all');
    expect(runtime.getState()).toMatchObject({status: 'error', error: 'server error'});
  });

  it('rejects empty and alerts sends before requesting', async () => {
    await runtime.sendComm('all', ' ');
    expect(runtime.getState().sendStatus).toBe('error');
    await runtime.sendComm('alerts', 'hello');
    expect(runtime.getState().sendError).toBe("can't send to alerts");
    expect(fetchText).not.toHaveBeenCalled();
  });

  it('sends at the map center and refreshes the same channel after success', async () => {
    await runtime.sendComm('faction', ' hello ');
    expect(fetchText.mock.calls.map(([endpoint]) => endpoint)).toEqual(['sendPlext', 'getPlexts']);
    expect(JSON.parse(String(fetchText.mock.calls[0][1].body)) as unknown).toMatchObject({
      tab: 'faction', message: 'hello', latE6: 52000000, lngE6: 4000000, v: 'version'});
    expect(fetchText.mock.calls[0][2]).toBe('comm-send-faction');
    expect(runtime.getState()).toMatchObject({status: 'ready', tab: 'faction'});
    const states = vi.mocked(window.postMessage).mock.calls.map(([value]) => (value as {comm: {sendStatus?: string}}).comm);
    expect(states).toContainEqual(expect.objectContaining({sendStatus: 'sent'}));
  });

  it('keeps sending independent of panel cancellation but guards late map disposal', async () => {
    let finish!: (value: Awaited<ReturnType<Options['fetchIitcEndpointText']>>) => void;
    fetchText.mockReturnValueOnce(new Promise(resolve => {finish = resolve;}));
    const sending = runtime.sendComm('all', 'hello');
    runtime.cancelActiveCommFetch();
    expect(fetchText.mock.calls[0][1].signal?.aborted).toBe(false);
    lifetime.abort();
    finish(reply({result: true}));
    await sending;
    expect(fetchText).toHaveBeenCalledOnce();
    expect(runtime.getState()).toMatchObject({sendStatus: 'error', sendText: 'hello'});
  });

  it('finishes an in-flight send across an engine switch and keeps send IDs unique', async () => {
    let finish!: (response: Awaited<ReturnType<Options['fetchIitcEndpointText']>>) => void;
    const write = vi.fn<Options['fetchIitcEndpointText']>();
    write.mockReturnValueOnce(new Promise(resolve => {finish = resolve;})).mockResolvedValue(reply({result: true}));
    const bindComm = createPageCommBinding();
    const original = bindComm({...options, fetchPageEndpointText: write});
    const sending = original.sendComm('all', 'first draft');
    expect(original.getState()).toMatchObject({sendStatus: 'sending', sendId: 1});

    lifetime.abort();
    original.dispose();
    lifetime = new AbortController();
    const replacement = bindComm({...options, fetchPageEndpointText: write});
    expect(replacement).toBe(original);
    await replacement.sendComm('all', 'duplicate attempt');
    expect(write).toHaveBeenCalledOnce();
    expect(write.mock.calls[0][1].signal?.aborted).toBe(false);
    finish(reply({result: true}));
    await sending;
    expect(replacement.getState()).toMatchObject({sendStatus: 'sent', sendId: 1, sendText: 'first draft'});
    await replacement.sendComm('all', 'second draft');
    expect(replacement.getState()).toMatchObject({sendStatus: 'sent', sendId: 2, sendText: 'second draft'});
    expect(write).toHaveBeenCalledTimes(2);
    expect(fetchText.mock.calls.every(([endpoint]) => endpoint === 'getPlexts')).toBe(true);
  });
  it('preserves the draft and requires a version before attempting a send', async () => {
    params.CURRENT_VERSION = '';
    await runtime.sendComm('all', 'keep this');
    expect(fetchText).not.toHaveBeenCalled();
    expect(runtime.getState()).toMatchObject({sendStatus: 'auth', sendText: 'keep this', sendError: 'sendPlext missing Intel version'});
  });

  it('preserves send errors and does not refresh on failure', async () => {
    fetchText.mockResolvedValueOnce(reply({error: 'not allowed'}));
    await runtime.sendComm('all', 'hello');
    expect(runtime.getState()).toMatchObject({sendStatus: 'error', sendError: 'not allowed'});
    expect(fetchText).toHaveBeenCalledOnce();
  });
  it('retains drafts and does not refresh or retry after structured errors or unconfirmed delivery', async () => {
    for (const response of [null, {result: false}, {error: {message: 'denied'}}, {result: true, error: true}]) {
      fetchText.mockClear().mockResolvedValueOnce(reply(response));
      await runtime.sendComm('all', 'keep me');
      expect(runtime.getState()).toMatchObject({sendStatus: 'error', sendText: 'keep me'});
      expect(fetchText).toHaveBeenCalledOnce();
      expect(fetchText.mock.calls[0][0]).toBe('sendPlext');
    }
  });
  it('preserves history and its cursor when a numeric timestamp cannot be rendered as a Date', async () => {
    await runtime.refreshComm('all');
    fetchText.mockResolvedValueOnce(reply({result: [message('invalid', 8_640_000_000_000_001)]}));
    await runtime.refreshComm('all');
    expect(runtime.getState()).toMatchObject({status: 'error', messages: 1, newestTimestamp: 2000});
    expect(options.onPublicMessages).toHaveBeenCalledOnce();
    fetchText.mockResolvedValueOnce(reply({result: []}));
    await runtime.refreshComm('all');
    expect(JSON.parse(String(fetchText.mock.lastCall?.[1].body)) as unknown).toMatchObject({minTimestampMs: 2000});
  });
});
