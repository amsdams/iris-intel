import {h} from 'preact';
import {IITC_IRIS_MESSAGES, type IitcIrisPortalDetailsState} from '../messages';
import {ActionButton} from '../ui/action-button';

function number(value: number): string {return value.toLocaleString(undefined, {maximumFractionDigits: 2});}
function seconds(value: number): string {
  const minutes = Math.floor(value / 60);
  return `${minutes}m ${Math.round(value % 60)}s`;
}

export function PortalStatistics({details, showMap, summary = false}: {details: IitcIrisPortalDetailsState; showMap: () => void; summary?: boolean}): h.JSX.Element | null {
  const stats = details.statistics;
  if (!stats) return null;
  if (summary) return <dl className="iitc-iris-portal-panel-grid iitc-iris-portal-glance" aria-label="Portal statistics at a glance">
    <dt>Link range</dt>
    <dd title={`Base: ${number(stats.range.base)} m; link amp boost: ×${number(stats.range.boost)}`}>
      <ActionButton disabled={stats.range.range <= 0} title="Zoom to portal link range"
        onClick={() => {
          window.postMessage({type: IITC_IRIS_MESSAGES.zoomPortalRange}, '*');
          showMap();
        }}>
        {number(stats.range.range)} m
      </ActionButton>{!stats.range.isLinkable && ' (needs 8 resonators)'}
    </dd>
    <dt>Energy</dt><dd>{number(stats.currentEnergy)} / {number(stats.totalEnergy)} XM</dd>
    <dt>Attack + capture AP</dt><dd>{number(stats.ap.enemyAp)}</dd>
    {stats.friendly && stats.ap.friendlyAp !== undefined &&
      <><dt>Deploy + upgrade AP</dt><dd>{number(stats.ap.friendlyAp)}</dd></>}
    <dt>Hack cooldown</dt><dd>{stats.hacks.cooldown === undefined
      ? `${seconds(stats.hacks.friendlyCooldown)} friendly / ${seconds(stats.hacks.enemyCooldown)} enemy`
      : seconds(stats.hacks.cooldown)}</dd>
    <dt>Hacks before burnout</dt><dd>{number(stats.hacks.count)}
      {stats.hacks.burnout !== undefined && ` · ${seconds(stats.hacks.burnout)} from first to last`}</dd>
  </dl>;
  return <>
    <dl className="iitc-iris-portal-panel-grid" aria-label="Advanced portal statistics">
      <dt>Outgoing link limit</dt><dd>{number(stats.maxOutgoingLinks)}</dd>
      <dt>Destroy resonators</dt><dd>{number(stats.ap.resoAp)} AP</dd>
      <dt>Destroy links</dt><dd>{number(stats.ap.linkAp)} AP</dd>
      <dt>Destroy fields</dt><dd>{number(stats.ap.fieldAp)} AP</dd>
      <dt>Capture and deploy</dt><dd>{number(stats.ap.captureAp)} AP</dd>
      {stats.ap.reclaimAp > 0 && <><dt>Machina reclaim</dt><dd>{number(stats.ap.reclaimAp)} AP</dd></>}
      {stats.friendly && stats.ap.upgradeCount !== undefined && <>
        <dt>Estimated deployments</dt><dd>{number(stats.ap.deployCount)}</dd>
        <dt>Estimated upgrades</dt><dd>{number(stats.ap.upgradeCount)}</dd>
      </>}
      {stats.attack.forceAmplifier > 0 && <><dt>Force amplifier</dt><dd>×{number(stats.attack.forceAmplifier)}</dd></>}
      {stats.attack.frequency > 0 && <><dt>Attack frequency</dt><dd>×{number(stats.attack.frequency)}</dd></>}
      {stats.attack.hitBonus > 0 && <><dt>Hit bonus</dt><dd>{number(stats.attack.hitBonus)}%</dd></>}
    </dl>
    <p className="iitc-iris-portal-stats-note">Link and field AP uses loaded map data. Hack times are estimates.</p>
  </>;
}
