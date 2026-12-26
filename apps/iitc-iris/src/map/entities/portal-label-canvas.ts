import L from 'leaflet';
import {IitcIrisCanvas} from '../leaflet/map-canvas';
import {createPortalBadgeGlyph} from './portal-badge-glyph';
import {createPortalLevelGlyph, PORTAL_LEVEL_GLYPH_SIZE as GLYPH_SIZE} from './portal-level-glyph';

interface PortalLabelOptions extends L.CircleMarkerOptions {
  levelLabel?: number;
  keyCountLabel?: number | string;
  portalRadius?: number;
}

interface ProjectedPortalLabel extends L.CircleMarker {
  options: PortalLabelOptions;
  _point: L.Point;
  _empty: () => boolean;
}

/** Leaflet 1.9 Canvas drawing adapter; keep its private renderer seam isolated here. */
class PortalLabelCanvas extends IitcIrisCanvas {
  declare _ctx: CanvasRenderingContext2D | undefined;
  declare _drawing: boolean;
  declare _container: HTMLCanvasElement;
  private keyFont?: string;
  private readonly keyGlyphs = new Map<number | string, {canvas: HTMLCanvasElement; width: number}>();
  private readonly glyphs = new Map<number, HTMLCanvasElement>();

  _updateCircle(layer: ProjectedPortalLabel): void {
    if (!this._drawing || !this._ctx || layer._empty()) return;
    if (layer.options.keyCountLabel !== undefined) {
      const glyph = this.getKeyGlyph(layer.options.keyCountLabel);
      this._ctx.drawImage(glyph.canvas, layer._point.x + 1 - glyph.width / 2,
        layer._point.y - (layer.options.portalRadius ?? 0) - 12, glyph.width, 16);
      return;
    }
    if (layer.options.levelLabel === undefined) return;
    const glyph = this.getGlyph(layer.options.levelLabel);
    this._ctx.drawImage(glyph, layer._point.x - GLYPH_SIZE / 2, layer._point.y - GLYPH_SIZE / 2, GLYPH_SIZE, GLYPH_SIZE);
  }

  private getKeyGlyph(count: number | string): {canvas: HTMLCanvasElement; width: number} {
    const cached = this.keyGlyphs.get(count);
    if (cached) return cached;
    const glyph = createPortalBadgeGlyph(count, L.Browser.retina ? 2 : 1, this.keyFont);
    this.keyFont = glyph.font;
    // Counts are unbounded, unlike the eight level glyphs; cap the per-map cache.
    if (this.keyGlyphs.size >= 128) {
      const oldest = this.keyGlyphs.keys().next().value;
      if (oldest !== undefined) this.keyGlyphs.delete(oldest);
    }
    this.keyGlyphs.set(count, glyph);
    return glyph;
  }

  private getGlyph(level: number): HTMLCanvasElement {
    const cached = this.glyphs.get(level);
    if (cached) return cached;
    const glyph = createPortalLevelGlyph(level, L.Browser.retina ? 2 : 1);
    this.glyphs.set(level, glyph);
    return glyph;
  }
}

export function createPortalLevelCanvas(pane: string): L.Canvas {
  return createLabelCanvas(pane, 'iitc-iris-level-labels-canvas');
}

export function createPortalLevelLabel(
  latLng: [number, number], level: number, team: string, renderer: L.Canvas,
): L.CircleMarker {
  const options: PortalLabelOptions = {
    renderer, pane: renderer.options.pane,
    className: `iitc-iris-level-label iitc-iris-level-label-${team}`,
    levelLabel: level, radius: GLYPH_SIZE / 2, stroke: false, fill: false, interactive: false,
  };
  return L.circleMarker(latLng, options);
}

export function createPortalKeyCountCanvas(pane: string): L.Canvas {
  return createLabelCanvas(pane, 'iitc-iris-key-counts-canvas');
}

function createLabelCanvas(pane: string, className: string): L.Canvas {
  const renderer = new PortalLabelCanvas({pane});
  renderer.on('add', () => {
    renderer._container.classList.add(className);
    // Keep key badges above levels regardless of which overlay was enabled first.
    if (className === 'iitc-iris-level-labels-canvas') {
      const keyCanvas = renderer.getPane()?.querySelector('.iitc-iris-key-counts-canvas');
      if (keyCanvas) renderer.getPane()?.insertBefore(renderer._container, keyCanvas);
    }
  });
  return renderer;
}

export function createPortalKeyCountLabel(
  latLng: [number, number], count: number | string, portalRadius: number, renderer: L.Canvas,
): L.CircleMarker {
  const options: PortalLabelOptions = {
    renderer, pane: renderer.options.pane, className: 'iitc-iris-key-count-label',
    keyCountLabel: count, portalRadius,
    // Include the offset badge and overflowing digits in redraw/clipping bounds.
    radius: Math.ceil(Math.max(portalRadius + 12, String(count).length * 10)),
    stroke: false, fill: false, interactive: false,
  };
  return L.circleMarker(latLng, options);
}
