import {StatusText} from '../../../ui/status-text';
import '../../map-context.css';
import '../../map-navigation-controls.css';
import '../../../ui/shared/list-item.css';
import '../../../ui/shared/control.css';
import '../../../ui/shared/input-surface.css';
import {h} from 'preact';
import {useState} from 'preact/hooks';
import './draw-tools.css';
import {
  DRAW_TOOLS_MARKER_PRESETS,
  filterAndSortDrawToolsMarkersForDisplay,
  getDrawToolsItemDetail,
  getDrawToolsItemLabel,
  getDrawToolsMarkerColor,
  getDrawToolsMarkerColorOptions,
  getDrawToolsMarkerCreatedIndexByStorageIndex,
  isSameDrawToolsPoint,
  type DrawToolsLinkEndpointLabels,
  type DrawToolsLinkStart,
  type DrawToolsMarkerSort,
  type DrawToolsMarkerPortalInfo,
  type DrawToolsTarget,
} from '../draw-tools';
import {formatTeamClass, formatTeamShortLabel, getPortalCountsLevelColor} from '../../portal-analysis/portal-analysis';
import type {IitcIrisDrawToolsItem} from '../../../messages';
import {Badge} from '../../../ui/badge';
import {TextInput} from '../../../ui/text-input';
import {ActionButton} from '../../../ui/action-button';
import {Section} from '../../../ui/section';

type DrawToolsItemType = 'polyline' | 'marker';

const DRAW_TOOLS_MARKER_SORTS: {value: DrawToolsMarkerSort; label: string}[] = [
  {value: 'nearby', label: 'Nearby'},
  {value: 'created', label: 'Created'},
  {value: 'team', label: 'Faction'},
  {value: 'level', label: 'Level'},
  {value: 'name', label: 'Name'},
];

export interface IitcIrisDrawToolsPanelProps {
  allItemsCount: number;
  clearConfirm: DrawToolsItemType | null;
  editingMarkerIndex: number | null;
  importMerge: boolean;
  importStatus: string;
  importText: string;
  linkItems: Extract<IitcIrisDrawToolsItem, {type: 'polyline'}>[];
  linkEndpointLabelsByStorageIndex: Record<number, DrawToolsLinkEndpointLabels>;
  linkStart: DrawToolsLinkStart | null;
  markerItems: Extract<IitcIrisDrawToolsItem, {type: 'marker'}>[];
  markerLabel: string;
  markerPortalInfoByStorageIndex: Record<number, DrawToolsMarkerPortalInfo>;
  mode: 'links' | 'markers';
  target: DrawToolsTarget | null;
  addMarker: (color: string) => void;
  addLinkPoint: () => void;
  centerItem: (item: IitcIrisDrawToolsItem) => void;
  clearItems: (itemType?: DrawToolsItemType) => void;
  copyItems: (itemType?: DrawToolsItemType) => void;
  deleteAtContext: (itemType?: DrawToolsItemType) => void;
  deleteItem: (item: IitcIrisDrawToolsItem) => void;
  importItems: () => void;
  saveMarkerLabel: (item: Extract<IitcIrisDrawToolsItem, {type: 'marker'}>, label: string) => void;
  setEditingMarkerIndex: (index: number | null) => void;
  setImportMerge: (value: boolean) => void;
  setImportText: (value: string) => void;
  setLinkStart: (value: DrawToolsLinkStart | null) => void;
  setMarkerLabel: (value: string) => void;
  undoItem: (itemType?: DrawToolsItemType) => void;
}

function IitcIrisDrawToolsImport(props: Pick<IitcIrisDrawToolsPanelProps, 'importMerge' | 'importText' | 'importItems' | 'setImportMerge' | 'setImportText'>): h.JSX.Element {
  return <div className="iitc-iris-draw-tools-import">
    <span className="iitc-iris-draw-tools-interop">IITC Draw Tools JSON: links and markers</span>
    <textarea
      className="iitc-iris-control iitc-iris-textarea-input iitc-iris-draw-tools-import-input"
      value={props.importText}
      placeholder="Paste IITC Draw Tools JSON"
      rows={3}
      onInput={(event) => props.setImportText(event.currentTarget.value)}
    />
    <div className="iitc-iris-map-context-row">
      <label className="iitc-iris-draw-tools-import-merge">
        <input type="checkbox" checked={props.importMerge} onChange={(event) => props.setImportMerge(event.currentTarget.checked)} />
        Merge
      </label>
      <ActionButton onClick={props.importItems} disabled={!props.importText.trim()} title="Import supported links and markers">Import</ActionButton>
    </div>
  </div>;
}

