import {IITC_IRIS_COMM_TABS} from '../comm/tabs';
import type {IitcIrisCommTab} from '../messages';

export const DRAWING_TOOL_IDS = ['drawLinks', 'drawMarkers'] as const;
export type DrawingToolId = typeof DRAWING_TOOL_IDS[number];
export type IitcIrisPrimaryMenuId = 'selected' | 'map' | 'agent' | 'comm' | 'system';
export type IitcIrisSidePanelId = 'agent' | 'comm' | 'scores' | 'missions' | 'inventory' | 'passcode';
export type IitcIrisSelectedKind = 'portal' | 'link' | 'field';
export type IitcIrisSheetId =
  | 'map'
  | 'layers'
  | 'view'
  | 'drawLinks'
  | 'drawMarkers'
  | 'portalCounts'
  | 'portalsList'
  | 'scoreboard'
  | 'search'
  | 'portal'
  | 'selectedLink'
  | 'selectedField'
  | 'appearance'
  | 'panelSettings'
  | 'about'
  | 'system'
  | 'help'
  | IitcIrisSidePanelId;

export interface IitcIrisPrimaryMenuRegistryEntry {
  id: IitcIrisPrimaryMenuId;
  label: string;
  shortcut: string;
}

export interface IitcIrisSheetRegistryEntry {
  id: IitcIrisSheetId;
  label: string;
  title: string;
  primaryMenu: IitcIrisPrimaryMenuId;
  selectedKind?: IitcIrisSelectedKind;
  sidePanel?: boolean;
  pinnable?: boolean;
  defaultPinned?: boolean;
  defaultEnabled?: boolean;
  legacyOptional?: boolean;
}

export type IitcIrisMenuTool = Pick<IitcIrisSheetRegistryEntry, 'label' | 'title' | 'primaryMenu' | 'pinnable' | 'defaultPinned' | 'legacyOptional'> & (
  | {id: IitcIrisSheetId; sheet: IitcIrisSheetId}
  | {id: `comm:${IitcIrisCommTab}`; commTab: IitcIrisCommTab}
  | {id: 'locate' | 'selectedDetails' | 'portalMissions'}
);
export type IitcIrisToolId = IitcIrisMenuTool['id'];

export const PRIMARY_MENU_REGISTRY: IitcIrisPrimaryMenuRegistryEntry[] = [
  {id: 'selected', label: 'Selected', shortcut: 'P'},
  {id: 'map', label: 'Map', shortcut: 'M'},
  {id: 'agent', label: 'Agent', shortcut: 'A'},
  {id: 'comm', label: 'COMM', shortcut: 'C'},
  {id: 'system', label: 'System', shortcut: 'S'},
];

const REGISTERED_SHEETS = [
  {id: 'map', label: 'Map', title: 'Map', primaryMenu: 'map'},
  {id: 'search', label: 'Search', title: 'Search', primaryMenu: 'map', pinnable: true, defaultPinned: true},
  {id: 'missions', label: 'Missions', title: 'Missions', primaryMenu: 'map', sidePanel: true, pinnable: true, defaultPinned: true},
  {id: 'scores', label: 'Regional scores', title: 'Regional scores', primaryMenu: 'map', sidePanel: true, pinnable: true, defaultPinned: true},
  {id: 'layers', label: 'Layers', title: 'Layers', primaryMenu: 'map', pinnable: true, defaultPinned: true},
  {id: 'portalCounts', label: 'Counts', title: 'Portal counts', primaryMenu: 'map', pinnable: true, legacyOptional: true, defaultEnabled: true},
  {id: 'portalsList', label: 'List', title: 'Portals list', primaryMenu: 'map', pinnable: true, legacyOptional: true, defaultEnabled: true},
  {id: 'scoreboard', label: 'Viewport scores', title: 'Viewport scores', primaryMenu: 'map', pinnable: true, legacyOptional: true, defaultEnabled: true},
  {id: 'drawLinks', label: 'Links', title: 'Drawn links', primaryMenu: 'map', pinnable: false, defaultEnabled: true},
  {id: 'drawMarkers', label: 'Markers', title: 'Drawn markers', primaryMenu: 'map', pinnable: false, defaultEnabled: true},
  {id: 'view', label: 'Controls', title: 'Controls', primaryMenu: 'map', pinnable: true, defaultPinned: true},
  {id: 'portal', label: 'Details', title: 'Portal details', primaryMenu: 'selected', selectedKind: 'portal'},
  {id: 'selectedLink', label: 'Details', title: 'Link details', primaryMenu: 'selected', selectedKind: 'link'},
  {id: 'selectedField', label: 'Details', title: 'Field details', primaryMenu: 'selected', selectedKind: 'field'},
  {id: 'agent', label: 'Profile', title: 'Agent status', primaryMenu: 'agent', sidePanel: true, pinnable: true, defaultPinned: true},
  {id: 'inventory', label: 'Inventory', title: 'Inventory', primaryMenu: 'agent', sidePanel: true, pinnable: true, defaultPinned: true},
  {id: 'passcode', label: 'Passcode', title: 'Passcode redemption', primaryMenu: 'agent', sidePanel: true, pinnable: true, defaultPinned: true},
  {id: 'comm', label: 'COMM', title: 'COMM messages', primaryMenu: 'comm', sidePanel: true},
  {id: 'appearance', label: 'Appearance', title: 'Appearance', primaryMenu: 'system', pinnable: true, defaultPinned: true},
  {id: 'panelSettings', label: 'Customize', title: 'Customize', primaryMenu: 'system'},
  {id: 'system', label: 'Diagnostics', title: 'Diagnostics', primaryMenu: 'system', pinnable: true, defaultPinned: true},
  {id: 'help', label: 'Shortcuts', title: 'Shortcuts', primaryMenu: 'system', pinnable: true, defaultPinned: true},
  {id: 'about', label: 'About', title: 'About IRIS', primaryMenu: 'system', pinnable: true, defaultPinned: true},
] satisfies IitcIrisSheetRegistryEntry[];

