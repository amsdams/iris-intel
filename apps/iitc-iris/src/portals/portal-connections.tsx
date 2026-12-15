import {IITC_DRAW_TOOLS_DEFAULT_COLOR} from '@iris/iitc-core';
import {h} from 'preact';
import {useState} from 'preact/hooks';
import type {IitcIrisDrawToolsItem, IitcIrisSelectedPortal} from '../messages';
import {ActionButton} from '../ui/action-button';
import {StatusText} from '../ui/status-text';
import {TextInput} from '../ui/text-input';
import {Table} from '../ui/table';

export interface PortalDrawingRow {
  item: IitcIrisDrawToolsItem;
  endpoints?: {from: string; to: string};
}

function formatDistance(meters: number): string {
  return meters < 1000 ? `${Math.round(meters)} m` : `${(meters / 1000).toLocaleString(undefined, {maximumFractionDigits: 1})} km`;
}

export function PortalConnections({portal, openPortal, showLink}: {
  portal: IitcIrisSelectedPortal;
  openPortal: (guid: string | undefined, latE6: number, lngE6: number) => void;
  showLink?: (guid: string) => void;
}): h.JSX.Element {
  const connections = portal.links.connections ?? [];
  return <details className="iitc-iris-portal-section">
    <summary className="iitc-iris-section-summary">Linked portals · {portal.links.incoming} in / {portal.links.outgoing} out</summary>
    <div className="iitc-iris-portal-section-body">
      <StatusText>{portal.fields.count} anchored fields · Loaded map data</StatusText>
      {connections.length > 0 && <Table className="iitc-iris-portal-data-table" aria-label="Linked portals">
        <thead><tr><th scope="col">Portal</th><th scope="col">Direction</th><th scope="col">Distance</th></tr></thead>
        <tbody>{connections.map(connection => <tr key={connection.linkGuid}>
          <th scope="row"><ActionButton onClick={() => openPortal(connection.portalGuid, connection.latE6, connection.lngE6)}>
            {connection.title || `${(connection.latE6 / 1e6).toFixed(5)}, ${(connection.lngE6 / 1e6).toFixed(5)}`}
          </ActionButton></th>
          <td>{connection.direction === 'outgoing' ? 'Outgoing' : 'Incoming'}</td>
          <td>{formatDistance(connection.distanceMeters)}
            {showLink && <div><ActionButton onClick={() => showLink(connection.linkGuid)}>Show link</ActionButton></div>}
          </td>
        </tr>)}</tbody>
      </Table>}
    </div>
  </details>;
}

function getColorPickerValue(color: string | undefined): string {
  if (color && /^#[0-9a-f]{3,4}$/i.test(color)) {
    return `#${[...color.slice(1, 4)].map(digit => digit + digit).join('')}`.toLowerCase();
  }
  return color && /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(color)
    ? color.slice(0, 7).toLowerCase()
    : IITC_DRAW_TOOLS_DEFAULT_COLOR;
}

export function PortalDrawings({rows, showDrawing, deleteDrawing, editDrawing, startDrawing}: {
  rows: readonly PortalDrawingRow[];
  showDrawing: (item: IitcIrisDrawToolsItem) => void;
  deleteDrawing: (item: IitcIrisDrawToolsItem) => void;
  editDrawing: (item: IitcIrisDrawToolsItem, value: string) => void;
  startDrawing?: () => void;
}): h.JSX.Element {
  const [editing, setEditing] = useState<IitcIrisDrawToolsItem | null>(null);
  const [draft, setDraft] = useState('');
  return <details className="iitc-iris-portal-section">
    <summary className="iitc-iris-section-summary">Draw Tools</summary>
    <div className="iitc-iris-portal-section-body">
      {rows.length > 0 ? <Table className="iitc-iris-portal-data-table iitc-iris-portal-drawing-table" aria-label="Drawings at this portal">
        <thead><tr><th scope="col">Drawing</th><th scope="col">Actions</th></tr></thead>
        <tbody>{rows.map(({item, endpoints}) => <tr key={item.storageIndex}>
          <th scope="row">
            <small className="iitc-iris-portal-drawing-type">{item.type === 'marker' ? 'Marker' : 'Drawn link'}</small>
            {item.color && <span className="iitc-iris-portal-drawing-color" aria-hidden="true" style={{backgroundColor: item.color}} />}
            {item.type === 'marker' ? item.label || 'Unlabelled' : endpoints ? `${endpoints.from} → ${endpoints.to}` : 'Unknown endpoints'}
          </th>
          <td>
            <div className="iitc-iris-portal-drawing-actions">
              <ActionButton onClick={() => showDrawing(item)}>Show on map</ActionButton>
              <ActionButton onClick={() => {
                setEditing(item);
                setDraft(item.type === 'marker' ? item.label ?? '' : getColorPickerValue(item.color));
              }}>{item.type === 'marker' ? 'Edit label' : 'Edit color'}</ActionButton>
              <ActionButton className="is-danger" onClick={() => {setEditing(null); deleteDrawing(item);}}
                aria-label={item.type === 'marker' ? 'Delete drawn marker' : 'Delete drawn link'}>Delete</ActionButton>
            </div>
            {editing?.storageIndex === item.storageIndex && editing.type === item.type &&
              <form className="iitc-iris-portal-drawing-actions" onSubmit={event => {
                event.preventDefault();
                const originalValue = editing.type === 'marker' ? editing.label ?? '' : getColorPickerValue(editing.color);
                if (draft !== originalValue) editDrawing(editing, draft);
                setEditing(null);
              }}>
                {editing.type === 'marker'
                  ? <TextInput className="iitc-iris-input-surface" aria-label="Marker label" value={draft}
                    onInput={event => setDraft(event.currentTarget.value)} autoFocus />
                  : <input className="iitc-iris-control iitc-iris-input-surface" type="color" aria-label="Link color" value={draft}
                    onInput={event => setDraft(event.currentTarget.value)} autoFocus />}
                <ActionButton type="submit">Save</ActionButton>
                <ActionButton onClick={() => setEditing(null)}>Cancel</ActionButton>
              </form>}
          </td>
        </tr>)}</tbody>
      </Table> : <StatusText>No drawings touch this portal.</StatusText>}
      {startDrawing && <ActionButton onClick={startDrawing}>Start drawn link here</ActionButton>}
    </div>
  </details>;
}
