import {toChildArray, type ComponentChildren, type VNode} from 'preact';
import {describe, expect, it, vi} from 'vitest';
import {DEFAULT_OPTIONAL_TOOL_AVAILABILITY} from '../../../shell/menu-registry';
import type {LayerChoiceProps} from '../../../ui/layer-choice';
import {DEFAULT_LAYER_SETTINGS} from '../layer-registry';
import {IitcIrisDisplayPanel} from './display-panel';

describe('Layers drawing overlays', () => {
  it('keeps enabled drawing switches with the other detail overlays and uses their visibility preferences', () => {
    const toggleLayerSetting = vi.fn();
    const panel = IitcIrisDisplayPanel({
      optionalTools: {...DEFAULT_OPTIONAL_TOOL_AVAILABILITY, drawMarkers: false}, cameraZoom: 16,
      layerSettings: {...DEFAULT_LAYER_SETTINGS, drawnLinks: false},
      highlighterSettings: {active: 'none'}, toggleLayerSetting, selectPortalHighlighter: vi.fn(), setPortalInsights: vi.fn(),
    }) as VNode<{children: ComponentChildren}>;
    type OverlayGroup = VNode<{'aria-label': string; children: VNode<LayerChoiceProps>[]}>;
    const sections = toChildArray(panel.props.children) as VNode<{children: ComponentChildren}>[];
    const overlays = sections.filter(section => section.type === 'details')
      .flatMap(section => toChildArray(section.props.children) as OverlayGroup[])
      .find(group => group.props['aria-label'] === 'Detail overlay layers');
    const choices = overlays?.props.children.map(choice => [choice.props.label, choice.props.checked]);

    expect(choices).toEqual(expect.arrayContaining([['Drawn links', false], ['Key counts', false], ['Artifacts', false]]));
    expect(choices?.map(([label]) => label)).not.toContain('Drawn markers');
    const linkCheckbox = overlays?.props.children.find(choice => choice.props.label === 'Drawn links');
    expect(linkCheckbox?.props.onChange).toBeDefined();
    linkCheckbox?.props.onChange?.(new Event('change') as Parameters<NonNullable<LayerChoiceProps['onChange']>>[0]);
    expect(toggleLayerSetting).toHaveBeenCalledExactlyOnceWith('drawnLinks');
  });
});
