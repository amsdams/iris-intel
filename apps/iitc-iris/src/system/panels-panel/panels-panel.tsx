import {h} from 'preact';
import {PINNABLE_TOOL_REGISTRY, PRIMARY_MENU_REGISTRY, type IitcIrisToolId} from '../../shell/menu-registry';
import {ActionButton} from '../../ui/action-button';
import {ClearButton} from '../../ui/clear-button';
import {ControlRow} from '../../ui/control-row';
import {LayerChoice} from '../../ui/layer-choice';
import {Panel, PanelBody, PanelFooter, PanelHeader, PanelTitle} from '../../ui/panel';
import {Section} from '../../ui/section';

interface CustomizePanelProps {
  pinnedTools: readonly IitcIrisToolId[];
  togglePin: (tool: IitcIrisToolId) => void;
  restoreDefaults: () => void;
  hasDefaultPins: boolean;
  closePanels: () => void;
}

export function CustomizePanel({pinnedTools, togglePin, restoreDefaults, hasDefaultPins, closePanels}: CustomizePanelProps): h.JSX.Element {
  return (
    <Panel aria-label="Customize tools">
      <PanelHeader>
        <PanelTitle>Customize</PanelTitle>
        <span className="iitc-iris-panel-header-actions">
          <ClearButton onClick={closePanels} title="Close Customize" aria-label="Close Customize" />
        </span>
      </PanelHeader>
      <PanelBody>
        <Section>
          <p>Pin tools for one-tap access. Unpinned tools are available under More tools.</p>
        </Section>
        {PRIMARY_MENU_REGISTRY.map(menu => (
          <Section key={menu.id} titleHeading={menu.label}>
            <ControlRow role="group" aria-label={`Pin ${menu.label} tools`}>
              {PINNABLE_TOOL_REGISTRY.filter(entry => entry.primaryMenu === menu.id).map(entry => (
                <LayerChoice key={entry.id} type="checkbox" label={entry.label} title={entry.title}
                  checked={pinnedTools.includes(entry.id)} onChange={() => togglePin(entry.id)} />
              ))}
            </ControlRow>
          </Section>
        ))}
      </PanelBody>
      <PanelFooter>
        <ActionButton onClick={restoreDefaults} disabled={hasDefaultPins}>Restore defaults</ActionButton>
      </PanelFooter>
    </Panel>
  );
}
