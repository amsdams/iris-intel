// Illustrative Intel data over Amsterdam. These accounts, events, missions, and scores are synthetic.
export const fixtureAppId = 'io.github.amsdams.iris.mapfixture';
export const view = {lat: 52.3745, lng: 4.8851, zoom: 16};
export const demoTime = Date.UTC(2026, 11, 9, 19, 30);
export const photoPath = '/__iris_preview__/westerkerk.jpg';
const missionIcon = '/__iris_preview__/canal-walk.svg';

export const missionBadge = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">'
  + '<rect width="64" height="64" rx="12" fill="#104553"/>'
  + '<path d="M8 49 24 23 37 35 55 15" fill="none" stroke="#a5eff0" stroke-width="4"/>'
  + '<g fill="#61d9df"><circle cx="8" cy="49" r="5"/><circle cx="24" cy="23" r="5"/>'
  + '<circle cx="55" cy="15" r="5"/></g></svg>';

export const missionMetrics = {
  'like.png': '<path d="M4 10h3v9H4zm3 0 4-6h3v5h5l1 2-2 8H7Z"/>',
  'time.png': '<circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2"/>',
  'players.png': '<circle cx="12" cy="8" r="3"/><path d="M6 19v-2a6 6 0 0 1 12 0v2Z"/>',
};

const player = {
  nickname: 'DemoBlue', team: 'RESISTANCE', verified_level: 10, ap: 5_820_000,
  min_ap_for_current_level: 4_000_000, min_ap_for_next_level: 6_000_000,
  energy: 8_720, xm_capacity: 11_500, available_invites: 5,
};

export function intelPage(shot, android) {
  const browserAssets = android ? '' : `
    <meta name="iitc-iris-asset-base" content="/">
    <link rel="stylesheet" href="/leaflet.css">
    <link rel="stylesheet" href="/iitc-iris.css">`;
  return `<!doctype html><html lang="en"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <style>html, body { margin: 0; height: 100%; }</style>
    <title>IRIS screenshot fixture</title>
    ${browserAssets}
    <body><script>
      window.PLAYER = ${JSON.stringify(player)};
      window.niantic_params = {CURRENT_VERSION: 'screenshot-fixture'};
      document.cookie = 'csrftoken=screenshot-fixture';
      localStorage.setItem('iitc-iris:ui-theme', ${JSON.stringify(shot.theme)});
      localStorage.setItem('iitc-iris:base-layer', ${JSON.stringify(shot.theme === 'dark' ? 'openfreemap-dark' : 'openfreemap-positron')});
      localStorage.setItem('iitc-iris:map-view', JSON.stringify(${JSON.stringify(view)}));
      localStorage.setItem('iitc-iris:active-sheet', 'map');
      localStorage.removeItem('iitc-iris:side-panel');
    </script>${android ? '' : '<script src="/content.js"></script>'}</body></html>`;
}

const positions = [
  [-145, -290, 'E'], [5, -323, 'E'], [145, -255, 'E'], [84, -160, 'E'],
  [-135, -120, 'E'], [-5, -215, 'E'], [-62, -84, 'R'], [117, -45, 'R'],
  [-110, 95, 'R'], [4, 140, 'R'], [145, 160, 'R'], [28, 280, 'R'],
  [-150, 218, 'R'], [152, 325, 'M'], [151, 253, 'M'], [182, 178, 'M'],
  [-150, -220, 'N'], [73, -257, 'N'], [-32, -151, 'N'], [172, -180, 'N'],
  [-20, 24, 'N'], [-138, 32, 'N'], [70, 53, 'N'], [143, 56, 'N'],
  [-162, 150, 'N'], [-63, 220, 'N'], [-106, 306, 'N'], [103, 251, 'N'],
  [-75, -310, 'E'], [37, -114, 'E'], [-60, 75, 'R'], [26, 197, 'R'],
];
const degreesPerPixel = 360 / (256 * 2 ** view.zoom);
const names = {3: 'Canal Bridge', 6: 'Westerkerk', 7: 'Canal Mural', 8: 'Westermarkt', 9: 'Canal Steps', 12: 'Jordaan Corner'};
const portals = positions.map(([x, y, team], index) => ({
  guid: `demo-${index}`, team,
  latE6: Math.round((view.lat - y * degreesPerPixel * Math.cos(view.lat * Math.PI / 180)) * 1e6),
  lngE6: Math.round((view.lng + x * degreesPerPixel) * 1e6),
  title: names[index] ?? `Canal Landmark ${index + 1}`,
  level: team === 'N' ? 0 : 3 + index % 5,
}));
export const featuredPortal = portals[6];
export const portalCount = portals.length;

const links = [
  [0, 1], [1, 2], [0, 5], [0, 4], [1, 5], [5, 2], [5, 3], [5, 4], [4, 3], [2, 3], [28, 5], [3, 29],
  [6, 7], [6, 8], [6, 9], [7, 9], [7, 10], [8, 9], [8, 12], [9, 10], [9, 11], [10, 11], [11, 12],
  [9, 12], [6, 30], [31, 11], [31, 10], [13, 14], [14, 15],
];
const fields = [
  [0, 1, 5], [1, 2, 5], [2, 3, 5], [3, 4, 5], [0, 4, 5], [6, 7, 9],
  [6, 8, 9], [7, 9, 10], [9, 10, 11], [9, 11, 12], [8, 9, 12],
];
const endpoint = ({guid, latE6, lngE6}) => [guid, latE6, lngE6];
const portalTuple = ({team, latE6, lngE6, level, title, guid}, origin) =>
  ['p', team, latE6, lngE6, level, team === 'N' ? 0 : 82, team === 'N' ? 0 : 8,
    guid === featuredPortal.guid ? origin + photoPath : '', title, [], false, false, null, demoTime];
