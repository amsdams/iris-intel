import {applyIitcPlayerTrackerCommMessages, getIitcPlayerTrackerDiagnostics, getIitcPlayerTrackerLatLng,
  getIitcPlayerTrackerLimit, getIitcPlayerTrackerTraceAgeBucket, isIitcPlayerTrackerEnabled,
  isIitcPlayerTrackerTeamVisible, isIitcPlayerTrackerVisibleForZoom, pruneIitcPlayerTrackerStored,
  IITC_PLAYER_TRACKER_LINE_COLOR, IITC_PLAYER_TRACKER_MAX_TIME, IITC_PLAYER_TRACKER_MIN_ZOOM,
  type IitcCommMessage, type IitcPlayerTrackerDiagnostics, type IitcPlayerTrackerStored} from '@iris/iitc-core';
import type {IitcIrisLayerSettings} from '../../messages';

export interface PlayerTrackerTrace {
  from: [number, number];
  to: [number, number];
  color: string;
  weight: number;
  opacity: number;
}

export interface PlayerTrackerRuntime {
  renderPlayerTracker: () => void;
  processPlayerTrackerCommMessages: (messages: IitcCommMessage[]) => void;
  getDiagnostics: () => IitcPlayerTrackerDiagnostics;
  clearMarkers: () => void;
  dispose: () => void;
  snapshot: () => PlayerTrackerSnapshot;
  restore: (snapshot: PlayerTrackerSnapshot) => void;
}

export interface PlayerTrackerSnapshot {
  stored: IitcPlayerTrackerStored;
  latestCommTime: number | null;
  processedGuids: ReadonlySet<string>;
  paused: ReadonlyMap<string, number>;
}

const MAX_PAUSED_MESSAGE_GUIDS = 8192;

export function createPlayerTrackerState(options: {
  getZoom: () => number | undefined;
  getLayerSettings: () => IitcIrisLayerSettings;
  repostLatestEntityStatus: () => void;
  renderTraces: (traces: PlayerTrackerTrace[]) => void;
  markers: {render: (players: IitcPlayerTrackerStored, now: number) => number; clear: () => void};
}): PlayerTrackerRuntime {
  const {markers, renderTraces, repostLatestEntityStatus} = options;
  let playerTrackerStored: IitcPlayerTrackerStored = {};
  let playerTrackerLatestCommTime: number | null = null;
  let playerTrackerDiagnostics: IitcPlayerTrackerDiagnostics = getIitcPlayerTrackerDiagnostics(playerTrackerStored);
  const playerTrackerProcessedCommGuids = new Set<string>();
  const pausedMessageGuids = new Map<string, number>();
  function renderPlayerTracker(): void {
    playerTrackerStored = pruneIitcPlayerTrackerStored(playerTrackerStored);

    if (!isPlayerTrackerVisible()) {
      renderTraces([]);
      markers.clear();
      updatePlayerTrackerDiagnostics(0, 0);
      repostLatestEntityStatus();
      return;
    }

    const now = Date.now();
    const traces: PlayerTrackerTrace[] = [];
    const visiblePlayers: IitcPlayerTrackerStored = {};

    for (const [playerName, player] of Object.entries(playerTrackerStored)) {
      if (player.events.length === 0) continue;
      if (!isIitcPlayerTrackerTeamVisible(player.team, options.getLayerSettings())) continue;

      for (let index = 1; index < player.events.length; index += 1) {
        const current = player.events[index];
        const previous = player.events[index - 1];
        const currentLatLng = getIitcPlayerTrackerLatLng(current);
        const previousLatLng = getIitcPlayerTrackerLatLng(previous);
        if (currentLatLng[0] === previousLatLng[0] && currentLatLng[1] === previousLatLng[1]) continue;
        const ageBucket = getIitcPlayerTrackerTraceAgeBucket(current.time, now);
        traces.push({from: previousLatLng, to: currentLatLng, color: IITC_PLAYER_TRACKER_LINE_COLOR,
          weight: 2 - 0.25 * ageBucket, opacity: 1 - 0.2 * ageBucket});
      }

      visiblePlayers[playerName] = player;
    }

    renderTraces(traces);
    updatePlayerTrackerDiagnostics(markers.render(visiblePlayers, now), traces.length);
    repostLatestEntityStatus();
  }

  function isPlayerTrackerVisible(): boolean {
    return isIitcPlayerTrackerVisibleForZoom(options.getLayerSettings(), options.getZoom(), IITC_PLAYER_TRACKER_MIN_ZOOM);
  }

  function updatePlayerTrackerDiagnostics(markers = playerTrackerDiagnostics.markers, traces = playerTrackerDiagnostics.traces): void {
    playerTrackerDiagnostics = getIitcPlayerTrackerDiagnostics(playerTrackerStored, {
      enabled: isIitcPlayerTrackerEnabled(options.getLayerSettings()),
      visible: isPlayerTrackerVisible(),
      markers,
      traces,
      latestCommTime: playerTrackerLatestCommTime,
      minZoom: IITC_PLAYER_TRACKER_MIN_ZOOM,
      maxAgeMs: IITC_PLAYER_TRACKER_MAX_TIME,
    });
  }

  function processPlayerTrackerCommMessages(messages: IitcCommMessage[]): void {
    const limit = getIitcPlayerTrackerLimit();
    for (const [guid, time] of pausedMessageGuids) if (time < limit) pausedMessageGuids.delete(guid);
    if (options.getLayerSettings().playerTrackerActive === false) {
      for (const {guid, time} of messages) {
        if (time >= limit && !playerTrackerProcessedCommGuids.has(guid)) pausedMessageGuids.set(guid, time);
      }
      // Keep exclusions for recent deliveries, even when the public buffer changes area.
      if (pausedMessageGuids.size > MAX_PAUSED_MESSAGE_GUIDS) {
        for (const guid of pausedMessageGuids.keys()) {
          pausedMessageGuids.delete(guid);
          if (pausedMessageGuids.size <= MAX_PAUSED_MESSAGE_GUIDS) break;
        }
      }
      return;
    }
    const result = applyIitcPlayerTrackerCommMessages({
      messages: pausedMessageGuids.size ? messages.filter(({guid}) => !pausedMessageGuids.has(guid)) : messages,
      stored: playerTrackerStored,
      processedGuids: playerTrackerProcessedCommGuids,
      latestCommTime: playerTrackerLatestCommTime,
    });
    playerTrackerProcessedCommGuids.clear();
    for (const guid of result.processedGuids) playerTrackerProcessedCommGuids.add(guid);
    playerTrackerStored = result.stored;
    playerTrackerLatestCommTime = result.latestCommTime;
  }

  return {
    renderPlayerTracker, processPlayerTrackerCommMessages,
    getDiagnostics: () => playerTrackerDiagnostics,
    clearMarkers: markers.clear,
    dispose: markers.clear,
    snapshot: () => ({stored: playerTrackerStored, latestCommTime: playerTrackerLatestCommTime,
      processedGuids: new Set(playerTrackerProcessedCommGuids), paused: new Map(pausedMessageGuids)}),
    restore(snapshot): void {
      playerTrackerStored = snapshot.stored;
      playerTrackerLatestCommTime = snapshot.latestCommTime;
      playerTrackerProcessedCommGuids.clear();
      for (const guid of snapshot.processedGuids) playerTrackerProcessedCommGuids.add(guid);
      pausedMessageGuids.clear();
      for (const [guid, time] of snapshot.paused) pausedMessageGuids.set(guid, time);
    },
  };
}
