import {h} from 'preact';
import {isOptionalTool, OPTIONAL_TOOL_REGISTRY, MENU_TOOL_REGISTRY, PRIMARY_MENU_REGISTRY,
  type IitcIrisMenuTool,
  type OptionalToolAvailability, type OptionalToolId, type IitcIrisToolId} from '../../shell/menu-registry';
import {ActionButton} from '../../ui/action-button';
import {ClearButton} from '../../ui/clear-button';
import {ControlRow} from '../../ui/control-row';
import {LayerChoice} from '../../ui/layer-choice';
import {Panel, PanelBody, PanelFooter, PanelHeader, PanelTitle} from '../../ui/panel';
import {Section} from '../../ui/section';
import {StatusText} from '../../ui/status-text';
import {SettingsBackupControls} from './settings-backup-controls';
import {MapEngineSelector} from './map-engine-selector';
import type {SettingsBackup} from './settings-backup';

interface CustomizePanelProps {
  pinnedTools: readonly IitcIrisToolId[];
  optionalTools: OptionalToolAvailability;
  toggleOptionalTool: (tool: OptionalToolId) => void;
  togglePin: (tool: IitcIrisToolId) => void;
  applyPinPreset: (preset: 'compact' | 'planning') => void;
  restoreDefaults: () => void;
  hasDefaultPins: boolean;
  closePanels: () => void;
  settings: SettingsBackup;
  restoreSettings: (settings: SettingsBackup) => void;
}

export function CustomizePanel({pinnedTools, optionalTools, toggleOptionalTool, togglePin, applyPinPreset, restoreDefaults, hasDefaultPins, closePanels,
  settings, restoreSettings}: CustomizePanelProps): h.JSX.Element {
  const compact = pinnedTools.length === 0;
  const planning = pinnedTools.length === MENU_TOOL_REGISTRY.length;
  const renderShortcutGroups = (title: string, shortcuts: readonly IitcIrisMenuTool[]): h.JSX.Element => (
    <Section titleHeading={title} role="group" aria-label={title}>
      {PRIMARY_MENU_REGISTRY.map(menu => {
        const tools = shortcuts.filter(entry => entry.primaryMenu === menu.id);
        if (tools.length === 0) return null;
        return <Section key={menu.id} titleHeading={menu.label}>
          <ControlRow role="group" aria-label={menu.label}>
            {tools.map(entry => (
              <LayerChoice key={entry.id} type="checkbox" label={isOptionalTool(entry.id) ? entry.title : entry.label} title={entry.title}
                checked={pinnedTools.includes(entry.id)} onChange={() => togglePin(entry.id)} />
            ))}
          </ControlRow>
        </Section>;
      })}
    </Section>
  );
  return (
    <Panel aria-label="Customize tools">
      <PanelHeader>
        <PanelTitle>Customize</PanelTitle>
        <span className="iitc-iris-panel-header-actions">
          <ClearButton onClick={closePanels} title="Close Customize" aria-label="Close Customize" />
        </span>
      </PanelHeader>
      <PanelBody>
        <MapEngineSelector />
        <Section titleHeading="Pin presets">
          <ControlRow>
            <ActionButton aria-pressed={compact} onClick={() => applyPinPreset('compact')}>Compact</ActionButton>
            <ActionButton aria-pressed={planning} onClick={() => applyPinPreset('planning')}>Planning</ActionButton>
          </ControlRow>
          <StatusText>{compact ? 'Compact moves configurable shortcuts to More tools.' : planning ? 'Planning pins all configurable shortcuts.'
            : 'Custom pin selection. Unpinned shortcuts are available under More tools.'}</StatusText>
        </Section>
        <Section titleHeading="Optional tools" role="group" aria-label="Optional tools">
          <Section titleHeading="Enable tools" role="group" aria-label="Enable tools">
            <ControlRow>
              {OPTIONAL_TOOL_REGISTRY.map(({id, title}) => <LayerChoice key={id} type="checkbox"
                label={title} checked={optionalTools[id]} onChange={() => toggleOptionalTool(id)} />)}
            </ControlRow>
          </Section>
          {renderShortcutGroups('Pin optional shortcuts', MENU_TOOL_REGISTRY.filter(entry => isOptionalTool(entry.id)))}
        </Section>
        <Section titleHeading="Default tools" role="group" aria-label="Default tools">
          {renderShortcutGroups('Pin default shortcuts', MENU_TOOL_REGISTRY.filter(entry => !isOptionalTool(entry.id)))}
        </Section>
        <SettingsBackupControls settings={settings} restore={restoreSettings} />
      </PanelBody>
      <PanelFooter>
        <ActionButton onClick={restoreDefaults}
          disabled={hasDefaultPins && OPTIONAL_TOOL_REGISTRY.every(({id, defaultEnabled}) => optionalTools[id] === defaultEnabled)}>Restore defaults</ActionButton>
      </PanelFooter>
    </Panel>
  );
}
