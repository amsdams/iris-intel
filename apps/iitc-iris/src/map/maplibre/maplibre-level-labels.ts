import type {Feature} from 'geojson';
import type {Map as MapLibreMap} from 'maplibre-gl';
import type {IitcIrisRenderPortal} from '../../messages';
import {getVisibleLevelLabelGuids} from '../entities/portal-level-numbers';
import {getPortalLevel} from '../entities/portal-marker-style';
import {createPortalLevelGlyph, PORTAL_LEVEL_GLYPH_SIZE} from '../entities/portal-level-glyph';

const levelIcon = (level: number): string => `iris-level-${level}`;

/** Reuse IRIS's collision priority in the backend's projected pixel space. */
export function createMapLibreLevelLabels(portals: readonly IitcIrisRenderPortal[],
  project: (position: [number, number]) => {x: number; y: number}): Feature[] {
  const candidates = portals.flatMap(portal => {
    if (portal.isPlaceholder || portal.level === undefined) return [];
    const coordinates: [number, number] = [portal.lngE6 / 1e6, portal.latE6 / 1e6];
    return [{guid: portal.guid, level: getPortalLevel(portal.level, false), coordinates, point: project(coordinates)}];
  });
  const visible = getVisibleLevelLabelGuids(candidates);
  return candidates.filter(item => visible.has(item.guid)).map(({guid, level, coordinates}) => ({
    type: 'Feature', id: guid, geometry: {type: 'Point', coordinates}, properties: {guid, level, icon: levelIcon(level)},
  }));
}

export function installMapLibreLevelGlyphs(map: Pick<MapLibreMap, 'addImage' | 'hasImage'>, pixelRatio: number): void {
  for (let level = 0; level <= 8; level++) {
    const icon = levelIcon(level);
    if (map.hasImage(icon)) continue;
    const glyph = createPortalLevelGlyph(level, pixelRatio);
    const size = PORTAL_LEVEL_GLYPH_SIZE * pixelRatio;
    const context = glyph.getContext('2d');
    if (context) map.addImage(icon, context.getImageData(0, 0, size, size), {pixelRatio});
  }
}
