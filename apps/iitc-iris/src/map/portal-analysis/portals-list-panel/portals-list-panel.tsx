import {Button} from '../../../ui/button';
import '../../../ui/shared/section-summary.css';
import { h } from 'preact';
import './portal-list-title.css';
import '../portal-analysis.css';
import '../../../ui/shared/control.css';
import '../../../ui/shared/input-surface.css';
import {
  IitcPortalCounts,
  IitcPortalsListEntry,
  type IitcPortalsListSummary,
  IitcScoreboard,
} from '@iris/iitc-core';
import { formatInteger } from '../../../ui-status';
import { Section } from '../../../ui/section';
import { SummaryGrid } from '../../../ui/summary-grid';
import { SummaryCell } from '../../../ui/summary-cell';
import {
  formatPortalAnalysisPercent,
  formatPortalHistory,
  formatPortalMission,
  formatScoutControlled,
  formatTeamClass,
  formatTeamShortLabel,
  PortalsListLevelFilter,
  PortalsListSortField,
  PortalsListTeamFilter,
  SortOrder,
} from '../portal-analysis';
import {Badge} from '../../../ui/badge';
import {TextInput} from '../../../ui/text-input';
import {ActionButton} from '../../../ui/action-button';
import {DiagnosticsChip} from '../../../ui/diagnostics-chip';
import {EmptyState} from '../../../ui/empty-state';
import {Table} from '../../../ui/table';

export interface IitcIrisPortalsListPanelProps {
  cameraZoom: number;
  portalAnalysis: {
    portalcounts: IitcPortalCounts;
    portalslist: IitcPortalsListEntry[];
    scoreboard: IitcScoreboard;
  } | null;
  portalsListLevelFilter: PortalsListLevelFilter;
  portalsListSortBy: PortalsListSortField;
  portalsListSortOrder: SortOrder;
  portalsListSummary: IitcPortalsListSummary;
  portalsListTeamFilter: PortalsListTeamFilter;
  portalsListTextFilter: string;
  sortedPortalsList: IitcPortalsListEntry[];
  setPortalsListLevelFilter: (filter: PortalsListLevelFilter) => void;
  setPortalsListTeamFilter: (filter: PortalsListTeamFilter) => void;
  setPortalsListTextFilter: (text: string) => void;
  sortPortalsListBy: (field: PortalsListSortField) => void;
  zoomToAndShowPortal: (guid: string, latE6?: number, lngE6?: number, zoom?: number) => void;
}

