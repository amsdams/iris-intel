import {describe, expect, it} from 'vitest';
import type {IitcIrisRenderPortal} from '../../messages';
import {createMapLibreLevelLabels} from './maplibre-level-labels';

function portal(guid: string, lngE6: number, level?: number, isPlaceholder = false): IitcIrisRenderPortal {
  return {guid, lngE6, latE6: 1e6, level, isPlaceholder, team: 'R'};
}

describe('MapLibre level labels', () => {
  it('uses the shared overlap priority and excludes placeholders or unknown levels', () => {
    const labels = createMapLibreLevelLabels([
      portal('lower', 2e6, 2), portal('higher', 2.1e6, 6), portal('other', 3e6, 0),
      portal('placeholder', 4e6, 8, true), portal('unknown', 5e6),
    ], ([lng, lat]) => ({x: lng * 100, y: lat * 100}));

    expect(labels).toEqual([
      {type: 'Feature', id: 'higher', geometry: {type: 'Point', coordinates: [2.1, 1]},
        properties: {guid: 'higher', level: 6, icon: 'iris-level-6'}},
      {type: 'Feature', id: 'other', geometry: {type: 'Point', coordinates: [3, 1]},
        properties: {guid: 'other', level: 0, icon: 'iris-level-0'}},
    ]);
  });
});
