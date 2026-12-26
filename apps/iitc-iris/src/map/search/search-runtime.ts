import {
  createIitcSearchErrorState, createIitcSearchIdleState, createIitcSearchLocalState, createIitcSearchSuccessState,
  getIitcLocalSearchResults, normalizeIitcNominatimResults, normalizeIitcSearchTerm, parseIitcSearchCoordinateResults,
  type IitcNominatimResult,
} from '@iris/iitc-core';
import {IITC_IRIS_MESSAGES, type IitcIrisMessage, type IitcIrisRenderPortal, type IitcIrisSearchResult, type IitcIrisSearchState} from '../../messages';
import type {IitcIrisMapLifetime} from '../map-runtime-lifetime';
import type {SearchMap, SearchOverlay} from './search-map';

const SEARCH_AUTO_MIN_LENGTH = 3;
const SEARCH_RESULT_ZOOM = 15;
const NOMINATIM_SEARCH_URL = 'https://nominatim.openstreetmap.org/search?format=json&polygon_geojson=1&q=';

interface SearchRuntimeOptions {
  getMap: () => SearchMap | undefined;
  getLifetime: () => IitcIrisMapLifetime | undefined;
  getPortals: () => IitcIrisRenderPortal[];
  getPortalRadius: (level: number | undefined, isPlaceholder: boolean) => number;
  selectPortal: (portal: IitcIrisRenderPortal) => void;
  overlay: SearchOverlay;
}

interface SearchRuntime {
  bindMap: (map: SearchMap) => void;
  runSearch: (term: string | undefined, confirmed?: boolean) => Promise<void>;
  clearSearch: () => void;
  cancelOnlineSearch: () => void;
  previewSearchResult: (result: IitcIrisSearchResult | undefined) => void;
  selectSearchResult: (result: IitcIrisSearchResult | undefined) => void;
  invalidateSearch: () => void;
}

