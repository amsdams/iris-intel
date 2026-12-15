import {describe, expect, it} from 'vitest';
import {parseSettingsBackup, serializeSettingsBackup} from './settings-backup';

describe('settings backup', () => {
  it('round-trips snapshots including an intentionally empty set of pins', () => {
    const settings = {pinnedTools: [], layers: {fields: false, keyCount: true, drawnLinks: true, drawnMarkers: false},
      optionalTools: {drawLinks: false, drawMarkers: true, scoreboard: false}, highlighter: 'none',
      appearance: {theme: 'system', textSize: 'larger', baseLayer: 'osm'}} as const;
    expect(parseSettingsBackup(serializeSettingsBackup(settings))).toEqual({
      settings, applied: ['menu pins', 'layers', 'optional tools', 'portal highlighter', 'appearance'], skipped: 0,
    });
  });

  it('preserves both kinds of drawing disables in older backups', () => {
    const input = {format: 'iris-settings', version: 1, disabledDrawingTools: ['drawMarkers'],
      layers: {drawnLinks: false, drawnMarkers: true}};
    expect(parseSettingsBackup(JSON.stringify(input))?.settings).toEqual({
      layers: {drawnLinks: false, drawnMarkers: true}, optionalTools: {drawLinks: true, drawMarkers: false},
    });
  });

  it('restores explicit drawing settings from older backups alongside current optional tools', () => {
    const input = {format: 'iris-settings', version: 1,
      drawingTools: {drawLinks: false, drawMarkers: false}, optionalTools: {drawLinks: true, scoreboard: false}};
    expect(parseSettingsBackup(JSON.stringify(input))).toEqual({
      settings: {optionalTools: {drawLinks: true, drawMarkers: false, scoreboard: false}},
      applied: ['optional tools'], skipped: 0,
    });
  });

  it('restores an overlay-only backup without changing drawing tool availability', () => {
    const input = {format: 'iris-settings', version: 1, layers: {drawnLinks: false}};
    expect(parseSettingsBackup(JSON.stringify(input))?.settings).toEqual({
      layers: {drawnLinks: false},
    });
  });

  it('restores valid fields and skips unknown or invalid values without falling back to defaults', () => {
    const input = {format: 'iris-settings', version: 1, pinnedTools: ['layers', 'layers', 'unknown'],
      layers: {fields: 'off', links: false, foreign: true}, appearance: {theme: 'missing', baseLayer: 'osm'},
      highlighter: 'unrecognized', cookies: {ingress: 'secret'}};
    expect(parseSettingsBackup(JSON.stringify(input))).toEqual({
      settings: {pinnedTools: ['layers'], layers: {links: false}, appearance: {baseLayer: 'osm'}},
      applied: ['menu pins', 'layers', 'appearance'], skipped: 6,
    });
    expect(parseSettingsBackup(JSON.stringify({...input, pinnedTools: ['unknown']}))?.settings.pinnedTools).toBeUndefined();
  });

  it('rejects malformed and unsupported backup formats', () => {
    for (const value of ['{', 'null', '[]', '{"format":"iris-settings","version":2}', '{"version":1}']) {
      expect(parseSettingsBackup(value)).toBeUndefined();
    }
  });
});
