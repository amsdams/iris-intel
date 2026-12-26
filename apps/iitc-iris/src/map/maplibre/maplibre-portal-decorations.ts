import {Marker} from 'maplibre-gl';
import type {IitcIrisLayerSettings, IitcIrisRenderPortal} from '../../messages';
import {createEmptyOrnamentDiagnostics, getPortalDecorations, loadOrnamentVisibilitySettings, type Decoration,
  type OrnamentDiagnostics} from '../entities/portal-decoration-specs';
import type {MapLibreBackend} from './maplibre-backend';

export function createMapLibrePortalDecorations(getBackend: () => MapLibreBackend | undefined,
  getRadius: (level: number | undefined, isPlaceholder: boolean) => number): {
  render: (portals: IitcIrisRenderPortal[], settings: IitcIrisLayerSettings) => OrnamentDiagnostics;
  clear: () => void;
} {
  const markers = new Map<string, {marker: Marker; image: HTMLImageElement; decoration: Decoration}>();

  function sync(backend: MapLibreBackend, kind: 'ornaments' | 'artifacts', decorations: Decoration[], keep: Set<string>): void {
    for (const decoration of decorations) {
      const key = `${kind}:${decoration.guid}`;
      keep.add(key);
      let entry = markers.get(key);
      if (!entry) {
        const image = document.createElement('img');
        image.alt = '';
        image.draggable = false;
        image.className = 'iitc-iris-maplibre-portal-decoration';
        const marker = new Marker({element: image});
        entry = {image, marker, decoration};
        markers.set(key, entry);
        updateMarker(entry, decoration);
        marker.addTo(backend.map);
        continue;
      }
      const previous = entry.decoration;
      if (previous.latE6 !== decoration.latE6 || previous.lngE6 !== decoration.lngE6 || previous.url !== decoration.url ||
        previous.anchorX !== decoration.anchorX || previous.anchorY !== decoration.anchorY || previous.size !== decoration.size ||
        previous.opacity !== decoration.opacity || previous.zIndexOffset !== decoration.zIndexOffset) updateMarker(entry, decoration);
      entry.decoration = decoration;
    }
  }

  function updateMarker({marker, image}: {marker: Marker; image: HTMLImageElement}, decoration: Decoration): void {
    if (image.getAttribute('src') !== decoration.url) image.src = decoration.url;
    image.width = decoration.size;
    image.height = decoration.size;
    image.style.opacity = String(decoration.opacity);
    image.style.zIndex = String(decoration.zIndexOffset);
    marker.setOffset([decoration.size / 2 - decoration.anchorX, decoration.size / 2 - decoration.anchorY]);
    marker.setLngLat([decoration.lngE6 / 1e6, decoration.latE6 / 1e6]);
  }

  function removeUnused(keep: Set<string>): void {
    for (const [key, {marker}] of markers) {
      if (keep.has(key)) continue;
      marker.remove();
      markers.delete(key);
    }
  }

  return {
    render(portals, settings): OrnamentDiagnostics {
      const diagnostics = createEmptyOrnamentDiagnostics();
      const backend = getBackend();
      if (!backend) return diagnostics;
      const keep = new Set<string>();
      if (settings.ornaments || settings.artifacts) {
        const {artifacts, ornaments} = getPortalDecorations(portals, settings, backend.getZoom(), getRadius,
          loadOrnamentVisibilitySettings(), diagnostics);
        sync(backend, 'ornaments', ornaments, keep);
        sync(backend, 'artifacts', artifacts, keep);
      }
      removeUnused(keep);
      return diagnostics;
    },
    clear: () => removeUnused(new Set()),
  };
}
