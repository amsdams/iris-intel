import {h} from 'preact';
import {useState} from 'preact/hooks';
import type {IitcIrisSelectedPortal} from '../../messages';
import {readLocalStorage, writeLocalStorage} from '../../platform/storage';
import {ActionButton} from '../../ui/action-button';
import {ControlRow} from '../../ui/control-row';
import {Section} from '../../ui/section';
import {TextInput} from '../../ui/text-input';
import '../../ui/shared/input-surface.css';
import '../../ui/shared/section-summary.css';

const STORAGE_KEY = 'iitc-iris:saved-places:v1';
interface Position {lat: number; lng: number; zoom: number}
interface SavedPlace extends Position {name: string; portalGuid?: string}

function isSavedPlace(value: unknown): value is SavedPlace {
  return value !== null && typeof value === 'object'
    && 'name' in value && typeof value.name === 'string' && Boolean(value.name.trim())
    && 'lat' in value && typeof value.lat === 'number' && Math.abs(value.lat) <= 90
    && 'lng' in value && typeof value.lng === 'number' && Math.abs(value.lng) <= 180
    && 'zoom' in value && typeof value.zoom === 'number' && value.zoom >= 0 && value.zoom <= 24
    && (!('portalGuid' in value) || typeof value.portalGuid === 'string' && Boolean(value.portalGuid.trim()));
}

function placeKey(place: SavedPlace): string {
  return place.portalGuid ? `portal:${place.portalGuid}` : `view:${place.name.toLowerCase()}`;
}

export function useSavedPlaces(): {places: SavedPlace[]; savePlace: (place: SavedPlace) => void; removePlace: (place: SavedPlace) => void} {
  const [places, setPlaces] = useState(() => readLocalStorage(storage => {
    const value: unknown = JSON.parse(storage?.getItem(STORAGE_KEY) ?? 'null');
    if (!Array.isArray(value)) return [];
    return [...new Map(value.filter(isSavedPlace).map(place => [placeKey(place), place])).values()];
  }, () => []));
  const changePlace = (place: SavedPlace, save: boolean): void => {
    setPlaces(current => {
      const key = placeKey(place);
      const remaining = current.filter(entry => placeKey(entry) !== key);
      const next = save ? [...remaining, place] : remaining;
      writeLocalStorage(storage => storage?.setItem(STORAGE_KEY, JSON.stringify(next)));
      return next;
    });
  };
  return {places, savePlace: (place): void => {if (isSavedPlace(place)) changePlace(place, true);},
    removePlace: place => changePlace(place, false)};
}

export interface SavedPlacesProps extends ReturnType<typeof useSavedPlaces> {
  camera: Position;
  selectedPortal: IitcIrisSelectedPortal | null;
  moveToView: (lat: number, lng: number, zoom: number) => void;
  moveToPortal: (guid: string, latE6: number, lngE6: number, zoom: number) => void;
}

export function SavedPlaces({places, savePlace, removePlace, camera, selectedPortal, moveToView, moveToPortal}: SavedPlacesProps): h.JSX.Element {
  const [name, setName] = useState('');
  const viewName = name.trim();
  const replacing = places.some(place => !place.portalGuid && place.name.toLowerCase() === viewName.toLowerCase());
  const bookmarked = places.some(place => place.portalGuid === selectedPortal?.guid && Boolean(place.portalGuid));
  return <Section>
    <details>
      <summary className="iitc-iris-section-summary">Saved places</summary>
      <form onSubmit={event => {
        event.preventDefault();
        if (!viewName) return;
        const lng = ((camera.lng + 180) % 360 + 360) % 360 - 180;
        savePlace({lat: camera.lat, lng, zoom: camera.zoom, name: viewName});
        setName('');
      }}>
        <ControlRow>
          <TextInput className="iitc-iris-input-surface" aria-label="Map view name" placeholder="Name this map view"
            maxLength={60} value={name} onInput={event => setName(event.currentTarget.value)} />
          <ActionButton type="submit" disabled={!viewName}>{replacing ? 'Replace view' : 'Save view'}</ActionButton>
        </ControlRow>
      </form>
      {selectedPortal && <ActionButton disabled={bookmarked} onClick={() => savePlace({name: selectedPortal.title || selectedPortal.guid,
        portalGuid: selectedPortal.guid, lat: selectedPortal.latE6 / 1e6, lng: selectedPortal.lngE6 / 1e6, zoom: Math.max(15, camera.zoom)})}>
        {bookmarked ? 'Portal bookmarked' : 'Bookmark selected portal'}
      </ActionButton>}
      {places.map(place => <ControlRow key={placeKey(place)}>
        <ActionButton onClick={() => {
          if (place.portalGuid) moveToPortal(place.portalGuid, Math.round(place.lat * 1e6), Math.round(place.lng * 1e6), place.zoom);
          else moveToView(place.lat, place.lng, place.zoom);
        }}>{place.name}</ActionButton>
        <ActionButton aria-label={`Remove ${place.name}`} onClick={() => removePlace(place)}>Remove</ActionButton>
      </ControlRow>)}
    </details>
  </Section>;
}
