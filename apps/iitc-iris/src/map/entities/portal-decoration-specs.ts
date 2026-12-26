import {getIitcOrnamentDefinition, isIitcExcludedOrnament, parseIitcOrnamentVisibilitySettings, type IitcOrnamentVisibilitySettings} from '@iris/iitc-core';
import type {IitcIrisRenderPolicy, IitcIrisRenderPortal} from '../../messages';
import {getPortalMarkerScale} from './portal-marker-style';
import type {PortalImage} from './portal-image-canvas';

export interface Decoration extends PortalImage {guid: string; latE6: number; lngE6: number}

export interface OrnamentDiagnostics {
  drawnMarkers: number;
  hiddenMarkers: number;
  types: Record<string, number>;
}

export function createEmptyOrnamentDiagnostics(): OrnamentDiagnostics {
  return {
    drawnMarkers: 0,
    hiddenMarkers: 0,
    types: {},
  };
}

export function loadOrnamentVisibilitySettings(): IitcOrnamentVisibilitySettings {
  let excludedOrnaments: unknown;
  let knownOrnaments: unknown;
  let layerGroupDisplayed: unknown;
  try {
    const rawExcluded = window.localStorage.getItem('excludedOrnaments');
    excludedOrnaments = rawExcluded ? JSON.parse(rawExcluded) : [];
  } catch {
    excludedOrnaments = [];
  }
  try {
    const rawKnown = window.localStorage.getItem('knownOrnaments');
    knownOrnaments = rawKnown ? JSON.parse(rawKnown) : {};
  } catch {
    knownOrnaments = {};
  }
  try {
    const rawLayers = window.localStorage.getItem('ingress.intelmap.layergroupdisplayed');
    layerGroupDisplayed = rawLayers ? JSON.parse(rawLayers) : {};
  } catch {
    layerGroupDisplayed = {};
  }
  return parseIitcOrnamentVisibilitySettings({
    excludedOrnaments,
    knownOrnaments,
    layerGroupDisplayed,
  });
}


export function getPortalDecorations(portals: IitcIrisRenderPortal[], renderPolicy: Pick<IitcIrisRenderPolicy, 'artifacts' | 'ornaments'>,
  zoom: number, getPortalRadius: (level: number | undefined, isPlaceholder: boolean) => number,
  ornamentVisibility: IitcOrnamentVisibilitySettings, ornamentDiagnostics: OrnamentDiagnostics,
): {artifacts: Decoration[]; ornaments: Decoration[]} {
  const artifacts: Decoration[] = [];
  if (renderPolicy.artifacts) {
    for (const portal of portals) {
      if (portal.isPlaceholder || !portal.artifacts?.length) continue;
      for (const [index, artifact] of portal.artifacts.entries()) {
        const isTarget = artifact.role === 'target';
        const size = isTarget ? 50 : 30;
        const suffix = isTarget ? 'shard_target' : 'shard';
        artifacts.push({guid: JSON.stringify([portal.guid, index]), latE6: portal.latE6, lngE6: portal.lngE6,
          url: `https://commondatastorage.googleapis.com/ingress.com/img/map_icons/marker_images/${artifact.type}_${suffix}.png`,
          size, anchorX: size / 2, anchorY: size / 2, opacity: isTarget ? 1 : 0.6,
          zIndexOffset: isTarget ? 1200 : 1100, order: artifacts.length});
      }
    }
  }

  const ornaments: Decoration[] = [];
  if (renderPolicy.ornaments) {
    const size = Math.round(60 * getPortalMarkerScale(zoom));
    for (const portal of portals) {
      if (!portal.ornaments?.length) continue;
      const radius = getPortalRadius(portal.level, portal.isPlaceholder);
      for (const [index, ornament] of portal.ornaments.entries()) {
        ornamentDiagnostics.types[ornament] = (ornamentDiagnostics.types[ornament] ?? 0) + 1;
        if (isIitcExcludedOrnament(ornament, ornamentVisibility)) {
          ornamentDiagnostics.hiddenMarkers += 1;
          continue;
        }
        ornamentDiagnostics.drawnMarkers += 1;
        const definition = getIitcOrnamentDefinition(ornament);
        const offset = definition?.url && definition.offset ? definition.offset : [0, 0];
        ornaments.push({guid: JSON.stringify([portal.guid, index]), latE6: portal.latE6, lngE6: portal.lngE6,
          url: definition?.url ?? `https://commondatastorage.googleapis.com/ingress.com/img/map_icons/marker_images/${ornament}.png`,
          size, anchorX: size * offset[0] + size / 2, anchorY: size * offset[1] + size / 2,
          opacity: definition?.opacity ?? 0.6, zIndexOffset: Math.round(radius), order: ornaments.length});
      }
    }
  }
  return {artifacts, ornaments};
}
