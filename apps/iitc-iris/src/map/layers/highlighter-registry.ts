import type {CircleMarkerOptions} from 'leaflet';
import type {IitcIrisPortalHighlighterId, IitcIrisRenderPortal} from '../../messages';

export interface IitcIrisPortalHighlighterStyleContext {
  portal: IitcIrisRenderPortal;
  history?: NonNullable<IitcIrisRenderPortal['history']>;
}

export interface IitcIrisPortalHighlighterRegistryEntry {
  id: IitcIrisPortalHighlighterId;
  label: string;
  title: string;
  legend?: string;
  levelFill?: boolean;
  healthFill?: boolean;
  getStyle?: (context: IitcIrisPortalHighlighterStyleContext) => Partial<CircleMarkerOptions>;
}

const IITC_HISTORY_MARKED_STYLE: Partial<CircleMarkerOptions> = {fillColor: 'red', fillOpacity: 1};
const IITC_HISTORY_SEMI_MARKED_STYLE: Partial<CircleMarkerOptions> = {fillColor: 'yellow', fillOpacity: 1};

function getNegativeHistoryStyle({portal, history}: IitcIrisPortalHighlighterStyleContext,
  flag: keyof NonNullable<IitcIrisRenderPortal['history']>): Partial<CircleMarkerOptions> {
  // IITC decodes map tiles in extended mode, where an omitted history field has zero flags.
  const matches = history ? !history[flag] : portal.fromMapTile === true;
  return matches ? IITC_HISTORY_MARKED_STYLE : {};
}

export const PORTAL_HIGHLIGHTER_REGISTRY: IitcIrisPortalHighlighterRegistryEntry[] = [
  {id: 'none', label: 'None', title: 'No portal highlighter'},
  {id: 'level-color', label: 'Level color', title: 'Color portal bodies by level', levelFill: true},
  {id: 'needs-recharge', label: 'Needs recharge', title: 'Color damaged portals by health', healthFill: true},
  {
    id: 'history-visited-captured',
    label: 'Visited / captured',
    title: 'Highlight visit and capture history together',
    legend: 'Red means captured. Yellow means visited but not captured.',
    getStyle: ({history}: IitcIrisPortalHighlighterStyleContext): Partial<CircleMarkerOptions> => {
      if (history?.captured) return IITC_HISTORY_MARKED_STYLE;
      return history?.visited ? IITC_HISTORY_SEMI_MARKED_STYLE : {};
    },
  },
  {
    id: 'history-not-visited-captured',
    label: 'Not visited / captured',
    title: 'Highlight visit and capture targets together',
    legend: 'Red means not visited. Yellow means visited but not captured.',
    getStyle: (context: IitcIrisPortalHighlighterStyleContext): Partial<CircleMarkerOptions> => {
      const {history} = context;
      if (!history?.visited) return getNegativeHistoryStyle(context, 'visited');
      return history.captured ? {} : IITC_HISTORY_SEMI_MARKED_STYLE;
    },
  },
  {
    id: 'history-visited',
    label: 'Visited',
    title: 'Highlight visited portals',
    getStyle: ({history}): Partial<CircleMarkerOptions> => history?.visited ? IITC_HISTORY_SEMI_MARKED_STYLE : {},
  },
  {
    id: 'history-not-visited',
    label: 'Not visited',
    title: 'Highlight unvisited portals',
    getStyle: (context): Partial<CircleMarkerOptions> => getNegativeHistoryStyle(context, 'visited'),
  },
  {
    id: 'history-captured',
    label: 'Captured',
    title: 'Highlight captured portals',
    getStyle: ({history}): Partial<CircleMarkerOptions> => history?.captured ? IITC_HISTORY_SEMI_MARKED_STYLE : {},
  },
  {
    id: 'history-not-captured',
    label: 'Not captured',
    title: 'Highlight uncaptured portals',
    getStyle: (context): Partial<CircleMarkerOptions> => getNegativeHistoryStyle(context, 'captured'),
  },
  {
    id: 'history-scout-controlled',
    label: 'Scout controlled',
    title: 'Highlight scout-controlled portals',
    getStyle: ({history}): Partial<CircleMarkerOptions> => history?.scoutControlled ? IITC_HISTORY_SEMI_MARKED_STYLE : {},
  },
  {
    id: 'history-not-scout-controlled',
    label: 'Not scout controlled',
    title: 'Highlight portals not scout controlled',
    getStyle: (context): Partial<CircleMarkerOptions> => getNegativeHistoryStyle(context, 'scoutControlled'),
  },
];

export const DEFAULT_HIGHLIGHTER_ID: IitcIrisPortalHighlighterId = 'none';

export function isPortalHighlighterId(value: unknown): value is IitcIrisPortalHighlighterId {
  return PORTAL_HIGHLIGHTER_REGISTRY.some((entry) => entry.id === value);
}

export function normalizePortalHighlighterId(value: unknown): IitcIrisPortalHighlighterId {
  return isPortalHighlighterId(value) ? value : DEFAULT_HIGHLIGHTER_ID;
}

export function getPortalHighlighter(id: IitcIrisPortalHighlighterId): IitcIrisPortalHighlighterRegistryEntry {
  return PORTAL_HIGHLIGHTER_REGISTRY.find((entry) => entry.id === id) ?? PORTAL_HIGHLIGHTER_REGISTRY[0];
}
