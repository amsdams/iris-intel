import {h} from 'preact';
import {useState} from 'preact/hooks';
import './portal-side-panel-stacked.css';
import './agent-name.css';
import './portal-side-panel.css';
import './portal-content.css';
import '../../ui/shared/section-summary.css';
import './portal-details.css';
import {SummaryGrid} from '../../ui/summary-grid';
import {SummaryCell} from '../../ui/summary-cell';
import {getCommTeamClass} from '../../comm/comm-display';
import {formatIitcColorVars, getIitcLevelColor, getIitcRarityColor, IITC_RESONATOR_ENERGY} from '../../iitc-colors';
import {PORTAL_DETAIL_SECTION_REGISTRY, type IitcIrisPortalDetailSectionId} from '../portal-detail-section-registry';
import type {IitcIrisMissionsState, IitcIrisPortalDetailsState, IitcIrisSelectedPortal, IitcIrisDrawToolsItem} from '../../messages';
import {formatElapsedSeconds, getAuthErrorMessage, getPanelStatusClass} from '../../ui-status';
import {ActionButton} from '../../ui/action-button';
import {Badge} from '../../ui/badge';
import {ClearButton} from '../../ui/clear-button';
import {PanelFrame, PanelSizeButton, PanelTitle} from '../../ui/panel';
import {StatusText} from '../../ui/status-text';
import {EmptyState} from '../../ui/empty-state';
import './portal-summary-mini-track.css';
import {PortalActivity} from '../../comm/portal-activity';
import {PortalDirections, PortalSharing} from '../portal-directions';
import {PortalStatistics} from '../portal-statistics';
import {PortalConnections, PortalDrawings, type PortalDrawingRow} from '../portal-connections';

export interface IitcIrisPortalDetailsPanelProps {
  activeSidePanel: string | null;
  closePortalDetails: () => void;
  copySelectedPortalGuid: () => void;
  copySelectedPortalLink: () => void;
  copySelectedPortalTitle: () => void;
  copyStatus: string;
  keyCount?: number;
  focusSelectedPortal: () => void;
  inlineAuthActions: h.JSX.Element;
  openPortalImage: () => void;
  openSelectedPortalMissions: () => void;
  portal: IitcIrisSelectedPortal;
  portalDetails: IitcIrisPortalDetailsState | null | undefined;
  portalMissionState: IitcIrisMissionsState | null;
  portalSections: Record<IitcIrisPortalDetailSectionId, boolean>;
  setPortalSectionOpen: (section: IitcIrisPortalDetailSectionId, open: boolean) => void;
  drawings?: readonly PortalDrawingRow[];
  showDrawing?: (item: IitcIrisDrawToolsItem) => void;
  deleteDrawing?: (item: IitcIrisDrawToolsItem) => void;
  editDrawing?: (item: IitcIrisDrawToolsItem, value: string) => void;
  startDrawing?: () => void;
  openConnectedPortal?: (guid: string | undefined, latE6: number, lngE6: number) => void;
  showPortalLink?: (guid: string) => void;
  openPublicComm?: () => void;
  selectActivityPortal?: (latE6?: number, lngE6?: number, guid?: string) => void;
}

function formatPortalHealth(portal: IitcIrisSelectedPortal): string {
  if (portal.isPlaceholder || portal.health === undefined) return '-';
  return `${Math.round(portal.health)}%`;
}

function formatPortalHealthPercent(portal: IitcIrisSelectedPortal): number {
  if (portal.isPlaceholder || portal.health === undefined || !Number.isFinite(portal.health)) return 0;
  return Math.max(0, Math.min(100, Math.round(portal.health)));
}

function formatTeamClass(team: string): string {
  if (team === 'E') return 'iitc-iris-team-enl';
  if (team === 'R') return 'iitc-iris-team-res';
  if (team === 'M') return 'iitc-iris-team-machina';
  return 'iitc-iris-team-neutral';
}

function formatInteger(value: number | undefined): string {
  return value === undefined || !Number.isFinite(value) ? '-' : value.toLocaleString();
}

function formatResonatorEnergy(energy: number): string {
  return energy >= 1000 ? `${Math.round(energy / 100) / 10}k` : String(energy);
}

function formatResonatorEnergyPercent(level: number, energy: number): number {
  const normalizedLevel = Math.max(0, Math.min(8, Math.floor(level)));
  const maxEnergy = IITC_RESONATOR_ENERGY[normalizedLevel] ?? 1000;
  return Math.max(0, Math.min(100, Math.round((energy / maxEnergy) * 100)));
}

function formatModName(name: string): string {
  return name.replace(/^Portal\s+/i, '').replace(/_/g, ' ');
}

