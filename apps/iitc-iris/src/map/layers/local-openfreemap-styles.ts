import type {ExpressionSpecification, LayerSpecification, StyleSpecification} from 'maplibre-gl';

const source = 'openmaptiles';
const line: ExpressionSpecification = ['match', ['geometry-type'], ['LineString', 'MultiLineString'], true, false];
const station: ExpressionSpecification = ['any',
  ['all', ['==', ['get', 'class'], 'railway'],
    ['match', ['get', 'subclass'], ['station', 'halt', 'tram_stop', 'subway', 'subway_entrance'], true, false]],
  ['==', ['get', 'subclass'], 'ferry_terminal'],
];

const light = {
  ground: '#f5f4ef', vegetation: '#edf0e7', parks: '#e9ede3', water: '#dcecf0', waterways: '#cddfe5',
  buildings: '#e8e5df', roads: '#c9c8c2', placeText: '#6a6b68', rail: '#614274', serviceRail: '#918399',
  tram: '#a35117', metro: '#875683', ferry: '#19796f', stationText: '#4e385c',
  labelHalo: '#f9f8f4', stationStroke: '#ffffff',
};
const dark: typeof light = {
  ground: '#20252d', vegetation: '#28332f', parks: '#2b3932', water: '#182c3a', waterways: '#2e4757',
  buildings: '#2c323b', roads: '#48515b', placeText: '#a9b0b9', rail: '#cdb1e9', serviceRail: '#887b94',
  tram: '#edac6f', metro: '#b99bd2', ferry: '#67bfb0', stationText: '#e3d6eb',
  labelHalo: '#20252d', stationStroke: '#20252d',
};

function openFreeMapContext(name: string, attribution: string, colors: typeof light): StyleSpecification {
  return {
    version: 8,
    name,
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: {[source]: {type: 'vector', url: 'https://tiles.openfreemap.org/planet', attribution}},
    layers: [
      {id: 'context-background', type: 'background', paint: {'background-color': colors.ground}},
      {id: 'context-vegetation', type: 'fill', source, 'source-layer': 'landcover',
        filter: ['match', ['get', 'class'], ['grass', 'wood'], true, false], paint: {'fill-color': colors.vegetation}},
      {id: 'context-parks', type: 'fill', source, 'source-layer': 'park', paint: {'fill-color': colors.parks}},
      {id: 'context-water', type: 'fill', source, 'source-layer': 'water', paint: {'fill-color': colors.water}},
      {id: 'context-waterways', type: 'line', source, 'source-layer': 'waterway', minzoom: 9, filter: line,
        paint: {'line-color': colors.waterways, 'line-width': ['interpolate', ['linear'], ['zoom'], 9, 0.5, 17, 2.2]}},
      {id: 'context-buildings', type: 'fill', source, 'source-layer': 'building', minzoom: 14,
        paint: {'fill-color': colors.buildings}},
      {id: 'context-roads', type: 'line', source, 'source-layer': 'transportation', minzoom: 5,
        filter: ['all', line, ['match', ['get', 'class'],
          ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service', 'path', 'bridge', 'pier'],
          true, false]],
        layout: {'line-cap': 'round', 'line-join': 'round'},
        paint: {'line-color': colors.roads, 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 0.35, 12, 0.65, 18, 2.2]}},
    ],
  };
}

