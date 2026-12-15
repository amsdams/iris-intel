import {describe, expect, it} from 'vitest';
import {
  AGENT_MENU_SHEET_REGISTRY,
  DEFAULT_OPTIONAL_TOOL_AVAILABILITY,
  getPrimaryMenuId,
  isToolEnabled,
  isPrimaryMenuId,
  isSheetId,
  isSidePanelId,
  MAP_MENU_SHEET_REGISTRY,
  MENU_TOOL_REGISTRY,
  OPTIONAL_TOOL_REGISTRY,
  PINNABLE_TOOL_REGISTRY,
  PRIMARY_MENU_REGISTRY,
  SELECTED_MENU_SHEET_REGISTRY,
  SHEET_REGISTRY,
  SIDE_PANEL_REGISTRY,
  SYSTEM_MENU_SHEET_REGISTRY,
  type IitcIrisSheetId,
} from './menu-registry';

describe('IITC IRIS menu registry', () => {
  it('keeps current primary menu order and shortcuts registered', () => {
    expect(PRIMARY_MENU_REGISTRY).toEqual([
      {id: 'selected', label: 'Selected', shortcut: 'P'},
      {id: 'map', label: 'Map', shortcut: 'M'},
      {id: 'agent', label: 'Agent', shortcut: 'A'},
      {id: 'comm', label: 'COMM', shortcut: 'C'},
      {id: 'system', label: 'System', shortcut: 'S'},
    ]);
    expect(isPrimaryMenuId('map')).toBe(true);
    expect(isPrimaryMenuId('missing')).toBe(false);
  });

  it('keeps current sheet ids and stored-sheet validation in sync', () => {
    const expectedSheetIds: IitcIrisSheetId[] = [
      'map',
      'search',
      'missions',
      'scores',
      'layers',
      'portalCounts',
      'portalsList',
      'scoreboard',
      'drawLinks',
      'drawMarkers',
      'view',
      'portal',
      'selectedLink',
      'selectedField',
      'agent',
      'inventory',
      'passcode',
      'comm',
      'appearance',
      'panelSettings',
      'system',
      'help',
      'about',
    ];

    expect(SHEET_REGISTRY.map((entry) => entry.id)).toEqual(expectedSheetIds);
    expect(expectedSheetIds.every((id) => isSheetId(id))).toBe(true);
    expect(isSheetId('missing')).toBe(false);
  });

  it('derives side panels and primary menu ownership from registered sheets', () => {
    expect(SIDE_PANEL_REGISTRY.map((entry) => entry.id)).toEqual(['agent', 'comm', 'scores', 'missions', 'inventory', 'passcode']);
    expect(isSidePanelId('inventory')).toBe(true);
    expect(isSidePanelId('layers')).toBe(false);

    expect(MAP_MENU_SHEET_REGISTRY.map((entry) => entry.id)).toEqual([
      'search',
      'missions',
      'scores',
      'layers',
      'portalCounts',
      'portalsList',
      'scoreboard',
      'drawLinks',
      'drawMarkers',
      'view',
    ]);
    expect(SELECTED_MENU_SHEET_REGISTRY.map((entry) => entry.id)).toEqual(['portal', 'selectedLink', 'selectedField']);
    expect(AGENT_MENU_SHEET_REGISTRY.map((entry) => entry.id)).toEqual(['agent', 'inventory', 'passcode']);
    expect(SYSTEM_MENU_SHEET_REGISTRY.map((entry) => entry.id)).toEqual(['appearance', 'panelSettings', 'system', 'help', 'about']);

    expect(getPrimaryMenuId('portal')).toBe('selected');
    expect(getPrimaryMenuId('comm')).toBe('comm');
    expect(getPrimaryMenuId('scores')).toBe('map');
    expect(getPrimaryMenuId('layers')).toBe('map');
  });

  it('derives optional tool defaults and menu availability from the registered tools', () => {
    expect(DEFAULT_OPTIONAL_TOOL_AVAILABILITY).toEqual({
      portalCounts: true, portalsList: true, scoreboard: true, drawLinks: true, drawMarkers: true,
    });
    for (const {id, primaryMenu} of OPTIONAL_TOOL_REGISTRY) {
      expect(MENU_TOOL_REGISTRY.find(entry => entry.id === id)).toMatchObject({primaryMenu, sheet: id});
      expect(isToolEnabled(id, {...DEFAULT_OPTIONAL_TOOL_AVAILABILITY, [id]: false})).toBe(false);
    }
    expect(isToolEnabled('passcode', DEFAULT_OPTIONAL_TOOL_AVAILABILITY)).toBe(true);
  });

  it('includes drawing tools in the Map menu without offering pin controls', () => {
    for (const id of ['drawLinks', 'drawMarkers']) {
      expect(MENU_TOOL_REGISTRY.find(entry => entry.id === id)).toMatchObject({primaryMenu: 'map', sheet: id});
      expect(PINNABLE_TOOL_REGISTRY.some(entry => entry.id === id)).toBe(false);
    }
  });
});
