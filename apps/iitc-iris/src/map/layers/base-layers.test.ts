import {beforeEach, describe, expect, it, vi} from 'vitest';
import {createBaseLayer} from './base-layers';
import {normalizeBaseLayerId, openFreeMapStyle} from './base-layer-settings';
import type {Map as LeafletMap} from 'leaflet';

const mocks = vi.hoisted(() => ({tileLayer: vi.fn(), maplibreGL: vi.fn(), setWorkerUrl: vi.fn(),
  onAdd: vi.fn(), onRemove: vi.fn(), renderer: vi.fn<() => unknown>(), removeContainer: vi.fn(), fire: vi.fn()}));
vi.mock('leaflet', () => ({default: {tileLayer: mocks.tileLayer}}));
vi.mock('@maplibre/maplibre-gl-leaflet', () => ({MaplibreGL: class {
  constructor(options: unknown) { mocks.maplibreGL(options); }
  onAdd(map: unknown): void { mocks.onAdd(map); }
  onRemove(map: unknown): void { mocks.onRemove(map); }
  getMaplibreMap(): unknown { return mocks.renderer(); }
  getContainer(): {remove: () => void} { return {remove: mocks.removeContainer}; }
  fire(name: string): void { mocks.fire(name); }
}}));
vi.mock('maplibre-gl', () => ({setWorkerUrl: mocks.setWorkerUrl}));
vi.mock('maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url', () => ({default: './maplibre-worker.cjs'}));

describe('base map providers', () => {
  beforeEach(() => vi.clearAllMocks());

  it('keeps OSM as a raster layer without starting a vector worker', () => {
    createBaseLayer('osm', 'https://intel.ingress.com/__iris_android__/');
    expect(mocks.tileLayer).toHaveBeenCalledWith('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, attribution: expect.stringContaining('OpenStreetMap') as unknown,
    });
    expect(mocks.setWorkerUrl).not.toHaveBeenCalled();
    expect(mocks.maplibreGL).not.toHaveBeenCalled();
  });

  it('uses an attributed raster layer for Topo and overzooms its tiles', () => {
    createBaseLayer('topo', 'https://intel.ingress.com/__iris_android__/');
    expect(mocks.tileLayer).toHaveBeenCalledWith('https://tile.openmaps.fr/opentopomap/{z}/{x}/{y}.png', {
      maxZoom: 19, maxNativeZoom: 17, attribution: expect.stringMatching(/OpenTopoMap-R.*openmaps.fr\/donate.*OpenStreetMap/) as unknown,
    });
    expect(mocks.setWorkerUrl).not.toHaveBeenCalled();
  });

  it('loads OpenFreeMap styles without keys or map gestures on the vector layer', () => {
    for (const [id, style] of [
      ['openfreemap-dark', 'dark'], ['openfreemap-positron', 'positron'], ['openfreemap-bright', 'bright'],
    ] as const) {
      createBaseLayer(id, 'https://intel.ingress.com/__iris_android__/');
      expect(mocks.maplibreGL).toHaveBeenLastCalledWith({
        style: `https://tiles.openfreemap.org/styles/${style}`,
        interactive: false,
        attributionControl: {customAttribution: expect.stringMatching(/OpenFreeMap.*OpenMapTiles.*OpenStreetMap/) as unknown},
      });
    }
    expect(mocks.setWorkerUrl).toHaveBeenLastCalledWith('https://intel.ingress.com/__iris_android__/maplibre-worker.cjs');
  });

  it('resolves the packaged worker against an extension asset origin', () => {
    createBaseLayer('openfreemap-dark', 'moz-extension://iris/');
    expect(mocks.setWorkerUrl).toHaveBeenCalledWith('moz-extension://iris/maplibre-worker.cjs');
  });

  it.each([
    ['openfreemap-transit', 'IRIS Transit'],
    ['openfreemap-transit-dark', 'IRIS Transit Dark'],
    ['openfreemap-explore', 'IRIS Explore'],
  ] as const)('passes %s as a packaged OpenFreeMap style', (id, name) => {
    const style = openFreeMapStyle(id);
    expect(style).toMatchObject({name, sources: {openmaptiles: {url: 'https://tiles.openfreemap.org/planet'}}});
    createBaseLayer(id, 'https://intel.ingress.com/__iris_android__/');
    expect(mocks.maplibreGL).toHaveBeenLastCalledWith(expect.objectContaining({style, interactive: false}));
    expect(normalizeBaseLayerId(id)).toBe(id);
  });

  it('normalizes old provider selections and unknown values consistently', () => {
    expect(normalizeBaseLayerId('cartodb-dark-matter')).toBe('openfreemap-dark');
    expect(normalizeBaseLayerId('cartodb-positron')).toBe('openfreemap-positron');
    expect(normalizeBaseLayerId('osm')).toBe('osm');
    expect(normalizeBaseLayerId('topo')).toBe('topo');
    expect(normalizeBaseLayerId('openfreemap-bright')).toBe('openfreemap-bright');
    expect(normalizeBaseLayerId(null)).toBe('openfreemap-dark');
    expect(normalizeBaseLayerId('not-a-provider')).toBe('openfreemap-dark');
  });

  it('keeps a layer removable when WebGL initialization throws', () => {
    const layer = createBaseLayer('openfreemap-dark', 'https://intel.ingress.com/');
    mocks.onAdd.mockImplementationOnce(() => { throw new Error('No WebGL'); });
    const map = {} as LeafletMap;
    expect(() => layer.onAdd(map)).not.toThrow();
    expect(mocks.fire).toHaveBeenCalledWith('baseerror');
    expect(() => layer.onRemove(map)).not.toThrow();
    expect(mocks.removeContainer).toHaveBeenCalledOnce();
    expect(mocks.onRemove).not.toHaveBeenCalled();
  });
});
