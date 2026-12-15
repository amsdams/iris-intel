import {describe, expect, it} from 'vitest';
import type {IitcIrisRenderEntities, IitcIrisRenderPortal} from '../../messages';
import {DEFAULT_PORTAL_INSIGHTS, getPortalInsightBadge, hasPortalInsightFilters, indexPortalTopology,
  matchesPortalInsights} from './portal-insights';

const point = {guid: 'alpha', latE6: 52000000, lngE6: 4000000};
const alpha: IitcIrisRenderPortal = {...point, team: 'E', health: 60, resCount: 6, isPlaceholder: false};
const link = {team: 'E' as const, oLatE6: 52000000, oLngE6: 4000000, dLatE6: 52001000, dLngE6: 4001000};
const entities: IitcIrisRenderEntities = {
  generation: 1,
  portals: [alpha],
  links: [
    {...link, guid: 'out', oGuid: 'alpha', dGuid: 'beta'},
    {...link, guid: 'in', oGuid: 'beta', dGuid: 'alpha'},
    {...link, guid: 'other-in', oGuid: 'gamma', dGuid: 'alpha'},
  ],
  fields: [
    {guid: 'triangle', team: 'E', points: [point, {...point, guid: 'beta'}, {...point, guid: 'gamma'}]},
    {guid: 'incomplete', team: 'E', points: [point, {...point, guid: 'beta'}]},
  ],
};