function placeNames(colors: typeof light): LayerSpecification {
  return {id: 'context-places', type: 'symbol', source, 'source-layer': 'place',
    filter: ['match', ['get', 'class'], ['country', 'city', 'town', 'village', 'suburb'], true, false],
    layout: {'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 12},
    paint: {'text-color': colors.placeText, 'text-halo-color': colors.ground, 'text-halo-width': 1}};
}

export function createTransitBasemapStyle(attribution: string, darkTheme = false): StyleSpecification {
  const colors = darkTheme ? dark : light;
  const style = openFreeMapContext(darkTheme ? 'IRIS Transit Dark' : 'IRIS Transit', attribution, colors);
  style.layers.push(
      {id: 'transit-rail', type: 'line', source, 'source-layer': 'transportation',
        filter: ['all', line, ['==', ['get', 'class'], 'rail']],
        layout: {'line-cap': 'round', 'line-join': 'round'},
        paint: {
          'line-color': ['case', ['has', 'service'], colors.serviceRail, colors.rail],
          'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.65, 12, 1.5, 17, 3.4],
        }},
      {id: 'transit-tram', type: 'line', source, 'source-layer': 'transportation',
        filter: ['all', line, ['==', ['get', 'class'], 'transit'], ['!=', ['get', 'subclass'], 'subway']],
        layout: {'line-cap': 'round', 'line-join': 'round'},
        paint: {'line-color': colors.tram, 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.75, 16, 3]}},
      {id: 'transit-metro', type: 'line', source, 'source-layer': 'transportation',
        filter: ['all', line, ['==', ['get', 'class'], 'transit'], ['==', ['get', 'subclass'], 'subway']],
        paint: {'line-color': colors.metro, 'line-dasharray': [2, 1.3],
          'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.75, 16, 2.6]}},
      {id: 'transit-ferry', type: 'line', source, 'source-layer': 'transportation',
        filter: ['all', line, ['==', ['get', 'class'], 'ferry']],
        paint: {'line-color': colors.ferry, 'line-dasharray': [2.5, 1.6],
          'line-width': ['interpolate', ['linear'], ['zoom'], 8, 0.7, 15, 2.4]}},
      placeNames(colors),
      {id: 'transit-station-points', type: 'circle', source, 'source-layer': 'poi', minzoom: 11,
        filter: station,
        paint: {
          'circle-color': ['match', ['get', 'subclass'], 'tram_stop', colors.tram, 'ferry_terminal', colors.ferry, colors.rail],
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, 2, 17, 4],
          'circle-stroke-color': colors.stationStroke, 'circle-stroke-width': 1.1,
        }},
      {id: 'transit-station-labels', type: 'symbol', source, 'source-layer': 'poi', minzoom: 11,
        filter: ['all', station, ['has', 'name'], ['any', ['>=', ['zoom'], 15], ['!=', ['get', 'subclass'], 'tram_stop']]],
        layout: {'text-field': ['get', 'name'], 'text-font': ['Noto Sans Bold'], 'text-size': 12,
          'text-anchor': 'top', 'text-offset': [0, 0.65], 'text-padding': 3},
        paint: {'text-color': colors.stationText, 'text-halo-color': colors.labelHalo, 'text-halo-width': 1.5}},
  );
  return style;
}

export function createExploreBasemapStyle(attribution: string): StyleSpecification {
  const style = openFreeMapContext('IRIS Explore', attribution, light);
  const walk: ExpressionSpecification = ['all', line, ['!=', ['get', 'access'], 'no'],
    ['any', ['==', ['get', 'class'], 'track'],
      ['match', ['get', 'subclass'], ['footway', 'path', 'pedestrian', 'steps', 'corridor'], true, false]]];
  const landmark: ExpressionSpecification = ['any',
    ['match', ['get', 'subclass'],
      ['artwork', 'monument', 'memorial', 'viewpoint', 'museum', 'ruins', 'park_entrance'], true, false],
    ['match', ['get', 'class'], ['park', 'castle', 'historic'], true, false],
  ];
  style.layers.push(
    {id: 'explore-pedestrian-areas', type: 'fill', source, 'source-layer': 'transportation', minzoom: 13,
      filter: ['all', ['match', ['geometry-type'], ['Polygon', 'MultiPolygon'], true, false],
        ['==', ['get', 'subclass'], 'pedestrian']],
      paint: {'fill-color': '#eadece'}},
    {id: 'explore-paths', type: 'line', source, 'source-layer': 'transportation', minzoom: 12,
      filter: ['all', walk, ['!=', ['get', 'subclass'], 'steps'], ['!=', ['get', 'brunnel'], 'bridge']],
      layout: {'line-join': 'round', 'line-cap': 'round'},
      paint: {'line-color': '#a47956', 'line-width': ['interpolate', ['linear'], ['zoom'], 12, 0.75, 17, 2.6]}},
    {id: 'explore-footbridges', type: 'line', source, 'source-layer': 'transportation', minzoom: 12,
      filter: ['all', walk, ['==', ['get', 'brunnel'], 'bridge'], ['!=', ['get', 'subclass'], 'steps']],
      layout: {'line-join': 'round', 'line-cap': 'round'},
      paint: {'line-color': '#2d766a', 'line-width': ['interpolate', ['linear'], ['zoom'], 12, 1, 17, 3]}},
    {id: 'explore-steps', type: 'line', source, 'source-layer': 'transportation', minzoom: 14,
      filter: ['all', walk, ['==', ['get', 'subclass'], 'steps']],
      paint: {'line-color': '#8d5230', 'line-dasharray': [1, 1.25],
        'line-width': ['interpolate', ['linear'], ['zoom'], 14, 1.25, 17, 2.7]}},
    placeNames(light),
    {id: 'explore-street-names', type: 'symbol', source, 'source-layer': 'transportation_name', minzoom: 15,
      filter: ['all', line, ['has', 'name'], ['match', ['get', 'class'],
        ['primary', 'secondary', 'tertiary', 'minor', 'path', 'service'], true, false]],
      layout: {'symbol-placement': 'line', 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 10},
      paint: {'text-color': '#6e6b64', 'text-halo-color': light.labelHalo, 'text-halo-width': 1}},
    {id: 'explore-landmarks', type: 'circle', source, 'source-layer': 'poi', minzoom: 13, filter: landmark,
      paint: {'circle-color': '#805638', 'circle-radius': ['interpolate', ['linear'], ['zoom'], 13, 2, 17, 4],
        'circle-stroke-color': light.stationStroke, 'circle-stroke-width': 1.1}},
    {id: 'explore-landmark-names', type: 'symbol', source, 'source-layer': 'poi', minzoom: 14,
      filter: ['all', landmark, ['has', 'name']],
      layout: {'text-field': ['get', 'name'], 'text-font': ['Noto Sans Bold'], 'text-size': 11,
        'text-anchor': 'top', 'text-offset': [0, 0.65], 'text-padding': 3},
      paint: {'text-color': '#684631', 'text-halo-color': light.labelHalo, 'text-halo-width': 1.4}},
  );
  return style;
}
