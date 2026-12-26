import type {IitcGetEntitiesResponse, IitcMapDataPlan} from '@iris/iitc-core';

export function getTileDebugSpecs(plan: IitcMapDataPlan, response: IitcGetEntitiesResponse): {
  bounds: IitcMapDataPlan['tiles'][number]['bounds']; color: string; fillOpacity: number;
}[] {
  const payloads = response.result?.map ?? {};
  return plan.tiles.map(({id, bounds}) => {
    const payload = payloads[id];
    const hasEntities = (payload?.gameEntities?.length ?? 0) > 0;
    return {bounds, color: payload ? (hasEntities ? '#00ff73' : '#ffce00') : '#ff1010', fillOpacity: hasEntities ? 0.08 : 0.14};
  });
}
