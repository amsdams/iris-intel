import {getIitcPortalsListApGain} from '@iris/iitc-core';
import type {IitcIrisPortalInsights, IitcIrisRenderEntities, IitcIrisRenderPortal} from '../../messages';

export const DEFAULT_PORTAL_INSIGHTS: IitcIrisPortalInsights = {
  badge: 'off',
  factionScope: 'all',
  linkDirection: 'all',
  minLinks: 0,
  minFields: 0,
  minAp: 0,
  maxHealth: 100,
  missingResonators: false,
};

export interface PortalTopology {
  incoming: number;
  outgoing: number;
  fields: number;
}

const EMPTY_TOPOLOGY: Readonly<PortalTopology> = {incoming: 0, outgoing: 0, fields: 0};
const AP_BADGE_FORMAT = new Intl.NumberFormat(undefined, {notation: 'compact', maximumFractionDigits: 1});

export function indexPortalTopology({links, fields}: IitcIrisRenderEntities): ReadonlyMap<string, PortalTopology> {
  const index = new Map<string, PortalTopology>();
  function increment(guid: string | undefined, metric: keyof PortalTopology): void {
    if (!guid) return;
    let topology = index.get(guid);
    if (!topology) {
      topology = {...EMPTY_TOPOLOGY};
      index.set(guid, topology);
    }
    topology[metric]++;
  }
  for (const link of links) {
    increment(link.oGuid, 'outgoing');
    increment(link.dGuid, 'incoming');
  }
  for (const field of fields) {
    if (field.points.length !== 3) continue;
    for (const guid of new Set(field.points.map(point => point.guid))) increment(guid, 'fields');
  }
  return index;
}

export function hasPortalInsightFilters(settings?: IitcIrisPortalInsights): boolean {
  return !!settings && Boolean((settings.factionScope && settings.factionScope !== 'all') ||
    settings.minLinks || settings.minFields || settings.minAp ||
    settings.maxHealth < 100 || settings.missingResonators);
}

function getLinkCount(topology: PortalTopology, direction: IitcIrisPortalInsights['linkDirection']): number {
  return direction === 'all' ? topology.incoming + topology.outgoing : topology[direction];
}

function matchesFactionScope(portal: IitcIrisRenderPortal, scope: IitcIrisPortalInsights['factionScope'] = 'all',
  playerTeam?: IitcIrisRenderPortal['team']): boolean {
  const knownFaction = playerTeam === 'R' || playerTeam === 'E';
  if (scope === 'friendly') return knownFaction && playerTeam === portal.team;
  if (scope === 'opposing') return portal.team === 'M' || (knownFaction && portal.team !== 'N' && playerTeam !== portal.team);
  return true;
}

function getAttackAp(portal: IitcIrisRenderPortal, topology: PortalTopology): number | undefined {
  if (portal.isPlaceholder || portal.resCount === undefined || portal.team === 'N') return undefined;
  return getIitcPortalsListApGain(portal.resCount, topology.incoming + topology.outgoing, topology.fields, portal.team).enemyAp;
}

export function matchesPortalInsights(portal: IitcIrisRenderPortal, settings: IitcIrisPortalInsights,
  topology: PortalTopology = EMPTY_TOPOLOGY, playerTeam?: IitcIrisRenderPortal['team']): boolean {
  return matchesFactionScope(portal, settings.factionScope, playerTeam) &&
    getLinkCount(topology, settings.linkDirection) >= settings.minLinks &&
    topology.fields >= settings.minFields &&
    (!settings.minAp || (getAttackAp(portal, topology) ?? 0) >= settings.minAp) &&
    (settings.maxHealth === 100 || (!portal.isPlaceholder && portal.team !== 'N' &&
      portal.health !== undefined && portal.health < settings.maxHealth)) &&
    (!settings.missingResonators || (!portal.isPlaceholder && portal.team !== 'N' &&
      portal.resCount !== undefined && portal.resCount < 8));
}

export function getPortalInsightBadge(portal: IitcIrisRenderPortal, settings: IitcIrisPortalInsights,
  topology: PortalTopology = EMPTY_TOPOLOGY, playerTeam?: IitcIrisRenderPortal['team']): string | undefined {
  if (!matchesFactionScope(portal, settings.factionScope, playerTeam)) return undefined;
  if (settings.badge === 'links') {
    const count = getLinkCount(topology, settings.linkDirection);
    if (count > 0) return `${count}${{all: 'L', incoming: '↓', outgoing: '↑'}[settings.linkDirection]}`;
  }
  if (settings.badge === 'fields' && topology.fields > 0) return `${topology.fields}F`;
  if (settings.badge === 'ap') {
    const ap = getAttackAp(portal, topology);
    if (ap !== undefined) return `${AP_BADGE_FORMAT.format(ap)} AP`;
  }
  if (settings.badge === 'deployAp' && (playerTeam === 'R' || playerTeam === 'E') &&
      portal.team === playerTeam && !portal.isPlaceholder && portal.resCount !== undefined &&
      portal.resCount > 0 && portal.resCount < 8) {
    const {friendlyAp} = getIitcPortalsListApGain(portal.resCount, 0, 0);
    return `${AP_BADGE_FORMAT.format(friendlyAp)} AP`;
  }
  return undefined;
}
