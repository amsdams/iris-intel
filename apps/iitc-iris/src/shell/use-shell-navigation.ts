import {useCallback, useEffect, useRef, useState, type Dispatch, type StateUpdater} from 'preact/hooks';
import type {IitcIrisMessage} from '../messages';
import {isSidePanelId, isToolEnabled, type OptionalToolAvailability, type IitcIrisSheetId, type IitcIrisSidePanelId} from './menu-registry';
import {closeSheetToMapCommand, openSheetCommand, toggleSheetCommand} from './sheet-navigation-actions';
import {loadStoredActiveSheet, storeActiveSheet, storeSidePanelId} from './storage-settings';

interface ShellNavigation {
  activeSheet: IitcIrisSheetId;
  activeSidePanel: IitcIrisSidePanelId | null;
  portalImageOpen: boolean;
  // The message adapter retains its existing selection/navigation update ordering.
  setActiveSheet: Dispatch<StateUpdater<IitcIrisSheetId>>;
  setActiveSidePanel: Dispatch<StateUpdater<IitcIrisSidePanelId | null>>;
  setPortalImageOpen: Dispatch<StateUpdater<boolean>>;
  openSheet: (sheet: IitcIrisSheetId) => void;
  toggleSheet: (sheet: IitcIrisSheetId) => void;
  closeSheetToMap: () => void;
  closeSheets: () => void;
  openSearch: () => void;
  cancelSearchFocus: () => void;
}

/** Page-owned navigation state; feature-specific requests remain with their workflows. */
export function useShellNavigation(
  postMessage: (message: IitcIrisMessage) => void,
  optionalTools: OptionalToolAvailability,
): ShellNavigation {
  const [portalImageOpen, setPortalImageOpen] = useState(false);
  const [activeSheet, updateActiveSheet] = useState<IitcIrisSheetId>(() => {
    const sheet = loadStoredActiveSheet();
    return isToolEnabled(sheet, optionalTools) ? sheet : 'map';
  });
  const [activeSidePanel, setActiveSidePanel] = useState<IitcIrisSidePanelId | null>(() => {
    const sheet = loadStoredActiveSheet();
    return isSidePanelId(sheet) ? sheet : null;
  });
  const searchFocusFrame = useRef<number | undefined>(undefined);
  const cancelSearchFocus = useCallback((): void => {
    if (searchFocusFrame.current !== undefined) window.cancelAnimationFrame(searchFocusFrame.current);
    searchFocusFrame.current = undefined;
  }, []);
  const setActiveSheet: Dispatch<StateUpdater<IitcIrisSheetId>> = useCallback((action) => {
    cancelSearchFocus();
    updateActiveSheet(action);
  }, [cancelSearchFocus]);
  const closeSheetToMap = useCallback((): void => {
    closeSheetToMapCommand(activeSheet, activeSidePanel, postMessage,
      {setActiveSheet, setActiveSidePanel, storeActiveSheet, storeSidePanelId});
  }, [activeSheet, activeSidePanel, postMessage, setActiveSheet]);
  const openSheet = useCallback((sheet: IitcIrisSheetId): void => {
    if (!isToolEnabled(sheet, optionalTools)) return;
    openSheetCommand(sheet, activeSheet, activeSidePanel, postMessage,
      {setActiveSheet, setActiveSidePanel, storeActiveSheet, storeSidePanelId});
  }, [activeSheet, activeSidePanel, optionalTools, postMessage, setActiveSheet]);
  const toggleSheet = useCallback((sheet: IitcIrisSheetId): void => {
    if (!isToolEnabled(sheet, optionalTools)) return;
    toggleSheetCommand(sheet, activeSheet, activeSidePanel, postMessage,
      {setActiveSheet, setActiveSidePanel, storeActiveSheet, storeSidePanelId});
  }, [activeSheet, activeSidePanel, optionalTools, postMessage, setActiveSheet]);
  useEffect(() => {
    if (!isToolEnabled(activeSheet, optionalTools)) closeSheetToMap();
  }, [activeSheet, closeSheetToMap, optionalTools]);
  const closeSheets = useCallback((): void => {
    setPortalImageOpen(false);
    openSheet('map');
  }, [openSheet]);
  const openSearch = useCallback((): void => {
    openSheet('search');
    // Search may mount on this render; focus after Preact has updated the DOM.
    searchFocusFrame.current = window.requestAnimationFrame(() => {
      searchFocusFrame.current = undefined;
      document.querySelector<HTMLInputElement>('.iitc-iris-search-input')?.focus();
    });
  }, [openSheet]);

  return {activeSheet, activeSidePanel, portalImageOpen, setActiveSheet, setActiveSidePanel, setPortalImageOpen,
    openSheet, toggleSheet, closeSheetToMap, closeSheets, openSearch, cancelSearchFocus};
}

/** Register cleanup at the App effect position so mount effects preserve pending search focus. */
export function useShellNavigationEffects(navigation: ShellNavigation): void {
  const {cancelSearchFocus} = navigation;
  useEffect(() => cancelSearchFocus, [cancelSearchFocus]);
}
