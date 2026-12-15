import {h} from 'preact';
import {DRAWING_TOOL_IDS, PINNABLE_TOOL_REGISTRY, PRIMARY_MENU_REGISTRY, type DrawingToolId, type IitcIrisToolId} from '../../shell/menu-registry';
import {ActionButton} from '../../ui/action-button';
import {ClearButton} from '../../ui/clear-button';
import {ControlRow} from '../../ui/control-row';
import {LayerChoice} from '../../ui/layer-choice';
import {Panel, PanelBody, PanelFooter, PanelHeader, PanelTitle} from '../../ui/panel';
import {Section} from '../../ui/section';
import {StatusText} from '../../ui/status-text';
import {SettingsBackupControls} from './settings-backup-controls';
import type {SettingsBackup} from './settings-backup';

interface CustomizePanelProps {
  pinnedTools: readonly IitcIrisToolId[];
  disabledDrawingTools: readonly DrawingToolId[];
  toggleDrawingTool: (tool: DrawingToolId) => void;
  togglePin: (tool: IitcIrisToolId) => void;
  applyPinPreset: (preset: 'compact' | 'planning') => void;
  restoreDefaults: () => void;
  hasDefaultPins: boolean;
  closePanels: () => void;
  settings: SettingsBackup;
  restoreSettings: (settings: SettingsBackup) => void;
}

export function CustomizePanel({pinnedTools, disabledDrawingTools, toggleDrawingTool, togglePin, applyPinPreset, restoreDefaults, hasDefaultPins, closePanels,
  settings, restoreSettings}: CustomizePanelProps): h.JSX.Element {
  const compact = pinnedTools.length === 0;
  const planning = pinnedTools.length === PINNABLE_TOOL_REGISTRY.length;
  return (
    <Panel aria-label="Customize tools">
      <PanelHeader>
        <PanelTitle>Customize</PanelTitle>
        <span className="iitc-iris-panel-header-actions">
          <ClearButton onClick={closePanels} title="Close Customize" aria-label="Close Customize" />
        </span>
      </PanelHeader>
      <PanelBody>
        <Section titleHeading="Pin presets">
          <ControlRow>
            <ActionButton aria-pressed={compact} onClick={() => applyPinPreset('compact')}>Compact</ActionButton>
            <ActionButton aria-pressed={planning} onClick={() => applyPinPreset('planning')}>Planning</ActionButton>
          </ControlRow>
          <StatusText>{compact ? 'Compact moves configurable shortcuts to More tools.' : planning ? 'Planning pins all configurable shortcuts.'
            : 'Custom pin selection. Unpinned shortcuts are available under More tools.'}</StatusText>
        </Section>
        {PRIMARY_MENU_REGISTRY.map(menu => (
          <Section key={menu.id} titleHeading={menu.label}>
            {menu.id === 'map' && <ControlRow role="group" aria-label="Enabled Draw Tools">
              {DRAWING_TOOL_IDS.map(id => <LayerChoice key={id} type="checkbox"
                label={id === 'drawLinks' ? 'Drawn links' : 'Drawn markers'}
                checked={!disabledDrawingTools.includes(id)} onChange={() => toggleDrawingTool(id)} />)}
            </ControlRow>}
            <ControlRow role="group" aria-label={`Pin ${menu.label} tools`}>
              {PINNABLE_TOOL_REGISTRY.filter(entry => entry.primaryMenu === menu.id).map(entry => (
                <LayerChoice key={entry.id} type="checkbox" label={entry.label} title={entry.title}
                  checked={pinnedTools.includes(entry.id)} onChange={() => togglePin(entry.id)} />
              ))}
            </ControlRow>
          </Section>
        ))}
        <SettingsBackupControls settings={settings} restore={restoreSettings} />
      </PanelBody>
      <PanelFooter>
        <ActionButton onClick={restoreDefaults}
          disabled={hasDefaultPins && disabledDrawingTools.length === 0}>Restore defaults</ActionButton>
      </PanelFooter>
    </Panel>
  );
}
