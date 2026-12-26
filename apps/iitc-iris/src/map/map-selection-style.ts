export const MAP_SELECTION_COLOR = '#ff9900';
export const PORTAL_SELECTION_STROKE = 4;

export function getPortalSelectionRadius(portalRadius: number): number {
  return Math.max(10, portalRadius + 5);
}
