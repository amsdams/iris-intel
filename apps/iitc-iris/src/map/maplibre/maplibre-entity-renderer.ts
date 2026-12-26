import type {Feature} from 'geojson';
import {IITC_TEAM_COLORS} from '../../iitc-colors';
import type {IitcIrisLayerSettings, IitcIrisRenderEntities, IitcIrisRenderPortal} from '../../messages';
import type {MapEntityRenderer} from '../map-backend';
import {isFieldVisibleWith, isLinkVisibleWith, isPortalVisibleWith} from '../entities/entity-visibility';
import {createEmptyOrnamentDiagnostics, type OrnamentDiagnostics} from '../entities/portal-decoration-specs';
import {getPortalMarkerStyle, getPortalRadius} from '../entities/portal-marker-style';
import type {getPortalHighlighter} from '../layers/highlighter-registry';
import {getPortalInsightBadge, hasPortalInsightFilters, indexPortalTopology, matchesPortalInsights, type PortalTopology}
  from '../layers/portal-insights';
import {getTileDebugSpecs} from '../tile-debug-style';
import type {MapLibreBackend} from './maplibre-backend';
import {createMapLibreLevelLabels} from './maplibre-level-labels';
import {feature, fromE6, line, linkPoints, polygon, position} from './maplibre-overlays';
import {createMapLibrePortalDecorations} from './maplibre-portal-decorations';

interface Options {
  getBackend: () => MapLibreBackend | undefined;
  getEntities: () => IitcIrisRenderEntities | undefined;
  getSettings: () => IitcIrisLayerSettings;
  getHighlighter: () => ReturnType<typeof getPortalHighlighter>;
  getPortalHistory: (guid: string) => IitcIrisRenderPortal['history'];
  getPortalKeyCount: (guid: string) => number | undefined;
  getPlayerTeam: () => IitcIrisRenderPortal['team'] | undefined;
}

export function createMapLibreEntityRenderer({getBackend, getEntities, getSettings, getHighlighter, getPortalHistory,
  getPortalKeyCount, getPlayerTeam}: Options): Pick<MapEntityRenderer, 'renderEntities' | 'renderTileDebug'> & {
  isPortalVisible: (portal: IitcIrisRenderPortal) => boolean;
  refreshPortalBadges: () => void;
  clearTileDebug: () => void;
  getOrnamentDiagnostics: () => OrnamentDiagnostics;
  dispose: () => void;
} {
  const topologyBySnapshot = new WeakMap<IitcIrisRenderEntities, ReturnType<typeof indexPortalTopology>>();
  let ornamentDiagnostics = createEmptyOrnamentDiagnostics();
  const radius = (level: number | undefined, placeholder: boolean): number => getPortalRadius(level, placeholder, getBackend()?.getZoom() ?? 16);
  const decorations = createMapLibrePortalDecorations(getBackend, radius);

  function getTopology(guid: string): PortalTopology | undefined {
    const entities = getEntities();
    if (!entities) return undefined;
    let topology = topologyBySnapshot.get(entities);
    if (!topology) {
      topology = indexPortalTopology(entities);
      topologyBySnapshot.set(entities, topology);
    }
    return topology.get(guid);
  }

  function isPortalVisible(portal: IitcIrisRenderPortal): boolean {
    const settings = getSettings();
    const insights = settings.portalInsights;
    return isPortalVisibleWith(settings, portal) && (!insights || !hasPortalInsightFilters(insights) ||
      matchesPortalInsights(portal, insights, getTopology(portal.guid),
        insights.factionScope && insights.factionScope !== 'all' ? getPlayerTeam() : undefined));
  }

  function portalFeature(portal: IitcIrisRenderPortal, zoom: number): Feature {
    const highlighter = getHighlighter();
    const appearance = {...getPortalMarkerStyle(portal, {
      healthFill: highlighter.healthFill === true, levelFill: highlighter.levelFill === true,
    }, zoom), ...highlighter.getStyle?.({portal, history: portal.history ?? getPortalHistory(portal.guid)})};
    return feature({type: 'Point', coordinates: position(fromE6(portal.latE6, portal.lngE6))}, {
      radius: appearance.radius - appearance.weight / 2, color: appearance.color, fillColor: appearance.fillColor,
      fillOpacity: appearance.fillOpacity, weight: appearance.weight, opacity: appearance.opacity,
    }, portal.guid);
  }

  function renderPortalBadges(backend: MapLibreBackend, portals: IitcIrisRenderPortal[]): void {
    const {portalInsights, keyCount} = getSettings();
    const badge = portalInsights && portalInsights.badge !== 'off' ? portalInsights : undefined;
    const features: Feature[] = [];
    if (badge || keyCount) {
      const playerTeam = badge && (badge.badge === 'deployAp' || (badge.factionScope && badge.factionScope !== 'all')) ? getPlayerTeam() : undefined;
      for (const portal of portals) {
        const label = badge ? getPortalInsightBadge(portal, badge, badge.badge === 'deployAp' ? undefined : getTopology(portal.guid), playerTeam)
          : getPortalKeyCount(portal.guid);
        if (label === undefined || label === 0) continue;
        features.push({type: 'Feature', id: portal.guid, geometry: {type: 'Point', coordinates: position(fromE6(portal.latE6, portal.lngE6))},
          properties: {label, icon: `iris-badge:${JSON.stringify(label)}`, offset: [1, -radius(portal.level, portal.isPlaceholder) - 4]}});
      }
    }
    backend.setFeatures('portal-badges', features);
  }

  return {
    isPortalVisible,
    renderEntities(entities): void {
      const backend = getBackend();
      if (!backend) return;
      const settings = getSettings();
      const zoom = backend.getZoom();
      const visiblePortals = entities.portals.filter(isPortalVisible);
      backend.setFeatures('portals', visiblePortals.map(portal => portalFeature(portal, zoom)));
      const badge = settings.portalInsights?.badge;
      backend.setFeatures('level-labels', settings.labels && (!badge || badge === 'off')
        ? createMapLibreLevelLabels(visiblePortals, coordinates => backend.map.project(coordinates)) : []);
      renderPortalBadges(backend, visiblePortals);
      ornamentDiagnostics = decorations.render(entities.portals, settings);
      backend.setFeatures('links', entities.links.filter(link => isLinkVisibleWith(settings, link))
        .map(link => feature(line(linkPoints(link)), {color: IITC_TEAM_COLORS[link.team]}, link.guid)));
      backend.setFeatures('fields', entities.fields.filter(field => field.points.length >= 3 && isFieldVisibleWith(settings, field))
        .map(field => feature(polygon(field.points.map(({latE6, lngE6}) => fromE6(latE6, lngE6))),
          {color: IITC_TEAM_COLORS[field.team]}, field.guid)));
    },
    refreshPortalBadges(): void {
      const backend = getBackend();
      if (backend) renderPortalBadges(backend, getEntities()?.portals.filter(isPortalVisible) ?? []);
    },
    renderTileDebug(plan, response): void {
      getBackend()?.setFeatures('tile-debug', getSettings().tiles ? getTileDebugSpecs(plan, response)
        .map(({bounds: {west, east, south, north}, color, fillOpacity}) =>
          feature({type: 'Polygon', coordinates: [[[west, south], [east, south], [east, north], [west, north], [west, south]]]},
            {color, opacity: fillOpacity})) : []);
    },
    clearTileDebug: () => getBackend()?.setFeatures('tile-debug', []),
    getOrnamentDiagnostics: () => ornamentDiagnostics,
    dispose(): void {
      decorations.clear();
      ornamentDiagnostics = createEmptyOrnamentDiagnostics();
    },
  };
}
