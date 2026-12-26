import {afterEach, describe, expect, it, vi, type Mock} from 'vitest';
import type {IitcIrisRenderPortal} from '../../messages';
import type {MapLibreBackend} from './maplibre-backend';
import {createMapLibreDrawToolsOverlay, createMapLibreSelectionOverlay, createMapLibreUserLocationOverlay} from './maplibre-overlays';

const markers = vi.hoisted(() => ({add: vi.fn<(element: HTMLElement) => void>(), remove: vi.fn()}));
vi.mock('maplibre-gl', () => ({Marker: class {
  private position: [number, number] = [0, 0];
  private readonly element: HTMLElement;

  constructor({element}: {element: HTMLElement}) { this.element = element; }
  setLngLat(position: [number, number]): this { this.position = position; return this; }
  getLngLat(): {lng: number; lat: number} { return {lng: this.position[0], lat: this.position[1]}; }
  getElement(): HTMLElement { return this.element; }
  addTo(): this { markers.add(this.element); return this; }
  remove(): void { markers.remove(); }
}}));

function makeBackend(): {
  backend: MapLibreBackend;
  setFeatures: Mock<MapLibreBackend['setFeatures']>;
  once: Mock<(event: string, callback: () => void) => void>;
} {
  const setFeatures = vi.fn<MapLibreBackend['setFeatures']>();
  const once = vi.fn<(event: string, callback: () => void) => void>();
  const backend = {setFeatures, map: {once}} as unknown as MapLibreBackend;
  return {backend, setFeatures, once};
}

describe('MapLibre overlay rendering', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });

  it('centers the selection stroke at the shared radius and explicitly styles both ranges', () => {
    const {backend, setFeatures} = makeBackend();
    const overlay = createMapLibreSelectionOverlay(() => backend, () => 8);
    const portal: IitcIrisRenderPortal = {guid: 'a', latE6: 52000000, lngE6: 4000000, isPlaceholder: false, team: 'R'};
    overlay.drawPortal(portal, {range: 120, isLinkable: false});
    expect(setFeatures).toHaveBeenLastCalledWith('selection', [
      expect.objectContaining({geometry: {type: 'Point', coordinates: [4, 52]}, properties: {color: '#ff9900', radius: 11, weight: 4}}),
      expect.objectContaining({properties: {color: 'orange', weight: 2, opacity: 1, dashed: false}}),
      expect.objectContaining({properties: {color: 'red', weight: 3, opacity: 1, dashed: true}}),
    ]);
  });

  it('batches drawn lines, reuses SVG pins and removes hidden pins and layers on finish', () => {
    vi.stubGlobal('document', {createElement: () => ({style: {}, setAttribute: vi.fn(), innerHTML: ''})});
    const {backend, setFeatures, once} = makeBackend();
    const overlay = createMapLibreDrawToolsOverlay(() => backend);
    const pin = {type: 'marker' as const, latLng: {lat: 52, lng: 4}, color: '#fedcba'};
    const line = {type: 'polyline' as const, latLngs: [pin.latLng, {lat: 52.001, lng: 4.001}], color: '#abcdef'};

    overlay.clear();
    overlay.drawMarker(pin);
    overlay.drawLine(line);
    expect(setFeatures).not.toHaveBeenCalled();
    overlay.finish?.();
    expect(markers.add.mock.calls[0][0].innerHTML).toContain('fill:#fedcba');
    expect(setFeatures.mock.lastCall?.[0]).toBe('drawings');
    expect(setFeatures.mock.lastCall?.[1]).toMatchObject([{
      geometry: {type: 'LineString'},
      properties: {color: '#abcdef', weight: 4, opacity: 0.5, dashed: false},
    }]);
    overlay.clear();
    overlay.drawMarker(pin);
    overlay.finish?.();
    expect(markers.add).toHaveBeenCalledOnce();
    expect(setFeatures).toHaveBeenLastCalledWith('drawings', []);
    overlay.clear();
    overlay.finish?.();
    expect(markers.remove).toHaveBeenCalledOnce();
    overlay.drawMarker(pin);
    once.mock.calls[0][1]();
    expect(markers.remove).toHaveBeenCalledTimes(2);
  });

  it('updates the location pin and accuracy area independently and removes the pin on disposal', () => {
    vi.stubGlobal('document', {createElement: () => ({setAttribute: vi.fn(), innerHTML: ''})});
    const {backend, setFeatures} = makeBackend();
    const overlay = createMapLibreUserLocationOverlay(() => backend);
    overlay.render({lat: 52, lng: 4, accuracy: 20});
    expect(markers.add.mock.calls[0][0].innerHTML).toContain('iitc-iris-user-location-pin');
    const [area] = setFeatures.mock.lastCall?.[1] ?? [];
    expect(area.geometry.type).toBe('Polygon');
    if (area.geometry.type === 'Polygon') {
      const [ring] = area.geometry.coordinates;
      expect(ring[0][0]).toBeCloseTo(4, 6);
      expect(ring[0][1]).toBeCloseTo(52.00018, 5);
      expect(ring.at(-1)).toEqual(ring[0]);
    }
    overlay.render({lat: 52.01, lng: 4.01});
    expect(markers.add).toHaveBeenCalledOnce();
    expect(setFeatures).toHaveBeenLastCalledWith('user-location', []);
    overlay.dispose();
    expect(markers.remove).toHaveBeenCalledOnce();
  });
});
