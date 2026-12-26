import type {IitcInventorySummary} from '@iris/iitc-core';
import type {IitcIrisInventoryState, IitcIrisSubscriptionState} from '../../messages';

export interface InventorySnapshot {
  summary?: IitcInventorySummary;
  state: IitcIrisInventoryState;
  subscription: IitcIrisSubscriptionState;
}