function getLevelChipTextColor(level: number): string {
  return level === 0 || level >= 4 ? '#ffffff' : '#111111';
}

export function IitcIrisDrawToolsPanel(props: IitcIrisDrawToolsPanelProps): h.JSX.Element {
  const [importOpen, setImportOpen] = useState(false);
  const [markerColorFilter, setMarkerColorFilter] = useState('all');
  const [markerSort, setMarkerSort] = useState<DrawToolsMarkerSort>('nearby');

  if (props.mode === 'links') {
    const needsDestination = props.linkStart && (!props.target || isSameDrawToolsPoint(props.linkStart, props.target));
    return <Section>
      {props.linkStart && <div className="iitc-iris-map-context-row">
        <span className="iitc-iris-map-context-coords">
          From {props.linkStart.label || `${props.linkStart.lat.toFixed(6)}, ${props.linkStart.lng.toFixed(6)}`}
        </span>
      </div>}
      <div className="iitc-iris-map-context-row">
        <span className="iitc-iris-map-context-coords">
          {needsDestination ? 'Choose a different destination on the map' : props.target?.label ?? 'Select a portal or open a context point'}
        </span>
        <ActionButton onClick={props.addLinkPoint} disabled={!props.target || !!needsDestination}>
          {props.linkStart ? 'Finish link' : 'Start link'}
        </ActionButton>
        {props.linkStart && <ActionButton onClick={() => props.setLinkStart(null)}>Cancel link</ActionButton>}
        <ActionButton onClick={() => props.deleteAtContext('polyline')} disabled={!props.target} title="Delete nearest drawn link">Del</ActionButton>
      </div>
      <div className="iitc-iris-map-context-row iitc-iris-draw-tools-actions-row">
        <span className="iitc-iris-map-context-coords">{props.linkItems.length.toLocaleString()} drawn links</span>
        <ActionButton onClick={() => props.undoItem('polyline')} disabled={props.linkItems.length === 0} title="Remove latest drawn link">Undo</ActionButton>
        <ActionButton onClick={() => props.copyItems('polyline')} disabled={props.linkItems.length === 0} title="Copy drawn links as IITC Draw Tools JSON">Copy</ActionButton>
        <ActionButton onClick={() => props.copyItems()} disabled={props.allItemsCount === 0} title="Copy all supported Draw Tools items as IITC JSON">Copy all</ActionButton>
        <ActionButton onClick={() => setImportOpen((open) => !open)} aria-pressed={importOpen} title={importOpen ? 'Hide IITC Draw Tools JSON import' : 'Show IITC Draw Tools JSON import'}>
          {importOpen ? 'Hide' : 'Import'}
        </ActionButton>
        <ActionButton className={props.clearConfirm === 'polyline' ? 'is-danger' : ''} onClick={() => props.clearItems('polyline')} disabled={props.linkItems.length === 0} title="Clear all drawn links">
          {props.clearConfirm === 'polyline' ? 'Confirm' : 'Clear'}
        </ActionButton>
        {props.importStatus && <StatusText className="iitc-iris-map-control-status">{props.importStatus}</StatusText>}
      </div>
      {props.linkItems.length > 0 && <div className="iitc-iris-draw-tools-list" aria-label="Drawn links">
        {props.linkItems.map((item, index) => {
          const endpointLabels = props.linkEndpointLabelsByStorageIndex[item.storageIndex];
          const detail = endpointLabels
            ? `${endpointLabels.from} -> ${endpointLabels.to}`
            : getDrawToolsItemDetail(item);
          return (
            <div className="iitc-iris-list-item iitc-iris-draw-tools-list-item" key={`link-${item.storageIndex}`}>
              <span className="iitc-iris-draw-tools-list-label">
                <b>{getDrawToolsItemLabel(item, index)}</b>
                <small title={getDrawToolsItemDetail(item)}>{detail}</small>
              </span>
              <span className="iitc-iris-draw-tools-list-actions">
                <ActionButton onClick={() => props.deleteItem(item)} title="Delete this drawn link">Del</ActionButton>
                <ActionButton onClick={() => props.centerItem(item)} title="Center this drawn link">Center</ActionButton>
              </span>
            </div>
          );
        })}
      </div>}
      {importOpen && <IitcIrisDrawToolsImport {...props} />}
    </Section>;
  }

  const visibleMarkerItems = filterAndSortDrawToolsMarkersForDisplay(
    props.markerItems,
    props.markerPortalInfoByStorageIndex,
    markerColorFilter,
    markerSort,
  );
  const createdIndexByStorageIndex = getDrawToolsMarkerCreatedIndexByStorageIndex(props.markerItems);
  const markerColorOptions = getDrawToolsMarkerColorOptions(props.markerItems);
  if (markerColorFilter !== 'all' && !markerColorOptions.some((option) => option.value === markerColorFilter)) {
    markerColorOptions.push({value: markerColorFilter, label: markerColorFilter});
  }
  const markerFilterLabel = markerColorOptions.find((filter) => filter.value === markerColorFilter)?.label ?? 'markers';
  const markerSummary = markerColorFilter === 'all'
    ? `${props.markerItems.length.toLocaleString()} drawn markers`
    : `${props.markerItems.length.toLocaleString()} drawn markers - showing ${visibleMarkerItems.length.toLocaleString()} ${markerFilterLabel}`;

  return <Section>
    <div className="iitc-iris-map-context-row">
      <span className="iitc-iris-map-context-coords">
        {props.target?.label ?? 'Select a portal or open a context point'}
      </span>
    </div>
    <div className="iitc-iris-map-context-row iitc-iris-draw-tools-marker-create-row">
      <TextInput
        className="iitc-iris-input-surface iitc-iris-draw-tools-label-input"
        type="text"
        value={props.markerLabel}
        onInput={(event) => props.setMarkerLabel(event.currentTarget.value)}
        placeholder={props.target ? 'Marker label' : 'Select a marker target'}
        disabled={!props.target}
        aria-label="New marker label"
      />
      <span className="iitc-iris-draw-tools-marker-actions" aria-label="Add marker">
        {DRAW_TOOLS_MARKER_PRESETS.map((preset) => (
          <button
            className="iitc-iris-draw-tools-marker-swatch"
            key={preset.id}
            type="button"
            onClick={() => props.addMarker(preset.color)}
            disabled={!props.target}
            style={{background: preset.color}}
            title={preset.title}
            aria-label={preset.title}
          />
        ))}
      </span>
    </div>
    <div className="iitc-iris-map-context-row iitc-iris-draw-tools-actions-row">
      <span className="iitc-iris-map-context-coords">{markerSummary}</span>
      <ActionButton onClick={() => props.deleteAtContext('marker')} disabled={!props.target} title="Delete nearest drawn marker">Del</ActionButton>
      <ActionButton onClick={() => props.undoItem('marker')} disabled={props.markerItems.length === 0} title="Remove latest drawn marker">Undo</ActionButton>
      <ActionButton onClick={() => props.copyItems('marker')} disabled={props.markerItems.length === 0} title="Copy drawn markers as IITC Draw Tools JSON">Copy</ActionButton>
      <ActionButton onClick={() => props.copyItems()} disabled={props.allItemsCount === 0} title="Copy all supported Draw Tools items as IITC JSON">Copy all</ActionButton>
      <ActionButton onClick={() => setImportOpen((open) => !open)} aria-pressed={importOpen} title={importOpen ? 'Hide IITC Draw Tools JSON import' : 'Show IITC Draw Tools JSON import'}>
        {importOpen ? 'Hide' : 'Import'}
      </ActionButton>
      <ActionButton className={props.clearConfirm === 'marker' ? 'is-danger' : ''} onClick={() => props.clearItems('marker')} disabled={props.markerItems.length === 0} title="Clear all drawn markers">
        {props.clearConfirm === 'marker' ? 'Confirm' : 'Clear'}
      </ActionButton>
      {props.importStatus && <StatusText className="iitc-iris-map-control-status">{props.importStatus}</StatusText>}
    </div>
    {props.markerItems.length > 0 && <div className="iitc-iris-map-context-row iitc-iris-draw-tools-list-controls">
      <label>
        <span>Color</span>
        <select className="iitc-iris-control iitc-iris-input-surface iitc-iris-input-surface-compact" aria-label="Filter drawn markers by color" value={markerColorFilter} onChange={(event) => setMarkerColorFilter(event.currentTarget.value)}>
          <option value="all">All colors</option>
          {markerColorOptions.map((filter) => <option value={filter.value} key={filter.value}>{filter.label}</option>)}
        </select>
      </label>
      <label>
        <span>Sort</span>
        <select className="iitc-iris-control iitc-iris-input-surface iitc-iris-input-surface-compact" aria-label="Sort drawn markers" value={markerSort} onChange={(event) => setMarkerSort(event.currentTarget.value as DrawToolsMarkerSort)}>
          {DRAW_TOOLS_MARKER_SORTS.map((sort) => <option value={sort.value} key={sort.value}>{sort.label}</option>)}
        </select>
      </label>
    </div>}
    {props.markerItems.length > 0 && visibleMarkerItems.length === 0 && <div className="iitc-iris-draw-tools-list-empty">No markers match this filter.</div>}
    {visibleMarkerItems.length > 0 && <div className="iitc-iris-draw-tools-list" aria-label="Drawn markers">
      {visibleMarkerItems.map((item) => {
        const portalInfo = props.markerPortalInfoByStorageIndex[item.storageIndex];
        const createdIndex = createdIndexByStorageIndex[item.storageIndex] ?? 0;
        return (
          <div className="iitc-iris-list-item iitc-iris-draw-tools-list-item" key={`marker-${item.storageIndex}`}>
            <span className="iitc-iris-draw-tools-marker-dot" style={{background: getDrawToolsMarkerColor(item)}} />
            <span className="iitc-iris-draw-tools-list-label">
              {props.editingMarkerIndex === item.storageIndex ? (
                <TextInput
                  className="iitc-iris-input-surface iitc-iris-draw-tools-label-input"
                  type="text"
                  defaultValue={item.label ?? ''}
                  placeholder={getDrawToolsItemLabel(item, createdIndex)}
                  aria-label={`Marker ${createdIndex + 1} label`}
                  autoFocus
                  onBlur={(event) => props.saveMarkerLabel(item, event.currentTarget.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') event.currentTarget.blur();
                    if (event.key === 'Escape') {
                      event.currentTarget.value = item.label ?? '';
                      props.setEditingMarkerIndex(null);
                    }
                  }}
                />
              ) : (
                <b title={portalInfo?.title}>{getDrawToolsItemLabel(item, createdIndex)}</b>
              )}
              <small className="iitc-iris-draw-tools-marker-detail" title={portalInfo?.title}>
                <span className="iitc-iris-draw-tools-marker-coords">{getDrawToolsItemDetail(item)}</span>
                {portalInfo && (
                  <span className="iitc-iris-draw-tools-marker-chips" aria-label={`Portal ${portalInfo.title}, level ${portalInfo.level}, ${formatTeamShortLabel(portalInfo.team)}`}>
                    <Badge className="iitc-iris-draw-tools-level-chip" style={{background: getPortalCountsLevelColor(portalInfo.level), color: getLevelChipTextColor(portalInfo.level)}}>{`L${portalInfo.level}`}</Badge>
                    <Badge className={`iitc-iris-draw-tools-team-chip ${formatTeamClass(portalInfo.team)}`}>{formatTeamShortLabel(portalInfo.team)}</Badge>
                  </span>
                )}
              </small>
            </span>
            <span className="iitc-iris-draw-tools-list-actions">
              <ActionButton onClick={() => props.setEditingMarkerIndex(item.storageIndex)} title="Edit this marker label">Edit</ActionButton>
              <ActionButton onClick={() => props.deleteItem(item)} title="Delete this drawn marker">Del</ActionButton>
              <ActionButton onClick={() => props.centerItem(item)} title="Center this drawn marker">Center</ActionButton>

            </span>
          </div>
        );
      })}
    </div>}
    {importOpen && <IitcIrisDrawToolsImport {...props} />}
  </Section>;
}
