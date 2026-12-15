import {describe, expect, it} from 'vitest';
import {
  DRAW_TOOLS_DEFAULT_COLOR,
  DRAW_TOOLS_MARKER_PRESETS,
  filterAndSortDrawToolsMarkersForDisplay,
  filterAndSerializeDrawToolsItems,
  filterDrawToolsMarkersByColor,
  getDrawToolsLinkEndpointLabels,
  getDrawToolsItemCenter,
  getDrawToolsItemDistanceMeters,
  getDrawToolsItemDetail,
  getDrawToolsItemLabel,
  getDrawToolsMarkerCreatedIndexByStorageIndex,
  getDrawToolsMarkerColorOptions,
  getDrawToolsMarkerPortalInfo,
  getPortalDrawToolsItems,
  isSupportedDrawToolsItem,
  mergeDrawToolsMarkerPortalInfoCache,
  prepareDrawToolsImport,
  sortDrawToolsItemsByDistance,
  stripDrawToolsStorageIndex,
} from './draw-tools';
import type {IitcIrisDrawToolsItem} from '../../messages';

describe('IITC IRIS Draw Tools helpers', () => {
  const marker: IitcIrisDrawToolsItem = {
    type: 'marker',
    storageIndex: 3,
    latLng: {lat: 52.1, lng: 4.2},
    color: '#ffffff',
    label: 'Target',
  };

  const link: IitcIrisDrawToolsItem = {
    type: 'polyline',
    storageIndex: 4,
    latLngs: [
      {lat: 52, lng: 4},
      {lat: 54, lng: 6},
    ],
    color: '#a24ac3',
  };

  it('formats labels and coordinate details for displayed items', () => {
    expect(getDrawToolsItemLabel(marker, 0)).toBe('Target');
    expect(getDrawToolsItemLabel({...marker, label: undefined}, 1)).toBe('Marker 2');
    expect(getDrawToolsItemLabel(link, 2)).toBe('Link 3');
    expect(getDrawToolsItemDetail(marker)).toBe('52.100000, 4.200000');
    expect(getDrawToolsItemDetail(link)).toBe('52.000000, 4.000000 -> 54.000000, 6.000000');
  });

  it('builds stable marker label indices from storage order', () => {
    expect(getDrawToolsMarkerCreatedIndexByStorageIndex([
      {...marker, storageIndex: 9},
      {...marker, storageIndex: 4},
      {...marker, storageIndex: 7},
    ])).toEqual({
      4: 0,
      7: 1,
      9: 2,
    });
  });

  it('computes item centers used by map centering actions', () => {
    expect(getDrawToolsItemCenter(marker)).toEqual({lat: 52.1, lng: 4.2});
    expect(getDrawToolsItemCenter(link)).toEqual({lat: 53, lng: 5});
  });

  it('finds markers and drawn vertices at portal coordinates across wrapped worlds', () => {
    const wrapped = {...marker, latLng: {lat: 52.1000001, lng: 364.2}};
    const anchored = {...link, latLngs: [{lat: 51, lng: 4.2}, marker.latLng, {lat: 53, lng: 4.2}]};
    const crosses = {...link, latLngs: [{lat: 51, lng: 4.2}, {lat: 53, lng: 4.2}]};
    expect(getPortalDrawToolsItems([wrapped, anchored, crosses], {latE6: 52100000, lngE6: 4200000}))
      .toEqual([wrapped, anchored]);
  });

  it('sorts items by distance from an origin without changing storage indices', () => {
    const near = {...marker, storageIndex: 8, latLng: {lat: 52.11, lng: 4.21}};
    const far = {...marker, storageIndex: 9, latLng: {lat: 53, lng: 5}};

    expect(getDrawToolsItemDistanceMeters(near, {lat: 52.1, lng: 4.2})).toBeLessThan(2_000);
    expect(sortDrawToolsItemsByDistance([far, near], {lat: 52.1, lng: 4.2}).map((item) => item.storageIndex)).toEqual([8, 9]);
  });

  it('filters by saved marker color independently of portal ownership and metadata availability', () => {
    const resMarker = {...marker, storageIndex: 8, color: '#51c34a'};
    const enlMarker = {...marker, storageIndex: 5, color: '#4aa8c3'};
    const unknownMarker = {...marker, storageIndex: 9, color: '#51c34a'};
    const markerInfo = {
      8: {title: 'RES Portal', team: 'R' as const, level: 4},
      5: {title: 'ENL Portal', team: 'E' as const, level: 7},
    };

    expect(filterAndSortDrawToolsMarkersForDisplay(
      [unknownMarker, resMarker, enlMarker],
      markerInfo,
      '#51c34a',
      'nearby',
    ).map((item) => item.storageIndex)).toEqual([9, 8]);
    expect(filterAndSortDrawToolsMarkersForDisplay(
      [unknownMarker, resMarker, enlMarker],
      {...markerInfo, 8: {...markerInfo[8], team: 'E'}},
      '#4aa8c3',
      'nearby',
    ).map((item) => item.storageIndex)).toEqual([5]);
    expect(filterAndSortDrawToolsMarkersForDisplay(
      [unknownMarker, resMarker, enlMarker],
      {},
      '#51c34a',
      'created',
    ).map((item) => item.storageIndex)).toEqual([8, 9]);
    expect(filterAndSortDrawToolsMarkersForDisplay(
      [unknownMarker, resMarker, enlMarker],
      markerInfo,
      'all',
      'team',
    ).map((item) => item.storageIndex)).toEqual([8, 5, 9]);
  });

  it.each([
    ['#FFF', '#ffffff'],
    ['#4AA8C3', '#4aa8c3'],
    ['#abcd', '#aabbccdd'],
    [undefined, DRAW_TOOLS_DEFAULT_COLOR],
    ['#123456', '#123456'],
  ])('matches saved color %s against %s', (savedColor, filterColor) => {
    const item = {...marker, color: savedColor};
    expect(filterDrawToolsMarkersByColor([item], filterColor)).toEqual([item]);
    expect(filterDrawToolsMarkersByColor([item], '#000000')).toEqual([]);
  });

  it('offers preset, default, and imported colors without duplicate equivalent hex values', () => {
    const options = getDrawToolsMarkerColorOptions([
      {...marker, color: '#FFF'},
      {...marker, color: '#123456'},
      {...marker, color: '#123456'},
      {...marker, color: undefined},
    ]);
    expect(options.filter((option) => option.value === '#ffffff')).toEqual([{value: '#ffffff', label: 'White'}]);
    expect(options.filter((option) => option.value === '#123456')).toEqual([{value: '#123456', label: '#123456'}]);
    expect(options).toContainEqual({value: DRAW_TOOLS_DEFAULT_COLOR, label: 'Purple'});
    expect(options).toHaveLength(DRAW_TOOLS_MARKER_PRESETS.length + 2);
  });

  it('sorts marker display items by created order, level, and name', () => {
    const unlabeledMarker = {...marker, storageIndex: 8, label: undefined};
    const namedMarker = {...marker, storageIndex: 5, label: 'Alpha'};
    const lowMarker = {...marker, storageIndex: 9, label: 'Beta'};
    const markerInfo = {
      8: {title: 'Zulu Portal', team: 'R' as const, level: 7},
      5: {title: 'Alpha Portal', team: 'E' as const, level: 4},
      9: {title: 'Beta Portal', team: 'M' as const, level: 1},
    };

    expect(filterAndSortDrawToolsMarkersForDisplay(
      [unlabeledMarker, lowMarker, namedMarker],
      markerInfo,
      'all',
      'created',
    ).map((item) => item.storageIndex)).toEqual([5, 8, 9]);
    expect(filterAndSortDrawToolsMarkersForDisplay(
      [lowMarker, namedMarker, unlabeledMarker],
      markerInfo,
      'all',
      'level',
    ).map((item) => item.storageIndex)).toEqual([8, 5, 9]);
    expect(filterAndSortDrawToolsMarkersForDisplay(
      [lowMarker, unlabeledMarker, namedMarker],
      markerInfo,
      'all',
      'name',
    ).map((item) => item.storageIndex)).toEqual([5, 9, 8]);
  });

  it('matches marker portal metadata by E6 coordinates', () => {
    expect(getDrawToolsMarkerPortalInfo(marker, [{
      guid: 'portal-1',
      title: 'Portal One',
      team: 'R',
      latE6: 52100000,
      lngE6: 4200000,
      level: 6,
      health: 100,
      resCount: 8,
      links: {in: 0, out: 0, count: 0},
      fields: 0,
      ap: {friendlyAp: 0, enemyAp: 0, destroyAp: 0, destroyResoAp: 0, captureAp: 0, reclaimAp: 0},
      history: {visited: false, captured: false, scoutControlled: false},
      mission: false,
      ornaments: 0,
      artifacts: 0,
    }])).toEqual({
      title: 'Portal One',
      team: 'R',
      level: 6,
    });
  });

  it('falls back to cached marker portal metadata and refreshes it with newer loaded portal data', () => {
    const oldCache = mergeDrawToolsMarkerPortalInfoCache({}, [{
      guid: 'portal-1',
      title: 'Old Portal',
      team: 'R',
      latE6: 52100000,
      lngE6: 4200000,
      level: 5,
      health: 100,
      resCount: 8,
      links: {in: 0, out: 0, count: 0},
      fields: 0,
      ap: {friendlyAp: 0, enemyAp: 0, destroyAp: 0, destroyResoAp: 0, captureAp: 0, reclaimAp: 0},
      history: {visited: false, captured: false, scoutControlled: false},
      mission: false,
      ornaments: 0,
      artifacts: 0,
    }]);

    expect(getDrawToolsMarkerPortalInfo(marker, [], oldCache)).toEqual({
      title: 'Old Portal',
      team: 'R',
      level: 5,
    });

    const refreshedCache = mergeDrawToolsMarkerPortalInfoCache(oldCache, [{
      guid: 'portal-1',
      title: 'Updated Portal',
      team: 'E',
      latE6: 52100000,
      lngE6: 4200000,
      level: 8,
      health: 100,
      resCount: 8,
      links: {in: 0, out: 0, count: 0},
      fields: 0,
      ap: {friendlyAp: 0, enemyAp: 0, destroyAp: 0, destroyResoAp: 0, captureAp: 0, reclaimAp: 0},
      history: {visited: false, captured: false, scoutControlled: false},
      mission: false,
      ornaments: 0,
      artifacts: 0,
    }]);

    expect(getDrawToolsMarkerPortalInfo(marker, [], refreshedCache)).toEqual({
      title: 'Updated Portal',
      team: 'E',
      level: 8,
    });
  });

  it('formats link endpoint labels from loaded or cached portal metadata', () => {
    const cache = mergeDrawToolsMarkerPortalInfoCache({}, [{
      guid: 'portal-start',
      title: 'Start Portal',
      team: 'E',
      latE6: 52000000,
      lngE6: 4000000,
      level: 7,
      health: 100,
      resCount: 8,
      links: {in: 0, out: 0, count: 0},
      fields: 0,
      ap: {friendlyAp: 0, enemyAp: 0, destroyAp: 0, destroyResoAp: 0, captureAp: 0, reclaimAp: 0},
      history: {visited: false, captured: false, scoutControlled: false},
      mission: false,
      ornaments: 0,
      artifacts: 0,
    }]);

    expect(getDrawToolsLinkEndpointLabels(link, [{
      guid: 'portal-end',
      title: 'End Portal',
      team: 'R',
      latE6: 54000000,
      lngE6: 6000000,
      level: 6,
      health: 100,
      resCount: 8,
      links: {in: 0, out: 0, count: 0},
      fields: 0,
      ap: {friendlyAp: 0, enemyAp: 0, destroyAp: 0, destroyResoAp: 0, captureAp: 0, reclaimAp: 0},
      history: {visited: false, captured: false, scoutControlled: false},
      mission: false,
      ornaments: 0,
      artifacts: 0,
    }], cache)).toEqual({
      from: 'Start Portal',
      to: 'End Portal',
    });
  });

  it('removes app-only storage indices before exporting IITC Draw Tools JSON', () => {
    expect(stripDrawToolsStorageIndex(marker)).toEqual({
      type: 'marker',
      latLng: {lat: 52.1, lng: 4.2},
      color: '#ffffff',
      label: 'Target',
    });
    expect(stripDrawToolsStorageIndex(link)).toEqual({
      type: 'polyline',
      latLngs: [
        {lat: 52, lng: 4},
        {lat: 54, lng: 6},
      ],
      color: '#a24ac3',
    });
  });

  it('keeps only supported Draw Tools item kinds for import', () => {
    expect(isSupportedDrawToolsItem({type: 'marker', latLng: {lat: 1, lng: 2}})).toBe(true);
    expect(isSupportedDrawToolsItem({type: 'polyline', latLngs: [{lat: 1, lng: 2}]})).toBe(true);
    expect(isSupportedDrawToolsItem({type: 'polygon', latLngs: [{lat: 1, lng: 2}]})).toBe(false);
  });

  it('filters and serializes items by type for copy action', () => {
    const jsonAll = filterAndSerializeDrawToolsItems([marker, link]);
    const imported = prepareDrawToolsImport(jsonAll);
    expect(imported.supportedItems).toEqual([stripDrawToolsStorageIndex(marker), stripDrawToolsStorageIndex(link)]);
    expect(imported.skippedCount).toBe(0);
    const jsonMarkers = filterAndSerializeDrawToolsItems([marker, link], 'marker');
    expect(jsonMarkers).toContain('Target');
    const jsonLinks = filterAndSerializeDrawToolsItems([marker, link], 'polyline');
    expect(jsonLinks).not.toContain('Target');
  });

  it('prepares imported JSON and filters out unsupported items', () => {
    const rawJson = JSON.stringify([
      {type: 'marker', latLng: {lat: 10, lng: 20}, color: '#ffffff', label: 'Imported'},
      {type: 'polygon', latLngs: [{lat: 1, lng: 2}, {lat: 3, lng: 4}]},
    ]);
    const prep = prepareDrawToolsImport(rawJson);
    expect(prep.supportedCount).toBe(1);
    expect(prep.skippedCount).toBe(1);
    expect(prep.supportedJson).toContain('Imported');

    expect(() => prepareDrawToolsImport(JSON.stringify([{type: 'polygon', latLngs: [{lat: 1, lng: 2}, {lat: 3, lng: 4}]}]))).toThrow(
      'no supported links or markers',
    );
  });
});
