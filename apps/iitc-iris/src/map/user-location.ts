import type {IitcLatLng} from '@iris/iitc-core';
import type {IitcIrisMessage} from '../messages';

export interface UserLocation extends IitcLatLng {
  accuracy?: number;
}

export function readUserLocation({userLat, userLng, userAccuracy}: IitcIrisMessage): UserLocation | undefined {
  if (typeof userLat !== 'number' || !Number.isFinite(userLat) || Math.abs(userLat) > 90 ||
    typeof userLng !== 'number' || !Number.isFinite(userLng) || Math.abs(userLng) > 180) return undefined;
  const accuracy = typeof userAccuracy === 'number' && Number.isFinite(userAccuracy) && userAccuracy > 0
    ? userAccuracy : undefined;
  return {lat: userLat, lng: userLng, accuracy};
}