export function IitcIrisPortalsListPanel({
  cameraZoom,
  portalAnalysis,
  portalsListLevelFilter,
  portalsListSortBy,
  portalsListSortOrder,
  portalsListSummary,
  portalsListTeamFilter,
  portalsListTextFilter,
  sortedPortalsList,
  setPortalsListLevelFilter,
  setPortalsListTeamFilter,
  setPortalsListTextFilter,
  sortPortalsListBy,
  zoomToAndShowPortal,
}: IitcIrisPortalsListPanelProps): h.JSX.Element {
  if (!portalAnalysis) {
    return (
      <Section className="iitc-iris-portal-analysis">
        <EmptyState>Nothing to show.</EmptyState>
      </Section>
    );
  }

  return (
    <Section className="iitc-iris-portal-analysis">
      <SummaryGrid className="iitc-iris-portals-list-summary" aria-label="Filtered portal list summary">
        {([
          ['R', 'Resistance', portalsListSummary.teams.R],
          ['E', 'Enlightened', portalsListSummary.teams.E],
          ['M', 'MACHINA', portalsListSummary.teams.M],
          ['N', 'Neutral', portalsListSummary.teams.N],
        ] as const).map(([team, label, count]) => (
          <SummaryCell
            className={`iitc-iris-portals-list-summary-item ${formatTeamClass(team)}`}
            key={team}
            value={`${formatInteger(count)} (${formatPortalAnalysisPercent(count, portalsListSummary.portals)})`}
            label={label}
          />
        ))}
        {([
          ['Visited', portalsListSummary.history.visited],
          ['Captured', portalsListSummary.history.captured],
          ['Scout Controlled', portalsListSummary.history.scoutControlled],
        ] as const).map(([label, count]) => (
          <SummaryCell
            className="iitc-iris-portals-list-summary-item"
            key={label}
            value={`${formatInteger(count)} (${formatPortalAnalysisPercent(count, portalsListSummary.portals)})`}
            label={label}
          />
        ))}
      </SummaryGrid>
      <div className="iitc-iris-analysis-chip-row">
        <DiagnosticsChip value={formatInteger(portalsListSummary.portals)} label="Portals" />
        <DiagnosticsChip value={formatInteger(portalsListSummary.links)} label="Links" />
        <DiagnosticsChip value={formatInteger(portalsListSummary.fields)} label="Fields" />
        <DiagnosticsChip value={formatInteger(portalsListSummary.enemyAp)} label="AP" />
        <DiagnosticsChip value={formatInteger(portalsListSummary.keys)} label="Keys" />
        <DiagnosticsChip value={portalsListSortOrder === 1 ? 'Asc' : 'Desc'} label={<>Sort {portalsListSortBy}</>} />
      </div>
      <div className="iitc-iris-portals-list-filters">
        <TextInput
          aria-label="Filter portal list by name"
          className="iitc-iris-portals-list-search iitc-iris-input-surface iitc-iris-input-surface-compact"
          placeholder="Filter portals"
          type="search"
          value={portalsListTextFilter}
          onInput={(event) => setPortalsListTextFilter(event.currentTarget.value)}
        />
        <select className="iitc-iris-control iitc-iris-input-surface iitc-iris-input-surface-compact" aria-label="Filter portal list by faction" value={portalsListTeamFilter} onChange={(event) => setPortalsListTeamFilter(event.currentTarget.value as PortalsListTeamFilter)}>
          <option value="all">All factions</option>
          <option value="R">Resistance</option>
          <option value="E">Enlightened</option>
          <option value="M">Machina</option>
          <option value="N">Neutral</option>
        </select>
        <select className="iitc-iris-control iitc-iris-input-surface iitc-iris-input-surface-compact" aria-label="Filter portal list by level" value={portalsListLevelFilter} onChange={(event) => setPortalsListLevelFilter(event.currentTarget.value as PortalsListLevelFilter)}>
          <option value="all">All levels</option>
          <option value="0">Level 0 / Neutral</option>
          <option value="1">Level 1</option>
          <option value="2">Level 2</option>
          <option value="3">Level 3</option>
          <option value="4">Level 4</option>
          <option value="5">Level 5</option>
          <option value="6">Level 6</option>
          <option value="7">Level 7</option>
          <option value="8">Level 8</option>
        </select>
        <ActionButton
          onClick={() => {
            setPortalsListTextFilter('');
            setPortalsListTeamFilter('all');
            setPortalsListLevelFilter('all');
          }}
          disabled={portalsListTextFilter === '' && portalsListTeamFilter === 'all' && portalsListLevelFilter === 'all'}
          title="Reset portal list filters"
        >
          Reset
        </ActionButton>
      </div>
      {sortedPortalsList.length > 0 ? (
        <Table containerClassName="iitc-iris-portals-list-table-wrap" className="iitc-iris-portal-analysis-table iitc-iris-portals-list-table">
          <thead>
            <tr>
              {([
                ['title', 'Portal Name'],
                ['level', 'Level'],
                ['team', 'Team'],
                ['health', 'Health'],
                ['resCount', 'Res'],
                ['links', 'Links'],
                ['fields', 'Fields'],
                ['enemyAp', 'AP'],
                ['keys', 'Keys'],
              ] as const).map(([field, label]) => (
                <th key={field}>
                  <Button className="iitc-iris-table-sort" onClick={() => sortPortalsListBy(field)}>
                    {label}{portalsListSortBy === field ? portalsListSortOrder === 1 ? ' ^' : ' v' : ''}
                  </Button>
                </th>
              ))}
              <th>V/C</th>
              <th>S</th>
              <th>M</th>
              <th>Go</th>
            </tr>
          </thead>
          <tbody>
            {sortedPortalsList.map((portal) => (
              <tr key={portal.guid} className={formatTeamClass(portal.team)}>
                <td className="iitc-iris-portal-list-title">
                  <Button onClick={() => zoomToAndShowPortal(portal.guid, portal.latE6, portal.lngE6, cameraZoom)} onDblClick={() => zoomToAndShowPortal(portal.guid, portal.latE6, portal.lngE6)}>
                    {portal.title}
                  </Button>
                </td>
                <td className={`iitc-iris-level-cell iitc-iris-level-${portal.level}`}>L{portal.level}</td>
                <td><Badge className={`iitc-iris-team-pill ${formatTeamClass(portal.team)}`}>{formatTeamShortLabel(portal.team)}</Badge></td>
                <td>{portal.health === null ? '-' : `${Math.round(portal.health)}%`}</td>
                <td>{formatInteger(portal.resCount)}</td>
                <td title={`In: ${portal.links.in}\nOut: ${portal.links.out}`}>{formatInteger(portal.links.count)}</td>
                <td>{formatInteger(portal.fields)}</td>
                <td>
                  <details className="iitc-iris-portal-list-ap">
                    <summary className="iitc-iris-section-summary" aria-label={`Attack + capture AP for ${portal.title}: ${formatInteger(portal.ap.enemyAp)}`}>
                      {formatInteger(portal.ap.enemyAp)}
                    </summary>
                    <div>Destroy {formatInteger(portal.ap.destroyAp)}</div>
                    <div>Capture {formatInteger(portal.ap.captureAp)}</div>
                    {portal.ap.reclaimAp > 0 && <div>Reclaim {formatInteger(portal.ap.reclaimAp)}</div>}
                  </details>
                </td>
                <td>{portal.keyCount === undefined ? '-' : formatInteger(portal.keyCount)}</td>
                <td>{formatPortalHistory(portal)}</td>
                <td>{formatScoutControlled(portal)}</td>
                <td>{formatPortalMission(portal)}</td>
                <td>
                  <Button className="iitc-iris-table-action" onClick={() => zoomToAndShowPortal(portal.guid, portal.latE6, portal.lngE6)} title="Zoom to and select portal">Zoom</Button>
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      ) : (
        <EmptyState>No portals match the current filters.</EmptyState>
      )}
    </Section>
  );
}