function formatModStats(stats: Record<string, string | number>): string {
  const preferredStats = ['MITIGATION', 'REMOVAL_STICKINESS', 'FORCE_AMPLIFIER', 'LINK_RANGE_MULTIPLIER', 'HACK_SPEED', 'HIT_BONUS', 'ATTACK_FREQUENCY'];
  const parts: string[] = [];
  for (const key of preferredStats) {
    const value = stats[key];
    if (value !== undefined) parts.push(`${key.toLowerCase().replace(/_/g, ' ')} ${value}`);
  }
  return parts.slice(0, 2).join(', ');
}

function getPortalMissionSummary(
  portal: IitcIrisSelectedPortal,
  portalDetails: IitcIrisPortalDetailsState | null | undefined,
  portalMissionState: IitcIrisMissionsState | null,
): {hasMissions: boolean; summary: string} {
  const hasMissions = Boolean(
    portal.mission ||
    portal.mission50plus ||
    portalDetails?.hasMissionsStartingHere ||
    portalMissionState,
  );
  const summary = portalMissionState
    ? portalMissionState.status === 'loading'
      ? 'Loading'
      : portalMissionState.status === 'empty'
        ? '0 starting here'
        : portalMissionState.status === 'ready'
          ? `${formatInteger(portalMissionState.missions.length)} starting here`
          : portalMissionState.status
    : portal.mission50plus
      ? '50+ starting here'
      : hasMissions
        ? 'Starting here'
        : '';
  return {hasMissions, summary};
}

function PortalDetailSection(props: {
  children: h.JSX.Element;
  portalSections: Record<IitcIrisPortalDetailSectionId, boolean>;
  sectionId: IitcIrisPortalDetailSectionId;
  setPortalSectionOpen: (section: IitcIrisPortalDetailSectionId, open: boolean) => void;
}): h.JSX.Element {
  const section = PORTAL_DETAIL_SECTION_REGISTRY.find((entry) => entry.id === props.sectionId);
  return <details
    className="iitc-iris-portal-section"
    open={props.portalSections[props.sectionId]}
    onToggle={(event) => props.setPortalSectionOpen(props.sectionId, event.currentTarget.open)}
  >
    <summary className="iitc-iris-section-summary">{section?.label ?? props.sectionId}</summary>
    <div className="iitc-iris-portal-section-body">{props.children}</div>
  </details>;
}

const RESONATOR_PANEL_ORDER: (number | null)[] = [0, 1, 2, 3, null, 4, 5, 6, 7];