/** Page-owned search state; requests are still bound to the current map lifetime. */
export function createSearchRuntime({
  getMap, getLifetime, getPortals, getPortalRadius, selectPortal, overlay,
}: SearchRuntimeOptions): SearchRuntime {
  let latestSearchSequence = 0;
  let onlineSearch: {term: string; controller: AbortController} | undefined;
  let navigationMap: SearchMap | undefined;
  let zooming = false;
  let pendingSelection: IitcIrisSearchResult | undefined;

  function flushSelection(): void {
    const map = navigationMap;
    const lifetime = getLifetime();
    if (!map || !lifetime || !pendingSelection) return;
    // Run after the current map event/frame finishes. Rapid selections coalesce.
    lifetime.requestFrame(() => {
      if (lifetime.signal.aborted || navigationMap !== map || zooming || !pendingSelection) return;
      const result = pendingSelection;
      pendingSelection = undefined;
      navigateToSearchResult(result);
    });
  }

  function onZoomStart(): void { zooming = true; }
  function onZoomEnd(): void {
    zooming = false;
    flushSelection();
  }

  function invalidateSearch(): void {
    latestSearchSequence += 1;
    abortOnlineSearch();
    navigationMap?.off('zoomstart', onZoomStart);
    navigationMap?.off('zoomend', onZoomEnd);
    navigationMap = undefined;
    zooming = false;
    pendingSelection = undefined;
  }

  function bindMap(map: SearchMap): void {
    invalidateSearch();
    navigationMap = map;
    map.on('zoomstart', onZoomStart);
    map.on('zoomend', onZoomEnd);
  }

  function getLocalSearchResults(term: string): IitcIrisSearchResult[] {
    return getIitcLocalSearchResults({
      term,
      portals: getPortals(),
      autoMinLength: SEARCH_AUTO_MIN_LENGTH,
    });
  }

  async function fetchNominatimSearchResults(term: string, signal: AbortSignal): Promise<IitcIrisSearchResult[]> {
    const map = getMap();
    if (!map) return [];
    const lifetime = getLifetime();
    if (!lifetime) return [];
    const bounds = map.getBounds();
    const viewbox = `&viewbox=${bounds.west},${bounds.south},${bounds.east},${bounds.north}`;
    const seen = new Set<string>();
    const results: IitcIrisSearchResult[] = [];

    const fetchResults = async (bounded: boolean): Promise<boolean> => {
      const {text} = await lifetime.fetchText(`${NOMINATIM_SEARCH_URL}${encodeURIComponent(term)}${viewbox}${bounded ? '&bounded=1' : ''}`, {signal});
      signal.throwIfAborted();
      const data = JSON.parse(text) as IitcNominatimResult[];
      if (bounded && data.length === 0) return false;
      results.push(...normalizeIitcNominatimResults(data, seen, 10 - results.length));
      return data.length > 0;
    };

    const hadBoundedResults = await fetchResults(true);
    if (!hadBoundedResults) await fetchResults(false);
    return results;
  }

  function postSearchState(search: IitcIrisSearchState): void {
    window.postMessage({
      type: IITC_IRIS_MESSAGES.searchStatus,
      search,
    } satisfies IitcIrisMessage, '*');
  }

  async function runSearch(term: string | undefined, confirmed = false): Promise<void> {
    const searchTerm = normalizeIitcSearchTerm(term);
    latestSearchSequence += 1;
    const sequence = latestSearchSequence;
    abortOnlineSearch();
    overlay.clear();

    if (!searchTerm) {
      postSearchState(createIitcSearchIdleState(confirmed));
      return;
    }
    if (searchTerm.length < SEARCH_AUTO_MIN_LENGTH && !confirmed) return;

    const localResults = [...getLocalSearchResults(searchTerm), ...parseIitcSearchCoordinateResults(searchTerm)];
    postSearchState(createIitcSearchLocalState({term: searchTerm, confirmed, localResults}));

    if (!confirmed) return;

    const controller = new AbortController();
    onlineSearch = {term: searchTerm, controller};
    const startedAt = performance.now();
    try {
      const onlineResults = await fetchNominatimSearchResults(searchTerm, controller.signal);
      if (sequence !== latestSearchSequence) return;
      postSearchState(createIitcSearchSuccessState({
        term: searchTerm,
        confirmed,
        localResults,
        onlineResults,
        elapsedMs: performance.now() - startedAt,
      }));
    } catch (error) {
      if (sequence !== latestSearchSequence) return;
      postSearchState(createIitcSearchErrorState({
        term: searchTerm,
        confirmed,
        localResults,
        elapsedMs: performance.now() - startedAt,
        error: error instanceof Error ? error.message : String(error),
      }));
    } finally {
      if (onlineSearch?.controller === controller) onlineSearch = undefined;
    }
  }

  function abortOnlineSearch(): void {
    onlineSearch?.controller.abort();
    onlineSearch = undefined;
  }

  function cancelOnlineSearch(): void {
    if (!onlineSearch) return;
    const {term} = onlineSearch;
    abortOnlineSearch();
    latestSearchSequence += 1;
    const localResults = [...getLocalSearchResults(term), ...parseIitcSearchCoordinateResults(term)];
    postSearchState(createIitcSearchLocalState({term, confirmed: false, localResults}));
  }

  function clearSearch(): void {
    latestSearchSequence += 1;
    abortOnlineSearch();
    pendingSelection = undefined;
    overlay.clear();
    postSearchState(createIitcSearchIdleState());
  }

  function previewSearchResult(result: IitcIrisSearchResult | undefined): void {
    overlay.clear();
    if (!result || result.type === 'empty') return;
    if (result.guid) {
      const portal = getPortals().find((candidate) => candidate.guid === result.guid);
      if (portal) {
        overlay.drawPoint({lat: portal.latE6 / 1e6, lng: portal.lngE6 / 1e6},
          Math.max(10, getPortalRadius(portal.level, portal.isPlaceholder) + 4), 0.18, 0.9);
        return;
      }
    }
    if (result.bounds || (typeof result.lat === 'number' && typeof result.lng === 'number')) {
      overlay.drawResult(result);
    }
  }

  function selectSearchResult(result: IitcIrisSearchResult | undefined): void {
    if (!result || result.type === 'empty') return;
    pendingSelection = result;
    flushSelection();
  }

  function navigateToSearchResult(result: IitcIrisSearchResult): void {
    if (!result || result.type === 'empty') return;
    const map = getMap();
    if (!map) return;
    overlay.clear();

    if (result.guid) {
      const portal = getPortals().find((candidate) => candidate.guid === result.guid);
      if (portal) {
        map.setView({lat: portal.latE6 / 1e6, lng: portal.lngE6 / 1e6}, SEARCH_RESULT_ZOOM);
        selectPortal(portal);
        return;
      }
    }

    if (result.bounds) {
      map.fitBounds(result.bounds, SEARCH_RESULT_ZOOM);
      overlay.drawResult(result);
      return;
    }

    if (typeof result.lat === 'number' && typeof result.lng === 'number') {
      const point = {lat: result.lat, lng: result.lng};
      map.setView(point, SEARCH_RESULT_ZOOM);
      overlay.drawPoint(point, 8, 0.24);
    }
  }


  return {bindMap, runSearch, clearSearch, cancelOnlineSearch, previewSearchResult, selectSearchResult, invalidateSearch};
}
