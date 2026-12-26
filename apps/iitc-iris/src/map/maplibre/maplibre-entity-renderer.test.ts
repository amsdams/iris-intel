import {expect, it, vi} from 'vitest';
import type {IitcIrisLayerSettings, IitcIrisRenderEntities, IitcIrisRenderLink} from '../../messages';
import {getPortalHighlighter} from '../layers/highlighter-registry';
import {DEFAULT_LAYER_SETTINGS} from '../layers/layer-registry';
import type {MapLibreBackend} from './maplibre-backend';
import {createMapLibreEntityRenderer} from './maplibre-entity-renderer';
import {createMapLibrePicking} from './maplibre-map-context';

const portal = {guid: 'portal', team: 'R', latE6: 52_000_000, lngE6: 4_000_000, isPlaceholder: false, level: 5} as const;
const entities: IitcIrisRenderEntities = {generation: 1, portals: [portal], links: [], fields: []};

it('renders normalized portal and key data and clears their layers when filtered out', () => {
  let settings: IitcIrisLayerSettings = {...DEFAULT_LAYER_SETTINGS, keyCount: true, labels: false};
  const setFeatures = vi.fn<MapLibreBackend['setFeatures']>();
  const backend = {getZoom: () => 16, setFeatures} as Pick<MapLibreBackend, 'getZoom' | 'setFeatures'> as MapLibreBackend;
  const renderer = createMapLibreEntityRenderer({
    getBackend: () => backend, getEntities: () => entities, getSettings: () => settings,
    getHighlighter: () => getPortalHighlighter('none'), getPortalHistory: () => undefined,
    getPortalKeyCount: () => 3, getPlayerTeam: () => 'R',
  });
  renderer.renderEntities(entities);
  expect(setFeatures).toHaveBeenCalledWith('portals', [expect.objectContaining({id: 'portal',
    geometry: {type: 'Point', coordinates: [4, 52]}})]);
  expect(setFeatures.mock.calls.find(([source]) => source === 'portal-badges')?.[1])
    .toMatchObject([{id: 'portal', properties: {label: 3}}]);
  settings = {...settings, portals: false};
  renderer.renderEntities(entities);
  expect(setFeatures).toHaveBeenCalledWith('portals', []);
  expect(setFeatures).toHaveBeenCalledWith('portal-badges', []);
});

it('skips a stale rendered hit that is hidden by current layer settings', () => {
  const link: IitcIrisRenderLink = {guid: 'visible', team: 'R', oGuid: 'a', dGuid: 'b',
    oLatE6: 52_000_000, oLngE6: 4_000_000, dLatE6: 52_010_000, dLngE6: 4_010_000};
  const underlying: IitcIrisRenderEntities = {...entities, links: [{...link, guid: 'hidden', team: 'E'}, link]};
  const backend = {map: {
    getLayer: (id: string): boolean => id === 'links', unproject: () => ({lat: 52, lng: 4}),
    queryRenderedFeatures: () => [{properties: {guid: 'hidden'}}, {properties: {guid: 'visible'}}],
  }} as unknown as MapLibreBackend;
  const {hitTest} = createMapLibrePicking({getBackend: () => backend, getEntities: () => underlying,
    getSettings: () => ({...DEFAULT_LAYER_SETTINGS, enlightened: false}),
    isPortalVisible: () => false, pickWaypoint: () => undefined});
  expect(hitTest({x: 10, y: 10})).toEqual({kind: 'link', link, lat: 52, lng: 4});
});
