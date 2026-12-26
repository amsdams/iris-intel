export const PORTAL_LEVEL_GLYPH_SIZE = 36;

/** Rasterize the shared 10px level number and its halo at the renderer's pixel ratio. */
export function createPortalLevelGlyph(level: number, scale: number): HTMLCanvasElement {
  const glyph = document.createElement('canvas');
  glyph.width = glyph.height = PORTAL_LEVEL_GLYPH_SIZE * scale;
  const ctx = glyph.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is unavailable for portal level labels');
  ctx.scale(scale, scale);
  ctx.font = '700 10px monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#000';
  ctx.shadowColor = '#000';
  const x = PORTAL_LEVEL_GLYPH_SIZE / 2;
  const y = x + 3;
  for (const blur of [10, 2, 1]) {
    ctx.shadowBlur = blur * scale;
    ctx.fillText(String(level), x, y);
  }
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffb';
  ctx.fillText(String(level), x, y);
  return glyph;
}
