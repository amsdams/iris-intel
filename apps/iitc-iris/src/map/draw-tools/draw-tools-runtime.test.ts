import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import type {Layer} from 'leaflet';
import {IITC_DRAW_TOOLS_KEY_STORAGE, parseIitcDrawToolsLayer, type IitcDrawToolsItem, type IitcLatLng} from '@iris/iitc-core';
import type {IitcIrisMessage, IitcIrisRenderEntities} from '../../messages';
import {isDrawToolsCommand, type DrawToolsCommand} from '../../messages/draw-tools';
import {DEFAULT_LAYER_SETTINGS} from '../layers/layer-registry';
import {createDrawToolsRuntime} from './draw-tools-runtime';
import {createLeafletDrawToolsOverlay} from '../leaflet/leaflet-draw-tools-overlay';

const leaflet = vi.hoisted(() => ({marker: vi.fn(), circleMarker: vi.fn(), divIcon: vi.fn(), line: vi.fn()}));
vi.mock('leaflet', () => ({default: leaflet}));
vi.mock('../leaflet/leaflet-geodesic', () => ({createIitcGeodesicPolyline: leaflet.line}));

describe('Draw Tools runtime ownership', () => {
  let stored: string;
  let settings: typeof DEFAULT_LAYER_SETTINGS;
  const postMessage = vi.fn<(message: IitcIrisMessage) => void>();
  const addLayer = vi.fn<(layer: Layer) => void>();
  const clearLayers = vi.fn();
  let runtime: ReturnType<typeof createDrawToolsRuntime>;
  const marker: IitcDrawToolsItem = {type: 'marker', latLng: {lat: 52, lng: 4}, color: '#ff0000', label: 'Original'};

  beforeEach(() => {
    vi.clearAllMocks();
    stored = JSON.stringify([{type: 'circle', latLng: {lat: 51, lng: 3}, radius: 100}, marker]);
    settings = {...DEFAULT_LAYER_SETTINGS, drawnMarkers: true, drawnLinks: true};
    vi.stubGlobal('window', {postMessage, localStorage: {
      getItem: (key: string) => key === IITC_DRAW_TOOLS_KEY_STORAGE ? stored : null,
      setItem: (key: string, value: string) => { expect(key).toBe(IITC_DRAW_TOOLS_KEY_STORAGE); stored = value; },
    }});
    for (const factory of [leaflet.marker, leaflet.circleMarker, leaflet.line]) factory.mockReturnValue({});
    runtime = createDrawToolsRuntime({getMap: () => undefined,
      getEntities: () => undefined, getLayerSettings: () => settings, hasIncompletePortalData: () => false,
      isLinkVisible: () => true, overlay: createLeafletDrawToolsOverlay('iitc-iris-drawnItems', clearLayers, addLayer)});
  });
  afterEach(() => vi.unstubAllGlobals());
  const action = (message: DrawToolsCommand): void => {
    expect(isDrawToolsCommand(message)).toBe(true);
    runtime.applyIitcDrawToolsAction(message);
  };

  it('rejects incomplete or malformed commands at the receiving boundary', () => {
    const invalid = [
      {drawToolsAction: 'rename', drawToolsIndex: 1},
      {drawToolsAction: 'deleteIndex', drawToolsIndex: -1},
      {drawToolsAction: 'addPolyline', drawToolsLatLngs: [{lat: 52, lng: 4}]},
      {drawToolsAction: 'addMarker', drawToolsLatLngs: [{lat: Infinity, lng: 4}]},
      {drawToolsAction: 'clear', drawToolsItemType: 'circle'},
      {drawToolsAction: 'import', drawToolsJson: '[]', drawToolsMerge: 'false'},
    ];
    for (const message of invalid) expect(isDrawToolsCommand(message)).toBe(false);
  });

  it('preserves hidden stored shapes and storage indexes through rename, import, undo and clear', () => {
    action({drawToolsAction: 'requestStatus'});
    expect(postMessage.mock.lastCall?.[0].drawToolsItems).toEqual([expect.objectContaining({storageIndex: 1, label: 'Original'})]);
    action({drawToolsAction: 'rename', drawToolsIndex: 1, drawToolsLabel: 'Renamed'});
    expect(parseIitcDrawToolsLayer(stored)[0].type).toBe('circle');
    expect(postMessage.mock.lastCall?.[0].drawToolsItems?.[0]).toMatchObject({type: 'marker', label: 'Renamed'});
    action({drawToolsAction: 'import', drawToolsJson: JSON.stringify([{type: 'polyline', latLngs: [{lat: 52, lng: 4}, {lat: 53, lng: 5}]}])});
    expect(parseIitcDrawToolsLayer(stored).map(item => item.type)).toEqual(['circle', 'marker', 'polyline']);
    action({drawToolsAction: 'undo', drawToolsItemType: 'polyline'});
    expect(parseIitcDrawToolsLayer(stored).map(item => item.type)).toEqual(['circle', 'marker']);
    action({drawToolsAction: 'clear', drawToolsItemType: 'marker'});
    expect(parseIitcDrawToolsLayer(stored).map(item => item.type)).toEqual(['circle']);
  });

  it('reads current settings each render and keeps highlight across redraws without changing storage', () => {
    action({drawToolsAction: 'highlightIndex', drawToolsIndex: 1});
    expect(leaflet.marker).toHaveBeenCalledOnce();
    expect(leaflet.circleMarker).toHaveBeenCalledOnce();
    const original = stored;
    settings = {...settings, drawnMarkers: false};
    addLayer.mockClear();
    runtime.renderIitcDrawTools();
    expect(addLayer).not.toHaveBeenCalled();
    settings = {...settings, drawnMarkers: true};
    runtime.renderIitcDrawTools();
    expect(addLayer).toHaveBeenCalledTimes(2);
    expect(stored).toBe(original);
  });

  it('updates the intended drawing and rejects stale indexes after another drawing is deleted', () => {
    const link = {type: 'polyline' as const, latLngs: [{lat: 52, lng: 4}, {lat: 53, lng: 5}], color: '#ff0000'};
    const otherLink = {...link, latLngs: [{lat: 52, lng: 4}, {lat: 54, lng: 6}]};
    action({drawToolsAction: 'import', drawToolsJson: JSON.stringify([link, otherLink])});
    const expectedLink = {...link, storageIndex: 2};
    action({drawToolsAction: 'deleteIndex', drawToolsIndex: 1, drawToolsExpectedItem: {...marker, storageIndex: 1}});
    action({drawToolsAction: 'recolorLink', drawToolsIndex: 2, drawToolsExpectedItem: expectedLink, drawToolsColor: '#00ff00'});
    expect(postMessage.mock.lastCall?.[0].drawToolsError).toBe('This drawing changed. Choose it again.');
    action({drawToolsAction: 'deleteIndex', drawToolsIndex: 2, drawToolsExpectedItem: expectedLink});
    expect(parseIitcDrawToolsLayer(stored).slice(1)).toEqual([link, otherLink]);
    action({drawToolsAction: 'recolorLink', drawToolsIndex: 1,
      drawToolsExpectedItem: {...expectedLink, storageIndex: 1}, drawToolsColor: '#00ff00'});
    expect(parseIitcDrawToolsLayer(stored).slice(1)).toEqual([{...link, color: '#00ff00'}, otherLink]);
  });

  it('preserves existing links during a marker-only replacement import', () => {
    const link = {type: 'polyline' as const, latLngs: [{lat: 52, lng: 4}, {lat: 53, lng: 5}], color: '#ff0000'};
    action({drawToolsAction: 'import', drawToolsJson: JSON.stringify([link])});
    const replacement = {...marker, label: 'Imported'};
    action({drawToolsAction: 'import', drawToolsItemType: 'marker', drawToolsMerge: false,
      drawToolsJson: JSON.stringify([replacement, {...link, color: '#0000ff'}])});
    expect(parseIitcDrawToolsLayer(stored).slice(1)).toEqual([link, replacement]);
  });

  it('temporarily previews a hidden drawing without turning on its layer', () => {
    vi.useFakeTimers();
    try {
      settings = {...settings, drawnMarkers: false};
      const original = stored;
      action({drawToolsAction: 'previewIndex', drawToolsIndex: 1});
      expect(leaflet.marker).not.toHaveBeenCalled();
      expect(leaflet.circleMarker).toHaveBeenCalledOnce();
      expect(settings.drawnMarkers).toBe(false);
      expect(stored).toBe(original);
      clearLayers.mockClear();
      addLayer.mockClear();
      vi.advanceTimersByTime(5000);
      expect(clearLayers).toHaveBeenCalledOnce();
      expect(addLayer).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('snaps stored points through the active projection and excludes placeholders and out-of-view portals', () => {
    const entities: IitcIrisRenderEntities = {generation: 1, links: [], fields: [], portals: [
      {guid: 'placeholder', latE6: 52000000, lngE6: 4000000, team: 'N', isPlaceholder: true},
      {guid: 'valid', latE6: 52010000, lngE6: 4000000, team: 'N', isPlaceholder: false},
      {guid: 'outside', latE6: 51999000, lngE6: 4000000, team: 'N', isPlaceholder: false},
    ]};
    runtime = createDrawToolsRuntime({
      getMap: () => ({
        contains: ({lat}): boolean => lat >= 52,
        project: ({lat, lng}): {x: number; y: number} => ({x: lng, y: lat}),
        unproject: ({x, y}): IitcLatLng => ({lat: y, lng: x}),
        distance: (start, end): number => Math.hypot(start.lat - end.lat, start.lng - end.lng),
      }),
      getEntities: () => entities, getLayerSettings: () => settings, hasIncompletePortalData: () => false,
      isLinkVisible: () => true, overlay: createLeafletDrawToolsOverlay('iitc-iris-drawnItems', clearLayers, addLayer),
    });
    action({drawToolsAction: 'snapToPortals'});
    expect(parseIitcDrawToolsLayer(stored)).toMatchObject([
      {type: 'circle', latLng: {lat: 51, lng: 3}},
      {type: 'marker', latLng: {lat: 52.01, lng: 4}, label: 'Original'},
    ]);
    expect(postMessage.mock.lastCall?.[0].drawToolsStatusText).toBe('snap tested 1, moved 1');
  });
});
