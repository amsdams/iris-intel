import {getIitcPlayerTrackerLatLng, IITC_PLAYER_TRACKER_MAX_DISPLAY_EVENTS, type IitcPlayerTrackerStored} from '@iris/iitc-core';
import type {PlayerTrackerMarkerGroup} from './player-tracker-markers';

export function formatPlayerTrackerAgo(time: number, now = Date.now()): string {
  const seconds = Math.max(0, Math.floor((now - time) / 1000));
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  if (days > 0) return `${days}d${hours % 24}h${minutes % 60}m`;
  if (hours > 0) return `${hours}h${minutes % 60}m`;
  return `${minutes}m`;
}

export function getPlayerTrackerGroupTeam(group: PlayerTrackerMarkerGroup): string {
  const team = group.members[0].player.team;
  return group.members.every(member => member.player.team === team) ? team : 'mixed';
}

export function getPlayerTrackerGroupTitle(group: PlayerTrackerMarkerGroup): string {
  if (group.members.length > 1) return `${group.members.length} agents last seen here`;
  const {name, player} = group.members[0];
  return `${name}, ${formatPlayerTrackerAgo(player.events[player.events.length - 1].time)} ago`;
}

export function createPlayerTrackerPopupContent(options: {
  getZoom: () => number | undefined;
  defaultZoom: number;
  zoomToAndShowPortal: (guid: undefined, lat: number, lng: number, zoom: number) => void;
}): (playerName: string, player: IitcPlayerTrackerStored[string]) => HTMLElement {
  const {getZoom, defaultZoom, zoomToAndShowPortal} = options;
  function createPlayerTrackerPopup(playerName: string, player: IitcPlayerTrackerStored[string]): HTMLElement {
    const root = document.createElement('div');
    root.className = 'plugin-player-tracker-popup iitc-iris-player-tracker-popup';
    const title = document.createElement('span');
    title.className = `nickname ${player.team === 'R' ? 'res' : player.team === 'E' ? 'enl' : 'mac'} iitc-iris-player-tracker-name iitc-iris-player-tracker-${player.team}`;
    title.textContent = playerName;
    root.append(title);

    const last = player.events[player.events.length - 1];
    root.append(document.createElement('br'));
    root.append(document.createTextNode(formatPlayerTrackerAgo(last.time)));
    root.append(document.createElement('br'));
    root.append(createPlayerTrackerPortalLink(last));

    const previous = player.events.slice(-IITC_PLAYER_TRACKER_MAX_DISPLAY_EVENTS, -1).reverse();
    if (previous.length > 0) {
      root.append(document.createElement('br'));
      root.append(document.createElement('br'));
      root.append(document.createTextNode('previous locations:'));
      root.append(document.createElement('br'));

      const table = document.createElement('table');
      table.className = 'iitc-iris-player-tracker-previous-table';
      for (const event of previous) {
        const row = document.createElement('tr');
        const ageCell = document.createElement('td');
        ageCell.textContent = `${formatPlayerTrackerAgo(event.time)} ago`;
        const portalCell = document.createElement('td');
        portalCell.append(createPlayerTrackerPortalLink(event));
        row.append(ageCell, portalCell);
        table.append(row);
      }
      root.append(table);
    }

    return root;
  }

  function createPlayerTrackerPortalLink(event: IitcPlayerTrackerStored[string]['events'][number]): HTMLButtonElement {
    const latLng = getIitcPlayerTrackerLatLng(event);
    const link = document.createElement('button');
    link.type = 'button';
    link.className = 'iitc-iris-player-tracker-link';
    link.textContent = event.name || event.address || 'portal';
    link.title = event.address ? `${event.name || 'portal'}\n${event.address}` : link.textContent;
    link.addEventListener('click', (clickEvent) => {
      clickEvent.preventDefault();
      zoomToAndShowPortal(undefined, latLng[0], latLng[1], Math.max(getZoom() ?? defaultZoom, defaultZoom));
    });
    link.addEventListener('dblclick', (clickEvent) => {
      clickEvent.preventDefault();
      zoomToAndShowPortal(undefined, latLng[0], latLng[1], defaultZoom);
    });
    return link;
  }

  return createPlayerTrackerPopup;
}
