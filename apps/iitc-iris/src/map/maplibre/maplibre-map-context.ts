import type {IitcIrisLayerSettings, IitcIrisMissionWaypoint, IitcIrisRenderEntities, IitcIrisRenderPortal} from '../../messages';
import type {MapContextPicker, MapScreenPoint} from '../map-backend';
import {isFieldVisibleWith, isLinkVisibleWith} from '../entities/entity-visibility';
import type {MapLibreBackend} from './maplibre-backend';

export function createMapLibrePicking({getBackend, getEntities, getSettings, isPortalVisible, pickWaypoint}: {
  getBackend: () => MapLibreBackend | undefined;
  getEntities: () => IitcIrisRenderEntities | undefined;
  getSettings: () => IitcIrisLayerSettings;
  isPortalVisible: (portal: IitcIrisRenderPortal) => boolean;
  pickWaypoint: (x: number, y: number) => IitcIrisMissionWaypoint | undefined;
}): {hitTest: MapContextPicker; pickPortal: (x: number, y: number) => IitcIrisRenderPortal | undefined} {
  function pickPortal(x: number, y: number): IitcIrisRenderPortal | undefined {
    const map = getBackend()?.map;
    const entities = getEntities();
    if (!map?.getLayer('portals') || !entities) return undefined;
    const candidates = map.queryRenderedFeatures([[x - 5, y - 5], [x + 5, y + 5]], {layers: ['portals']});
    for (const hit of candidates) {
      const portal = entities.portals.find(item => item.guid === hit.properties.guid && isPortalVisible(item));
      if (portal) return portal;
    }
    return undefined;
  }

  return {
    pickPortal,
    hitTest({x, y}: MapScreenPoint): ReturnType<MapContextPicker> {
      const map = getBackend()?.map;
      if (!map) return undefined;
      const waypoint = pickWaypoint(x, y);
      if (waypoint) return {kind: 'waypoint', waypoint};
      const {lat, lng} = map.unproject([x, y]);
      const portal = pickPortal(x, y);
      if (portal) return {kind: 'portal', portal};
      const entities = getEntities();
      const settings = getSettings();
      if (entities && map.getLayer('links')) {
        for (const hit of map.queryRenderedFeatures([[x - 7, y - 7], [x + 7, y + 7]], {layers: ['links']})) {
          const link = entities.links.find(item => item.guid === hit.properties.guid && isLinkVisibleWith(settings, item));
          if (link) return {kind: 'link', link, lat, lng};
        }
      }
      if (entities && map.getLayer('fields')) {
        for (const hit of map.queryRenderedFeatures([x, y], {layers: ['fields']})) {
          const field = entities.fields.find(item => item.guid === hit.properties.guid && isFieldVisibleWith(settings, item));
          if (field) return {kind: 'field', field, lat, lng};
        }
      }
      return {kind: 'map', lat, lng};
    },
  };
}
