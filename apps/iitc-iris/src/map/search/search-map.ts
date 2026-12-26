import type {IitcBounds, IitcLatLng} from '@iris/iitc-core';
import type {IitcIrisSearchResult} from '../../messages';

type SearchZoomEvent = 'zoomstart' | 'zoomend';

export interface SearchMap {
  getBounds: () => IitcBounds;
  setView: (point: IitcLatLng, zoom: number) => void;
  fitBounds: (bounds: IitcBounds, maxZoom: number) => void;
  on: (event: SearchZoomEvent, listener: () => void) => void;
  off: (event: SearchZoomEvent, listener: () => void) => void;
}

export interface SearchOverlay {
  clear: () => void;
  drawPoint: (point: IitcLatLng, radius: number, fillOpacity: number, opacity?: number) => void;
  drawResult: (result: IitcIrisSearchResult) => void;
}