export const SHEET_REGISTRY: readonly IitcIrisSheetRegistryEntry[] = REGISTERED_SHEETS;

// A tool with an availability default has a saved Enable setting. Shortcut placement is independent.
type OptionalToolEntry = Extract<typeof REGISTERED_SHEETS[number], {defaultEnabled: boolean}>;
export type OptionalToolId = OptionalToolEntry['id'];
export type OptionalToolAvailability = Record<OptionalToolId, boolean>;
export const OPTIONAL_TOOL_REGISTRY = REGISTERED_SHEETS.filter(
  (entry): entry is OptionalToolEntry => 'defaultEnabled' in entry,
);
export const OPTIONAL_TOOL_IDS = OPTIONAL_TOOL_REGISTRY.map(entry => entry.id);
export const DEFAULT_OPTIONAL_TOOL_AVAILABILITY = Object.fromEntries(
  OPTIONAL_TOOL_REGISTRY.map(entry => [entry.id, entry.defaultEnabled]),
) as OptionalToolAvailability;

export function isOptionalTool(id: IitcIrisToolId): id is OptionalToolId {
  return OPTIONAL_TOOL_IDS.some(tool => tool === id);
}

export function isToolEnabled(id: IitcIrisToolId, optionalTools: OptionalToolAvailability): boolean {
  return !isOptionalTool(id) || optionalTools[id];
}

const SIDE_PANEL_IDS_IN_UI_ORDER: IitcIrisSidePanelId[] = ['agent', 'comm', 'scores', 'missions', 'inventory', 'passcode'];

export const SIDE_PANEL_REGISTRY = SIDE_PANEL_IDS_IN_UI_ORDER
  .map((id) => SHEET_REGISTRY.find((entry) => entry.id === id && entry.sidePanel))
  .filter((entry): entry is IitcIrisSheetRegistryEntry & {id: IitcIrisSidePanelId; sidePanel: true} => Boolean(entry));
export const MAP_MENU_SHEET_REGISTRY = SHEET_REGISTRY.filter((entry) => entry.primaryMenu === 'map' && entry.id !== 'map');
export const SELECTED_MENU_SHEET_REGISTRY = SHEET_REGISTRY.filter((entry) => entry.primaryMenu === 'selected');
export const AGENT_MENU_SHEET_REGISTRY = SHEET_REGISTRY.filter((entry) => entry.primaryMenu === 'agent' && entry.id !== 'scores');
export const SYSTEM_MENU_SHEET_REGISTRY = SHEET_REGISTRY.filter((entry) => entry.primaryMenu === 'system');

export function isDrawingTool(id: IitcIrisToolId): id is DrawingToolId {
  return DRAWING_TOOL_IDS.some(tool => tool === id);
}

const SHEET_TOOLS = SHEET_REGISTRY.filter(entry => entry.pinnable || entry.defaultEnabled !== undefined)
  .map(entry => ({...entry, sheet: entry.id}));

export const MENU_TOOL_REGISTRY: IitcIrisMenuTool[] = [
  ...SHEET_TOOLS.filter(entry => entry.primaryMenu === 'map').flatMap<IitcIrisMenuTool>(entry => entry.id === 'layers'
    ? [entry, {id: 'locate', label: 'Locate', title: 'Pan to current location', primaryMenu: 'map', defaultPinned: true}]
    : [entry]),
  {id: 'selectedDetails', label: 'Details', title: 'Selected portal, link, or field details', primaryMenu: 'selected', defaultPinned: true},
  {id: 'portalMissions', label: 'Missions', title: 'Missions for the selected portal', primaryMenu: 'selected', defaultPinned: true},
  ...SHEET_TOOLS.filter(entry => entry.primaryMenu === 'agent'),
  ...IITC_IRIS_COMM_TABS.map<IitcIrisMenuTool>((tab) => ({
    id: `comm:${tab.id}`, label: tab.label, title: `${tab.label} COMM channel`, primaryMenu: 'comm', commTab: tab.id, defaultPinned: true,
  })),
  ...SHEET_TOOLS.filter(entry => entry.primaryMenu === 'system'),
];

export const PINNABLE_TOOL_REGISTRY = MENU_TOOL_REGISTRY.filter(entry => entry.pinnable !== false);

export function isPrimaryMenuId(value: unknown): value is IitcIrisPrimaryMenuId {
  return PRIMARY_MENU_REGISTRY.some((entry) => entry.id === value);
}

export function isSheetId(value: unknown): value is IitcIrisSheetId {
  return SHEET_REGISTRY.some((entry) => entry.id === value);
}

export function isSidePanelId(value: unknown): value is IitcIrisSidePanelId {
  return SIDE_PANEL_REGISTRY.some((entry) => entry.id === value);
}

export function getPrimaryMenuId(sheet: IitcIrisSheetId): IitcIrisPrimaryMenuId {
  return SHEET_REGISTRY.find((entry) => entry.id === sheet)?.primaryMenu ?? 'map';
}
