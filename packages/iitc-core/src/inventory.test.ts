import {describe, expect, it} from 'vitest';
import {getIitcInventoryPortalKeyCount, parseIitcInventoryPortalLocation, parseIitcInventoryResponse, summarizeIitcInventory, type IitcInventoryResponse} from './inventory';

describe('IITC inventory parser', () => {
  it('decodes signed key coordinates and rejects malformed or out-of-range locations', () => {
    expect(parseIitcInventoryPortalLocation('031c8240,ffbe6320')).toEqual({latE6: 52_200_000, lngE6: -4_300_000});
    expect(parseIitcInventoryPortalLocation('0,0')).toEqual({latE6: 0, lngE6: 0});
    for (const value of [null, '31c8240', '31c8240,xyz', '7fffffff,0', '0,7fffffff', '0,100000000']) {
      expect(parseIitcInventoryPortalLocation(value)).toBeUndefined();
    }
  });
  it('summarizes items, keys, and capsule contents from Intel inventory tuples', () => {
    const response: IitcInventoryResponse = {
      result: [
        ['reso-1', 1, {resourceWithLevels: {resourceType: 'EMITTER_A', level: 8}}],
        ['key-1', 2, {
          resource: {resourceType: 'PORTAL_LINK_KEY', resourceRarity: 'VERY_COMMON'},
          portalCoupler: {
            portalGuid: 'portal-a',
            portalLocation: '03123456,04123456',
            portalTitle: 'Portal A',
            portalAddress: 'Address A',
          },
        }],
        ['cap-1', 3, {
          resource: {resourceType: 'KEY_CAPSULE', resourceRarity: 'VERY_RARE'},
          moniker: {differentiator: 'CAPS'},
          container: {
            currentCapacity: 100,
            currentCount: 3,
            stackableItems: [
              {
                itemGuids: ['key-2', 'key-3'],
                exampleGameEntity: ['key-2', 4, {
                  resource: {resourceType: 'PORTAL_LINK_KEY', resourceRarity: 'VERY_COMMON'},
                  portalCoupler: {
                    portalGuid: 'portal-a',
                    portalLocation: '03123456,04123456',
                    portalTitle: 'Portal A',
                    portalAddress: 'Address A',
                  },
                }],
              },
              {
                itemGuids: ['xmp-1'],
                exampleGameEntity: ['xmp-1', 5, {resourceWithLevels: {resourceType: 'EMP_BURSTER', level: 7}}],
              },
            ],
          },
        }],
      ],
    };

    const items = parseIitcInventoryResponse(response);
    const summary = summarizeIitcInventory(items);

    expect(summary.rawItems).toBe(3);
    expect(summary.totalItems).toBe(6);
    expect(summary.itemCounts.find((item) => item.type === 'EMITTER_A')?.count).toBe(1);
    expect(summary.itemCounts.find((item) => item.type === 'EMP_BURSTER')?.capsuleCounts.CAPS).toBe(1);
    expect(summary.capsuleCounts[0]).toMatchObject({id: 'CAPS', type: 'Key Capsule', count: 3, items: 1, keys: 2});
    expect(getIitcInventoryPortalKeyCount(summary, 'portal-a')).toMatchObject({count: 3, capsuleCounts: {CAPS: 2}});
  });
});