describe('portal insights', () => {
  it('counts incoming and outgoing links and only counts loaded triangular fields', () => {
    const topology = indexPortalTopology(entities).get(alpha.guid);
    expect(topology).toEqual({incoming: 2, outgoing: 1, fields: 1});
    const settings = {...DEFAULT_PORTAL_INSIGHTS, badge: 'links' as const, minLinks: 2, minFields: 1};
    expect(getPortalInsightBadge(alpha, settings, topology)).toBe('3L');
    expect(getPortalInsightBadge(alpha, {...settings, linkDirection: 'incoming'}, topology)).toBe('2↓');
    expect(getPortalInsightBadge(alpha, {...settings, badge: 'fields'}, topology)).toBe('1F');
    expect(matchesPortalInsights(alpha, {...settings, linkDirection: 'incoming'}, topology)).toBe(true);
    expect(matchesPortalInsights(alpha, {...settings, linkDirection: 'outgoing'}, topology)).toBe(false);
    expect(matchesPortalInsights(alpha, settings, indexPortalTopology({...entities, links: []}).get(alpha.guid))).toBe(false);
  });

  it('keeps default and badge-only settings unfiltered, and checks known health and resonators together', () => {
    const placeholder: IitcIrisRenderPortal = {...point, team: 'E', isPlaceholder: true};
    expect(matchesPortalInsights(placeholder, DEFAULT_PORTAL_INSIGHTS)).toBe(true);
    expect(hasPortalInsightFilters({...DEFAULT_PORTAL_INSIGHTS, badge: 'links'})).toBe(false);
    expect(getPortalInsightBadge(placeholder, {...DEFAULT_PORTAL_INSIGHTS, badge: 'links'})).toBeUndefined();

    const settings = {...DEFAULT_PORTAL_INSIGHTS, maxHealth: 75, missingResonators: true};
    expect(hasPortalInsightFilters(settings)).toBe(true);
    expect(matchesPortalInsights(alpha, settings)).toBe(true);
    expect(matchesPortalInsights(placeholder, settings)).toBe(false);
    expect(matchesPortalInsights({...alpha, health: 75}, settings)).toBe(false);
    expect(matchesPortalInsights({...alpha, resCount: undefined}, settings)).toBe(false);
    expect(matchesPortalInsights({...alpha, resCount: 8}, settings)).toBe(false);
    expect(matchesPortalInsights({...alpha, team: 'N'}, settings)).toBe(false);
  });

  it('requires known opposition for attack AP and includes Machina', () => {
    const topology = indexPortalTopology(entities).get(alpha.guid);
    const settings = {...DEFAULT_PORTAL_INSIGHTS, badge: 'ap' as const, minAp: 2500, factionScope: 'opposing' as const};
    expect(getPortalInsightBadge(alpha, settings, topology, 'R')).toMatch(/ AP$/);
    expect(getPortalInsightBadge(alpha, settings, topology, 'E')).toBeUndefined();
    expect(getPortalInsightBadge(alpha, settings, topology)).toBeUndefined();
    expect(matchesPortalInsights(alpha, settings, topology, 'R')).toBe(true);
    expect(matchesPortalInsights(alpha, settings, topology, 'E')).toBe(false);
    expect(matchesPortalInsights({...alpha, team: 'M'}, settings, topology)).toBe(true);
  });

  it('uses the same attack estimate for a friendly portal and scopes both the badge and the threshold', () => {
    const topology = indexPortalTopology(entities).get(alpha.guid);
    const settings = {...DEFAULT_PORTAL_INSIGHTS, badge: 'ap' as const, minAp: 2500};
    const friendly = {...settings, factionScope: 'friendly' as const};
    const all = {...settings, factionScope: 'all' as const};
    const estimate = getPortalInsightBadge(alpha, settings, topology, 'R');
    expect(estimate).toMatch(/ AP$/);
    expect(getPortalInsightBadge(alpha, friendly, topology, 'E')).toBe(estimate);
    expect(getPortalInsightBadge(alpha, friendly, topology, 'R')).toBeUndefined();
    expect(getPortalInsightBadge(alpha, all, topology)).toBe(estimate);
    expect(matchesPortalInsights(alpha, friendly, topology, 'E')).toBe(true);
    expect(matchesPortalInsights(alpha, friendly, topology, 'R')).toBe(false);
    expect(matchesPortalInsights({...alpha, team: 'M'}, friendly, topology, 'E')).toBe(false);
    expect(matchesPortalInsights({...alpha, team: 'M'}, all, topology, 'E')).toBe(true);
    expect(matchesPortalInsights({...alpha, team: 'N'}, all, topology, 'E')).toBe(false);
    expect(getPortalInsightBadge({...alpha, resCount: undefined}, all, topology, 'E')).toBeUndefined();
  });

  it('shows deploy AP from known open resonator slots on friendly portals', () => {
    const settings = {...DEFAULT_PORTAL_INSIGHTS, badge: 'deployAp' as const};
    const topology = indexPortalTopology(entities).get(alpha.guid);
    expect(getPortalInsightBadge(alpha, settings, topology, 'E')).toBe('500 AP');
    expect(getPortalInsightBadge({...alpha, team: 'R'}, settings, undefined, 'R')).toBe('500 AP');
    expect(getPortalInsightBadge(alpha, settings, topology, 'R')).toBeUndefined();
    expect(getPortalInsightBadge(alpha, settings, topology)).toBeUndefined();
    expect(getPortalInsightBadge({...alpha, resCount: 8}, settings, topology, 'E')).toBeUndefined();
    expect(getPortalInsightBadge({...alpha, resCount: undefined}, settings, topology, 'E')).toBeUndefined();
    expect(getPortalInsightBadge({...alpha, isPlaceholder: true}, settings, topology, 'E')).toBeUndefined();
    expect(hasPortalInsightFilters(settings)).toBe(false);
    expect(matchesPortalInsights(alpha, settings, topology, 'E')).toBe(true);
  });

  it('applies faction scope to link, field and deploy AP badges and to visibility by itself', () => {
    const topology = indexPortalTopology(entities).get(alpha.guid);
    const opposing = {...DEFAULT_PORTAL_INSIGHTS, factionScope: 'opposing' as const};
    const friendly = {...DEFAULT_PORTAL_INSIGHTS, factionScope: 'friendly' as const};
    expect(hasPortalInsightFilters(opposing)).toBe(true);
    expect(matchesPortalInsights(alpha, opposing, topology, 'E')).toBe(false);
    expect(matchesPortalInsights(alpha, opposing, topology, 'R')).toBe(true);
    expect(matchesPortalInsights(alpha, friendly, topology, 'E')).toBe(true);
    expect(matchesPortalInsights({...alpha, team: 'M'}, opposing, topology)).toBe(true);
    expect(matchesPortalInsights({...alpha, team: 'N'}, opposing, topology, 'E')).toBe(false);
    for (const [badge, label] of [['links', '3L'], ['fields', '1F'], ['deployAp', '500 AP']] as const) {
      expect(getPortalInsightBadge(alpha, {...opposing, badge}, topology, 'E')).toBeUndefined();
      expect(getPortalInsightBadge(alpha, {...friendly, badge}, topology, 'E')).toBe(label);
    }
    expect(getPortalInsightBadge(alpha, {...opposing, badge: 'links'}, topology, 'R')).toBe('3L');
    expect(getPortalInsightBadge(alpha, {...opposing, badge: 'fields'}, topology, 'R')).toBe('1F');
    expect(getPortalInsightBadge(alpha, {...opposing, badge: 'deployAp'}, topology, 'R')).toBeUndefined();
  });
});
