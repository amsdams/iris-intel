export function createPortalBadgeGlyph(count: number | string, scale: number, font?: string): {
  canvas: HTMLCanvasElement; width: number; font: string;
} {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is unavailable for key-count labels');
  if (!font) {
    const style = getComputedStyle(document.documentElement);
    font = `${style.getPropertyValue('--iitc-iris-font-extrabold').trim() || '800'} ${
      style.getPropertyValue('--iitc-iris-text-sm').trim() || '10px'} ${
      style.getPropertyValue('--iitc-iris-font-ui').trim() || 'sans-serif'}`;
  }
  ctx.font = font;
  // Preserve the 20×14 content box + 1px border; long counts may overflow the badge as before.
  const width = Math.max(22, Math.ceil(ctx.measureText(String(count)).width) + 2);
  canvas.width = width * scale;
  canvas.height = 16 * scale;
  ctx.scale(scale, scale);
  ctx.beginPath();
  const backgroundWidth = typeof count === 'string' ? width - 1 : 21;
  ctx.roundRect((width - backgroundWidth) / 2, 0.5, backgroundWidth, 15, 3.5);
  ctx.fillStyle = 'rgba(2, 10, 16, 0.88)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff';
  ctx.fillText(String(count), width / 2, 8);
  return {canvas, width, font};
}
