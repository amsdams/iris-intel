import {describe, expect, it} from 'vitest';
import {formatCommActor, formatCommBounds, formatCommContextTitle, formatCommTimestamp, getCommActorTeamClass, getCommDisplayParts, getCommTeamClass} from './comm-display';
import type {IitcIrisCommMessage} from '../messages';

const message: IitcIrisCommMessage = {
  id: 'message', time: 0, text: 'text', team: 'E', type: 'PLEXT', player: 'Ada', players: ['Ada'], portals: [],
  parts: [{type: 'player', text: '@Ada'}, {type: 'text', text: ' :  hello   world '}],
};

describe('IITC IRIS COMM display', () => {
  it('provides safe presentation for invalid dates without creating an ISO value', () => {
    for (const time of [NaN, Infinity, 8_640_000_000_000_001]) {
      expect(formatCommTimestamp(time)).toEqual({date: 'Unknown date', time: '-', full: 'Invalid timestamp'});
    }
    expect(formatCommTimestamp(0).iso).toBe('1970-01-01T00:00:00.000Z');
  });
  it('removes the actor from message parts and normalizes leading text', () => {
    expect(formatCommActor(message)).toBe('Ada');
    expect(getCommDisplayParts(message)).toEqual([{type: 'text', text: 'hello world '}]);
  });

  it('formats context, bounds, and team classes', () => {
    expect(formatCommContextTitle({...message, players: ['Ada'], portals: [{address: 'Dam Square'}]})).toBe('player: Ada\nportal: Dam Square');
    expect(formatCommBounds({minLatE6: 1, minLngE6: 2, maxLatE6: 3, maxLngE6: 4})).toBe('1,2 to 3,4');
    expect(getCommTeamClass('E')).toBe('is-enlightened');
    expect(getCommTeamClass('N')).toBe('');
  });

  it('uses the Machina nickname only as a fallback for neutral system broadcasts', () => {
    const broadcast = {...message, player: '__MĄCHINÄ__', team: 'N', playerTeam: 'N', type: 'SYSTEM_BROADCAST'};
    expect(getCommActorTeamClass(broadcast)).toBe('is-machina');
    expect(getCommActorTeamClass({...broadcast, player: 'Other agent'})).toBe('');
    expect(getCommActorTeamClass({...broadcast, type: 'PLAYER_GENERATED'})).toBe('');
    expect(getCommActorTeamClass({...broadcast, playerTeam: 'R'})).toBe('is-resistance');
  });
  it('preserves a self-mention in the message body while removing the redundant sender', () => {
    const parts = getCommDisplayParts({...message, parts: [{type: 'player', text: 'Ada', sender: true},
      {type: 'text', text: ' Note to '}, {type: 'player', text: 'Ada', at: true}, {type: 'text', text: ': remember'}]});
    expect(parts.filter(part => part.type === 'player')).toEqual([{type: 'player', text: 'Ada', at: true}]);
  });
});