export function IitcIrisPortalDetailsPanel(props: IitcIrisPortalDetailsPanelProps): h.JSX.Element {
  const {portal, portalDetails, portalMissionState} = props;
  const [action, setAction] = useState<'navigate' | 'share' | null>(null);
  const detailsStatus = portalDetails?.status ?? 'waiting';
  const portalLevel = !portal.isPlaceholder && portal.level !== undefined && Number.isFinite(portal.level) ? portal.level : undefined;
  const {hasMissions, summary: missionSummary} = getPortalMissionSummary(portal, portalDetails, portalMissionState);

  return <PanelFrame className={`iitc-iris-portal-side-panel ${formatTeamClass(portal.team)} ${props.activeSidePanel ? 'iitc-iris-portal-side-panel-stacked' : ''}`} aria-label="Selected portal details">
    <div className="iitc-iris-portal-side-header">
      {portal.image ? (
        <button className="iitc-iris-selected-image-button" type="button" onClick={event => {
          event.currentTarget.focus({preventScroll: true}); props.openPortalImage();
        }} title="Open portal image preview">
          <img className="iitc-iris-selected-image" src={portal.image} alt="" />
        </button>
      ) : (
        <span className="iitc-iris-selected-image-placeholder" title="No portal image">No image</span>
      )}
      <div className="iitc-iris-portal-side-title">
        <span className="iitc-iris-selected-title-row">
          <PanelTitle title={portal.guid}>
            {portal.title || portal.guid}
          </PanelTitle>
        </span>
        {(portalLevel !== undefined || portalDetails?.owner) && (
          <span className="iitc-iris-portal-heading-details">
            {portalLevel !== undefined && (
              <Badge className="iitc-iris-portal-level-badge" title={`Portal level ${portalLevel}`} aria-label={`Portal level ${portalLevel}`}
                style={formatIitcColorVars(getIitcLevelColor(portalLevel))}>
                L{portalLevel}
              </Badge>
            )}
            <span className={getCommTeamClass(portal.team)}>
              {{E: 'Enlightened', R: 'Resistance', M: 'Machina', N: 'Neutral'}[portal.team] ?? 'Neutral'}
            </span>
          </span>
        )}
        {portalDetails?.owner && <span className="iitc-iris-portal-header-owner">
          <small>Owner</small><span className={getCommTeamClass(portal.team)}>{portalDetails.owner}</span>
        </span>}
        {detailsStatus !== 'ready' && <StatusText className={`iitc-iris-panel-state ${getPanelStatusClass(detailsStatus)}`}>
          {detailsStatus}
        </StatusText>}
      </div>
      <span className="iitc-iris-panel-header-actions">
        <PanelSizeButton />
        <ClearButton onClick={props.closePortalDetails} title="Close portal details" aria-label="Close portal details" />
      </span>
    </div>
    <div className="iitc-iris-portal-scroll-body">
      {portalDetails?.cached && <StatusText>Cached portal details</StatusText>}
      <div className="iitc-iris-portal-actions" aria-label="Selected portal actions">
        <ActionButton onClick={props.focusSelectedPortal} title="Center and zoom to this portal">Zoom</ActionButton>
        <ActionButton aria-expanded={action === 'navigate'} onClick={() => setAction(action === 'navigate' ? null : 'navigate')}>Navigate</ActionButton>
        <ActionButton aria-expanded={action === 'share'} onClick={() => setAction(action === 'share' ? null : 'share')}>Share</ActionButton>
      </div>
      {action === 'navigate' && <section aria-label="Navigate to portal"><PortalDirections key={portal.guid} portal={portal} inline /></section>}
      {action === 'share' && <PortalSharing key={portal.guid} portal={portal} copyTitle={props.copySelectedPortalTitle}
        copyLink={props.copySelectedPortalLink} copyGuid={props.copySelectedPortalGuid} copyStatus={props.copyStatus} />}
      <SummaryGrid className="iitc-iris-portal-summary">
        <SummaryCell label="health" value={formatPortalHealth(portal)}>
          <span className="iitc-iris-summary-mini-track" aria-hidden="true">
            <span style={`width: ${formatPortalHealthPercent(portal)}%;`} />
          </span>
        </SummaryCell>
        <SummaryCell label="resonators" value={portal.resCount !== undefined ? `${portal.resCount}/8` : '-'} />
        <SummaryCell label="keys" value={props.keyCount ?? 'Unknown'} />
        <SummaryCell label="links" value={portal.links.count} />
      </SummaryGrid>
      <div className="iitc-iris-portal-panel">
        {portalDetails?.status === 'ready' && (
          <>
            <PortalDetailSection sectionId="mods" portalSections={props.portalSections} setPortalSectionOpen={props.setPortalSectionOpen}>
              <div className="iitc-iris-mod-grid">
                {Array.from({ length: 4 }, (_, index) => {
                  const mod = portalDetails.mods?.[index];
                  const modStats = mod ? formatModStats(mod.stats) : '';
                  return (
                    <div
                      className={`iitc-iris-slot iitc-iris-mod-slot ${mod ? '' : 'iitc-iris-empty-slot'}`}
                      key={`mod-${index}`}
                      style={formatIitcColorVars(getIitcRarityColor(mod?.rarity))}
                    >
                      {mod ? (
                        <>
                          <span className="iitc-iris-portal-mod-name">{mod.rarity.replace(/_/g, ' ')} {formatModName(mod.name)}</span>
                          <StatusText className={`iitc-iris-agent-name ${getCommTeamClass(portal.team)}`}>{mod.owner}</StatusText>
                          {modStats && <StatusText>{modStats}</StatusText>}
                        </>
                      ) : (
                        <StatusText>empty</StatusText>
                      )}
                    </div>
                  );
                })}
              </div>
            </PortalDetailSection>
            <PortalDetailSection sectionId="resonators" portalSections={props.portalSections} setPortalSectionOpen={props.setPortalSectionOpen}>
              <div className="iitc-iris-resonator-grid">
                {RESONATOR_PANEL_ORDER.map((resonatorIndex, panelIndex) => {
                  if (resonatorIndex === null) {
                    return (
                      <span className="iitc-iris-slot iitc-iris-resonator-center" key="portal-center" title={portal.title || portal.guid}>
                        portal
                      </span>
                    );
                  }
                  const resonator = portalDetails.resonators?.[resonatorIndex];
                  const resonatorHealth = resonator ? formatResonatorEnergyPercent(resonator.level, resonator.energy) : 0;
                  return (
                    <span
                      className={`iitc-iris-slot iitc-iris-resonator-slot ${resonator ? '' : 'iitc-iris-empty-slot'}`}
                      key={`resonator-${panelIndex}`}
                      style={resonator ? `${formatIitcColorVars(getIitcLevelColor(resonator.level)) ?? ''}` : undefined}
                      title={resonator ? `${resonator.owner} ${resonator.energy} XM, ${resonatorHealth}% charged` : 'empty resonator slot'}
                    >
                      {resonator ? (
                        <>
                          <span className="iitc-iris-resonator-level">L{resonator.level}</span>
                          <span className="iitc-iris-resonator-energy">{formatResonatorEnergy(resonator.energy)}</span>
                          <span className={`iitc-iris-resonator-owner ${getCommTeamClass(portal.team)}`}>{resonator.owner}</span>
                          <span className="iitc-iris-resonator-percent">{resonatorHealth}%</span>
                          <span className="iitc-iris-resonator-fill" style={`width: ${resonatorHealth}%;`} />
                        </>
                      ) : (
                        <StatusText>empty</StatusText>
                      )}
                    </span>
                  );
                })}
              </div>
            </PortalDetailSection>
          </>
        )}
        {detailsStatus === 'auth' && !props.portalSections.details && props.inlineAuthActions}
        <PortalDetailSection sectionId="details" portalSections={props.portalSections} setPortalSectionOpen={props.setPortalSectionOpen}>
          {portalDetails?.status === 'ready'
            ? <PortalStatistics details={portalDetails} showMap={props.closePortalDetails} summary />
            : <>
              {portalDetails?.error && (
                <StatusText className="iitc-iris-warning" title={portalDetails.error}>
                  {getAuthErrorMessage(portalDetails.status, portalDetails.error)}
                </StatusText>
              )}
              {detailsStatus === 'auth' && props.inlineAuthActions}
              <EmptyState>
                {detailsStatus === 'loading' ? 'Fetching portal details...'
                  : detailsStatus === 'error' || detailsStatus === 'auth' ? 'Portal details unavailable. Select the portal again to retry.'
                    : 'Waiting for portal details.'}
              </EmptyState>
            </>}
        </PortalDetailSection>
        {portalDetails?.status === 'ready' && (
          <details className="iitc-iris-portal-section">
            <summary className="iitc-iris-section-summary">Advanced statistics</summary>
            <div className="iitc-iris-portal-section-body">
              <PortalStatistics details={portalDetails} showMap={props.closePortalDetails} />
            </div>
          </details>
        )}
        {props.openConnectedPortal && <PortalConnections portal={portal} openPortal={props.openConnectedPortal}
          showLink={props.showPortalLink} />}
        {portalDetails?.status === 'ready' && (
          <PortalDetailSection sectionId="facts" portalSections={props.portalSections} setPortalSectionOpen={props.setPortalSectionOpen}>
            <dl className="iitc-iris-portal-panel-grid iitc-iris-portal-facts" aria-label="Portal facts">
              <dt>Mitigation</dt>
              <dd>
                {portalDetails.mitigation
                  ? `${Math.round(portalDetails.mitigation.total)} total, ${Math.round(portalDetails.mitigation.shields)} shields, ${Math.round(portalDetails.mitigation.links)} links`
                  : 'Unavailable'}
              </dd>
              <dt>History</dt>
              <dd>
                {portalDetails.history
                  ? [
                    portalDetails.history.captured ? 'captured' : 'not captured',
                    portalDetails.history.visited ? 'visited' : 'not visited',
                    portalDetails.history.scoutControlled ? 'scout controlled' : 'not scout controlled',
                  ].join(' / ')
                  : 'Unavailable'}
              </dd>
              <dt>Intel markers</dt>
              <dd>
                {portal.ornaments.length} ornaments, {portal.artifacts.length} artifacts
              </dd>
              <dt>Missions</dt>
              <dd>
                {hasMissions ? (
                  <div className="iitc-iris-portal-mission-enrichment">
                    <b>{missionSummary}</b>
                    <span className="iitc-iris-portal-mission-meta">
                      {portalMissionState
                        ? portalMissionState.cached
                          ? 'cached'
                          : portalMissionState.elapsedMs !== undefined
                            ? `request ${formatElapsedSeconds(portalMissionState.elapsedMs)}s`
                            : portalMissionState.status
                        : 'from portal details'}
                    </span>
                    <ActionButton onClick={props.openSelectedPortalMissions} disabled={portalMissionState?.status === 'loading'} title="Open missions starting at this portal">
                      {portalMissionState?.status === 'loading' ? 'Loading' : 'Open'}
                    </ActionButton>
                  </div>
                ) : 'None shown'}
              </dd>
            </dl>
          </PortalDetailSection>
        )}
        {props.drawings && props.showDrawing && props.deleteDrawing && props.editDrawing &&
          <PortalDrawings key={portal.guid} rows={props.drawings} showDrawing={props.showDrawing}
            deleteDrawing={props.deleteDrawing} editDrawing={props.editDrawing} startDrawing={props.startDrawing} />}
        <PortalDirections key={portal.guid} portal={portal} />
        {props.openPublicComm && props.selectActivityPortal && <PortalActivity portal={portal}
          openPublicComm={props.openPublicComm} selectPortal={props.selectActivityPortal} />}
      </div>
    </div>
  </PanelFrame>;
}
