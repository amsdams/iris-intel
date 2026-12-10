import type {IitcIrisCommMessage, IitcIrisCommState} from '../messages';
import {isIitcCommTimestamp} from '@iris/iitc-core';

export function formatCommActor(message: IitcIrisCommMessage): string {
  return message.player || message.players[0] || (message.auto ? 'system' : 'unknown');
}

export function getCommDisplayParts(message: IitcIrisCommMessage): IitcIrisCommMessage['parts'] {
  const actor = formatCommActor(message).replace(/^@/, '').toLowerCase();
  let prefix = true;
  return message.parts.filter((part) => {
    if (part.type === 'text' && !part.text.trim()) return true;
    const first = prefix;
    prefix = false;
    if (part.type !== 'player') return true;
    return !part.sender && !(first && !part.at && part.text.replace(/^@/, '').toLowerCase() === actor);
  }).map((part, index) => part.type === 'text' && index === 0
    ? {...part, text: part.text.replace(/\s+/g, ' ').replace(/^\s*[,.:;-]\s*/, '').trimStart()}
    : part)
    .filter((part) => part.type !== 'text' || part.text.length > 0);
}

export function formatCommContextTitle(message: IitcIrisCommMessage): string {
  const context = [
    ...message.players.map((player) => `player: ${player}`),
    ...message.portals.map((portal) => `portal: ${portal.name || portal.address || 'portal'}`),
  ];
  return context.length > 0 ? context.join('\n') : message.text || message.type;
}

export function formatCommTime(time: number): string {
  return formatCommTimestamp(time).time;
}

export function formatCommTimestamp(time: number): {iso?: string; date: string; time: string; full: string} {
  if (!isIitcCommTimestamp(time)) return {date: 'Unknown date', time: '-', full: 'Invalid timestamp'};
  const date = new Date(time);
  return {iso: date.toISOString(), date: date.toLocaleDateString(), time: date.toLocaleTimeString(), full: date.toLocaleString()};
}

export function formatCommBounds(bounds: IitcIrisCommState['bounds']): string {
  return bounds ? `${bounds.minLatE6},${bounds.minLngE6} to ${bounds.maxLatE6},${bounds.maxLngE6}` : '-';
}

export function getCommTeamClass(team?: string): string {
  if (team === 'E') return 'is-enlightened';
  if (team === 'R') return 'is-resistance';
  if (team === 'M') return 'is-machina';
  return '';
}

export function getCommActorTeamClass(message: IitcIrisCommMessage): string {
  const teamClass = getCommTeamClass(message.playerTeam || message.team);
  if (teamClass || message.team !== 'N' || message.type !== 'SYSTEM_BROADCAST') return teamClass;
  // Intel can tag Machina link broadcasts as neutral. Match the system nickname for display.
  const name = message.player?.normalize('NFD').replace(/\p{M}/gu, '');
  return name === '__MACHINA__' ? 'is-machina' : teamClass;
}
