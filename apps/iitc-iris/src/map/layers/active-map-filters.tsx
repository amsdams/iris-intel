import {h} from 'preact';
import {CORE_LAYER_TOGGLE_REGISTRY, type IitcIrisBooleanLayerSettingKey} from './layer-registry';
import type {IitcIrisLayerSettings, IitcIrisPortalInsights} from '../../messages';
import {ActionButton} from '../../ui/action-button';
import {DEFAULT_PORTAL_INSIGHTS, hasPortalInsightFilters} from './portal-insights';
import '../../ui/shared/section-summary.css';
import './active-map-filters.css';

/** Visibility settings only: decorations never imply that map data is hidden. */
export function ActiveMapFilters({layerSettings, toggleLayerSetting, setPortalInsights, inspect}: {
  layerSettings: IitcIrisLayerSettings;
  toggleLayerSetting: (key: IitcIrisBooleanLayerSettingKey) => void;
  setPortalInsights: (settings: IitcIrisPortalInsights) => void;
  inspect?: () => void;
}): h.JSX.Element | null {
  const hidden = CORE_LAYER_TOGGLE_REGISTRY.filter(entry => !layerSettings[entry.id]);
  const insights = layerSettings.portalInsights;
  const activeInsights = insights && hasPortalInsightFilters(insights);
  if (!hidden.length && !activeInsights) return null;
  const insightLabel = insights?.factionScope === 'friendly' ? 'Portal filter: My faction'
    : insights?.factionScope === 'opposing' ? 'Portal filter: Opposing faction and Machina' : 'Portal insight filters';
  const labels = [...hidden.map(entry => entry.title), ...(activeInsights ? [insightLabel] : [])];
  return <div className="iitc-iris-active-map-filters" role="group" aria-label="Active map filters">
    {labels.length > 2 ? <details><summary className="iitc-iris-section-summary">Hidden: {hidden.length} map layers{activeInsights && ', portal filters'}</summary>
      <p>{labels.join(', ')}</p>
    </details> : <span>{hidden.length ? 'Hidden: ' : ''}{labels.join(', ')}</span>}
    {inspect && <ActionButton onClick={inspect}>Inspect filters</ActionButton>}
    <ActionButton onClick={() => {
      hidden.forEach(entry => toggleLayerSetting(entry.id));
      if (insights && activeInsights) setPortalInsights({...DEFAULT_PORTAL_INSIGHTS,
        badge: insights.badge, linkDirection: insights.linkDirection});
    }}>Show all map data</ActionButton>
  </div>;
}
