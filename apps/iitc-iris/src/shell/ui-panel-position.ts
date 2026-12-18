import {useEffect, useState} from 'preact/hooks';
import {readLocalStorage, writeLocalStorage} from '../platform/storage';

export type UiPanelPosition = 'left' | 'center' | 'right';
const STORAGE_KEY = 'iitc-iris:ui-panel-position';

export function isUiPanelPosition(value: unknown): value is UiPanelPosition {
  return value === 'left' || value === 'center' || value === 'right';
}

export function useUiPanelPosition(): {panelPosition: UiPanelPosition; setPanelPosition: (position: UiPanelPosition) => void} {
  const [panelPosition, setPanelPosition] = useState<UiPanelPosition>(() => readLocalStorage(storage => {
    const value = storage?.getItem(STORAGE_KEY);
    return isUiPanelPosition(value) ? value : 'center';
  }, () => 'center'));
  useEffect(() => {
    writeLocalStorage(storage => storage?.setItem(STORAGE_KEY, panelPosition));
  }, [panelPosition]);
  return {panelPosition, setPanelPosition};
}
