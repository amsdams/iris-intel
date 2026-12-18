import { h } from 'preact';
import './display-panel.css';
import '../../../ui/shared/section-summary.css';
import {
  CORE_LAYER_TOGGLE_REGISTRY,
  DETAIL_LAYER_TOGGLE_REGISTRY,
  type IitcIrisBooleanLayerSettingKey,
} from '../layer-registry';
import {getPortalHighlighter, PORTAL_HIGHLIGHTER_REGISTRY} from '../highlighter-registry';
import type {
  IitcIrisHighlighterSettings,
  IitcIrisLayerSettings,
  IitcIrisPortalInsights,
  IitcIrisPortalHighlighterId,
} from '../../../messages';
import { LayerChoice } from '../../../ui/layer-choice';
import {Section} from '../../../ui/section';
import {MapDataNotice} from '../../map-data-notice';
import {ActiveMapFilters} from '../active-map-filters';
import {PortalInsightsControls} from './portal-insights-controls';
import {isToolEnabled, type OptionalToolAvailability} from '../../../shell/menu-registry';

interface BooleanLayerToggleEntry {
  id: IitcIrisBooleanLayerSettingKey;
  title: string;
}

const CORE_OVERLAY_LAYER_TOGGLE_LABELS: BooleanLayerToggleEntry[] = CORE_LAYER_TOGGLE_REGISTRY.filter((entry) => entry.kind === 'overlay').map((entry) => ({ id: entry.id, title: entry.title }));
const PORTAL_FILTER_LAYER_TOGGLE_LABELS: BooleanLayerToggleEntry[] = CORE_LAYER_TOGGLE_REGISTRY.filter((entry) => entry.kind === 'filter').map((entry) => ({ id: entry.id, title: entry.title }));

const PORTAL_HIGHLIGHTER_OPTIONS = PORTAL_HIGHLIGHTER_REGISTRY.map((entry) => ({
  id: entry.id,
  label: entry.label,
  title: entry.title,
}));

export interface IitcIrisDisplayPanelProps {
  optionalTools: OptionalToolAvailability;
  cameraZoom: number;
  highlighterSettings: IitcIrisHighlighterSettings;
  layerSettings: IitcIrisLayerSettings;
  selectPortalHighlighter: (active: IitcIrisPortalHighlighterId) => void;
  setPortalInsights: (settings: IitcIrisPortalInsights) => void;
  toggleLayerSetting: (key: IitcIrisBooleanLayerSettingKey) => void;
}

export function IitcIrisDisplayPanel({
  optionalTools,
  cameraZoom,
  highlighterSettings,
  layerSettings,
  selectPortalHighlighter,
  setPortalInsights,
  toggleLayerSetting,
}: IitcIrisDisplayPanelProps): h.JSX.Element {
  const highlighterLegend = getPortalHighlighter(highlighterSettings.active).legend;
  const renderBooleanLayerCheckbox = ({ id, title }: BooleanLayerToggleEntry): h.JSX.Element => (
    <LayerChoice
      type="checkbox"
      key={id}
      label={id.startsWith('level') ? title.replace('Level ', 'L').replace(' portals', '') : title}
      title={`${title}: ${layerSettings[id] ? 'on' : 'off'}`}
      checked={layerSettings[id]}
      onChange={() => toggleLayerSetting(id)}
      aria-label={title}
    />
  );

  const renderHighlighterRadio = (option: (typeof PORTAL_HIGHLIGHTER_OPTIONS)[number]): h.JSX.Element => (
    <LayerChoice
      type="radio"
      key={option.id}
      label={option.label}
      title={option.title}
      name="iitc-iris-portal-highlighter"
      checked={highlighterSettings.active === option.id}
      onChange={() => selectPortalHighlighter(option.id)}
      aria-label={option.label}
    />
  );

  return (
    <>
      <ActiveMapFilters layerSettings={layerSettings} toggleLayerSetting={toggleLayerSetting} setPortalInsights={setPortalInsights} />
      <MapDataNotice cameraZoom={cameraZoom} enabledPortalDetails={layerSettings.portals && (layerSettings.labels || highlighterSettings.active !== 'none')} />
      <Section titleHeading="Map data visibility">
        <div className="iitc-iris-layer-choice-grid" role="group" aria-label="Core overlay layers">
          {CORE_OVERLAY_LAYER_TOGGLE_LABELS.map(renderBooleanLayerCheckbox)}
        </div>
      </Section>
      <Section titleHeading="Portal levels">
        <div className="iitc-iris-portal-level-grid" role="group" aria-label="Portal level filters">
          {PORTAL_FILTER_LAYER_TOGGLE_LABELS.filter(entry => entry.id.startsWith('level')).map(renderBooleanLayerCheckbox)}
        </div>
      </Section>
      <Section titleHeading="Portal factions">
        <div className="iitc-iris-layer-choice-grid" role="group" aria-label="Portal faction filters">
          {PORTAL_FILTER_LAYER_TOGGLE_LABELS.filter(entry => !entry.id.startsWith('level')).map(renderBooleanLayerCheckbox)}
        </div>
      </Section>
      <details className="iitc-iris-layer-secondary"><summary className="iitc-iris-section-summary">Portal highlighter</summary>
        <div className="iitc-iris-layer-choice-grid" role="radiogroup" aria-label="Portal highlighter"
          aria-describedby={highlighterLegend ? 'iitc-iris-highlighter-legend' : undefined}>
          {PORTAL_HIGHLIGHTER_OPTIONS.map(renderHighlighterRadio)}
        </div>
        {highlighterLegend && <p className="iitc-iris-highlighter-legend" id="iitc-iris-highlighter-legend">{highlighterLegend}</p>}
      </details>
      <details className="iitc-iris-layer-secondary"><summary className="iitc-iris-section-summary">Detail overlays</summary>
        <div className="iitc-iris-layer-choice-grid" role="group" aria-label="Detail overlay layers">
          {DETAIL_LAYER_TOGGLE_REGISTRY.filter(({requiresTool}) => !requiresTool || isToolEnabled(requiresTool, optionalTools))
            .map(renderBooleanLayerCheckbox)}
        </div>
      </details>
      <PortalInsightsControls settings={layerSettings.portalInsights} update={setPortalInsights} />
    </>
  );
}
