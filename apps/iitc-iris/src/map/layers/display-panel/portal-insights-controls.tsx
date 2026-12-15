import {h} from 'preact';
import type {IitcIrisPortalInsights} from '../../../messages';
import {ActionButton} from '../../../ui/action-button';
import {LayerChoice} from '../../../ui/layer-choice';
import {DEFAULT_PORTAL_INSIGHTS} from '../portal-insights';

const THRESHOLDS = [
  ['minLinks', 'Minimum links', [0, 1, 2, 3, 5, 10, 20]],
  ['minFields', 'Minimum anchored fields', [0, 1, 2, 3, 5, 10, 20]],
  ['minAp', 'Minimum attack + capture AP', [0, 2500, 5000, 10000, 20000]],
  ['maxHealth', 'Health below', [100, 90, 75, 50, 25]],
] as const;

export function PortalInsightsControls({settings = DEFAULT_PORTAL_INSIGHTS, update}: {
  settings?: IitcIrisPortalInsights;
  update: (settings: IitcIrisPortalInsights) => void;
}): h.JSX.Element {
  const selectClass = 'iitc-iris-control iitc-iris-input-surface';
  return <details className="iitc-iris-layer-secondary">
    <summary className="iitc-iris-section-summary">Portal insights</summary>
    <p className="iitc-iris-insights-note">
      Uses loaded map data. Friendly deploy AP estimates filling open resonator slots.
      Attack + capture AP on a friendly portal estimates what an opponent could earn from it.
    </p>
    {settings.badge === 'deployAp' && settings.factionScope === 'opposing' &&
      <p className="iitc-iris-insights-note">Choose My faction or All portals to see friendly deploy AP.</p>}
    <fieldset className="iitc-iris-insights-group">
      <legend>Portal labels</legend>
      <div className="iitc-iris-insights-options">
        <label>Map badge
          <select className={selectClass} value={settings.badge} onChange={event =>
            update({...settings, badge: event.currentTarget.value as IitcIrisPortalInsights['badge']})}>
            <option value="off">Off</option>
            <option value="links">Link count</option>
            <option value="fields">Anchored field count</option>
            <option value="ap">Attack + capture AP</option>
            <option value="deployAp">Friendly deploy AP</option>
          </select>
        </label>
        <label>Count links
          <select className={selectClass} value={settings.linkDirection} onChange={event =>
            update({...settings, linkDirection: event.currentTarget.value as IitcIrisPortalInsights['linkDirection']})}>
            <option value="all">Both directions</option>
            <option value="incoming">Incoming</option>
            <option value="outgoing">Outgoing</option>
          </select>
        </label>
      </div>
    </fieldset>
    <fieldset className="iitc-iris-insights-group">
      <legend>Portal filters</legend>
      <div className="iitc-iris-insights-options">
        <label>Portal faction
          <select className={selectClass} value={settings.factionScope ?? 'all'} onChange={event =>
            update({...settings, factionScope: event.currentTarget.value as IitcIrisPortalInsights['factionScope']})}>
            <option value="all">All portals</option>
            <option value="opposing">Opposing faction and Machina</option>
            <option value="friendly">My faction</option>
          </select>
        </label>
        {THRESHOLDS.map(([id, label, values]) => <label key={id}>{label}
          <select className={selectClass} value={settings[id]} onChange={event =>
            update({...settings, [id]: Number(event.currentTarget.value)})}>
            {values.map((value, index) => <option value={value} key={value}>
              {index === 0 ? 'Any' : id === 'maxHealth' ? `${value}%` : value.toLocaleString()}
            </option>)}
          </select>
        </label>)}
      </div>
      <LayerChoice type="checkbox" label="Missing resonators" checked={settings.missingResonators}
        onChange={() => update({...settings, missingResonators: !settings.missingResonators})} />
    </fieldset>
    <ActionButton onClick={() => update(DEFAULT_PORTAL_INSIGHTS)}>Reset insights</ActionButton>
  </details>;
}