const linkTuples = links.map(([a, b], index) =>
  [`demo-link-${index}`, demoTime, ['e', portals[a].team, ...endpoint(portals[a]), ...endpoint(portals[b])]]);
const fieldTuples = fields.map((indices, index) =>
  [`demo-field-${index}`, demoTime, ['r', portals[indices[0]].team, indices.map(i => endpoint(portals[i]))]]);

function activity(index, name, team, action, portal) {
  return [`demo-event-${index}`, demoTime - index * 95_000, {plext: {
    text: [name, action, portal.title].join(' '), categories: 1, team, plextType: 'SYSTEM_BROADCAST',
    markup: [['PLAYER', {plain: name, team}], ['TEXT', {plain: ` ${action} `}],
      ['PORTAL', {guid: portal.guid, name: portal.title, latE6: portal.latE6, lngE6: portal.lngE6}]],
  }}];
}

const comm = [
  activity(1, 'DemoBlue', 'RESISTANCE', 'captured', portals[6]),
  activity(2, 'DemoGreen', 'ENLIGHTENED', 'deployed a Resonator on', portals[3]),
  activity(3, 'DemoBlue', 'RESISTANCE', 'captured', portals[9]),
  activity(4, 'DemoGreen', 'ENLIGHTENED', 'captured', portals[3]),
];
const missionTitles = ['Jordaan canal walk', 'Bridges of the Grachtengordel', 'Around the Westerkerk', 'Toward the Nine Streets'];
const key = (portal, index) => [`key-${portal.guid}-${index}`, demoTime, {
  resource: {resourceType: 'PORTAL_LINK_KEY', resourceRarity: 'VERY_COMMON'},
  portalCoupler: {portalGuid: portal.guid, portalTitle: portal.title},
}];
const gear = (id, resourceType, count, minLevel, levels) => Array.from({length: count}, (_, index) =>
  [`${id}-${index}`, demoTime, {resourceWithLevels: {resourceType, level: minLevel + index % levels}}]);
const items = [
  ...[6, 3, 8, 9, 7, 12].flatMap((portal, index) =>
    Array.from({length: [3, 8, 7, 5, 5, 4][index]}, (_, n) => key(portals[portal], n))),
  ...gear('reso', 'EMITTER_A', 128, 5, 4), ...gear('xmp', 'EMP_BURSTER', 186, 6, 3),
  ...Array.from({length: 12}, (_, n) => [`shield-${n}`, demoTime, {resource: {resourceType: 'RES_SHIELD', resourceRarity: 'RARE'}}]),
  ['capsule', demoTime, {resource: {resourceType: 'KEY_CAPSULE'}, moniker: {differentiator: 'WALK'},
    container: {currentCapacity: 100, currentCount: 4, stackableItems: [{
      itemGuids: ['stored-1', 'stored-2', 'stored-3', 'stored-4'], exampleGameEntity: key(portals[3], 'stored'),
    }]}}],
];

export function intelResponses(origin) {
  const summaries = new Map(portals.map(portal => [portal.guid, portalTuple(portal, origin)]));
  const entities = [...Array.from(summaries, ([guid, tuple]) => [guid, demoTime, tuple]), ...linkTuples, ...fieldTuples];
  const waypoints = [3, 7, 6, 8, 12, 9].map(index => {
    const {guid, title, latE6, lngE6} = portals[index];
    return [false, guid, title, 1, 1, ['p', title, latE6, lngE6]];
  });
  return {
    getEntities: ({tileKeys}) => ({map: Object.fromEntries(tileKeys.map(tile => [tile, {gameEntities: entities}]))}),
    getArtifactPortals: () => ({}),
    getHasActiveSubscription: () => true,
    getInventory: () => items,
    getTopMissionsInBounds: () => missionTitles.map((title, index) =>
      [`walk-${index}`, title, origin + missionIcon, 950_000 - index * 24_000, (21 + index * 7) * 60_000]),
    getMissionDetails: ({guid}) => [guid, missionTitles[0], 'Follow the canals past Westerkerk and the bridges of the Jordaan.',
      'DemoBlue', 'RESISTANCE', 950_000, 1_260_000, 84, 1, waypoints, origin + missionIcon],
    getGameScore: () => ['1672390', '1954172'],
    getRegionScoreDetails: () => ({
      regionName: 'Amsterdam demo cell', gameScore: ['18240', '22615'],
      scoreHistory: [['1', '8200', '10100'], ['2', '10600', '17400'], ['3', '15300', '16900'], ['4', '18240', '22615']],
      topAgents: [{nick: 'DemoBlue', team: 'RESISTANCE'}, {nick: 'DemoGreen', team: 'ENLIGHTENED'},
        {nick: 'DemoIndigo', team: 'RESISTANCE'}, {nick: 'DemoFern', team: 'ENLIGHTENED'}],
    }),
    getPortalDetails: ({guid}) => {
      const summary = summaries.get(guid);
      return summary ? [...summary, [
        ['DemoBlue', 'RES_SHIELD', 'RARE', {MITIGATION: '40', REMOVAL_STICKINESS: '150000'}],
        ['DemoBlue', 'HEATSINK', 'RARE', {HACK_SPEED: '500000'}], null, null,
      ], [8, 7, 6, 6, 5, 5, 4, 4].map(level => ['DemoBlue', level, level * 600]), 'DemoBlue', null, 0] : false;
    },
    getPlexts: ({minTimestampMs, maxTimestampMs, ascendingTimestampOrder}) => {
      const messages = comm.filter(([, time]) => time >= minTimestampMs && (maxTimestampMs < 0 || time <= maxTimestampMs));
      return ascendingTimestampOrder ? messages.reverse() : messages;
    },
  };
}
