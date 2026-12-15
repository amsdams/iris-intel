import {h, type RefObject} from 'preact';
import {useCallback, useEffect, useLayoutEffect, useRef, useState} from 'preact/hooks';
import {
  isDrawingTool,
  MENU_TOOL_REGISTRY,
  PRIMARY_MENU_REGISTRY,
  SELECTED_MENU_SHEET_REGISTRY,
  type DrawingToolId,
  type IitcIrisMenuTool,
  type IitcIrisPrimaryMenuId,
  type IitcIrisSheetId,
  type IitcIrisToolId,
} from './menu-registry';
import type {IitcIrisCommState, IitcIrisCommTab, IitcIrisMissionsState} from '../messages';

interface IitcIrisSheetTabBarProps {
  pinnedTools: readonly IitcIrisToolId[];
  disabledDrawingTools: readonly DrawingToolId[];
  closeToolMenuRef: RefObject<(() => boolean) | null>;
  activePrimaryMenu: IitcIrisPrimaryMenuId;
  togglePrimaryMenu: (id: IitcIrisPrimaryMenuId) => void;
  selectedPrimaryLabel: string;
  hasSelectedObject: boolean;
  activeSheet: IitcIrisSheetId;
  selectedKind: 'portal' | 'link' | 'field' | null;
  toggleSheet: (sheet: IitcIrisSheetId) => void;
  openSheet: (sheet: IitcIrisSheetId) => void;
  toggleMissionsSheet: (source: 'view' | 'portal') => void;
  missionsState: IitcIrisMissionsState;
  commState: IitcIrisCommState;
  selectCommTab: (tab: IitcIrisCommTab) => void;
  locate: () => void;
}

export function IitcIrisSheetTabBar({
  pinnedTools,
  disabledDrawingTools,
  closeToolMenuRef,
  activePrimaryMenu,
  togglePrimaryMenu,
  selectedPrimaryLabel,
  hasSelectedObject,
  activeSheet,
  selectedKind,
  toggleSheet,
  openSheet,
  toggleMissionsSheet,
  missionsState,
  commState,
  selectCommTab,
  locate,
}: IitcIrisSheetTabBarProps): h.JSX.Element {
  const [group, setGroup] = useState<IitcIrisPrimaryMenuId | null>(null);
  const choicesRef = useRef<HTMLDivElement>(null);
  const secondaryRef = useRef<HTMLDivElement>(null);
  const [overflow, setOverflow] = useState({start: false, end: false});
  const groupButtonRef = useRef<HTMLButtonElement | null>(null);
  const restoreGroupFocus = useRef(false);
  const activeMenuLabel = activePrimaryMenu === 'selected' ? selectedPrimaryLabel
    : PRIMARY_MENU_REGISTRY.find(menu => menu.id === activePrimaryMenu)?.label;
  const selectedDetails = SELECTED_MENU_SHEET_REGISTRY.find(entry => entry.selectedKind === selectedKind)?.id;
  const tools = MENU_TOOL_REGISTRY.filter(entry => entry.primaryMenu === activePrimaryMenu
    && !disabledDrawingTools.some(id => id === entry.id)
    && (entry.id !== 'selectedDetails' || selectedDetails)
    && (entry.id !== 'portalMissions' || selectedKind === 'portal'));
  const shownInMenuRow = (entry: IitcIrisMenuTool): boolean => isDrawingTool(entry.id) || pinnedTools.includes(entry.id);
  const menuRowTools = tools.filter(shownInMenuRow);
  const moreTools = tools.filter(entry => !shownInMenuRow(entry));
  const showToolMenu = group === activePrimaryMenu && moreTools.length > 0;
  const closeGroup = useCallback((): void => {
    restoreGroupFocus.current = true;
    setGroup(null);
  }, []);
  useEffect(() => {setGroup(null);}, [activePrimaryMenu, activeSheet]);
  useLayoutEffect(() => {
    if (!showToolMenu) {
      if (restoreGroupFocus.current) {
        restoreGroupFocus.current = false;
        groupButtonRef.current?.focus();
      }
      return undefined;
    }
    choicesRef.current?.querySelector('button')?.focus();
    closeToolMenuRef.current = (): boolean => {
      closeGroup();
      return true;
    };
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      closeGroup();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return (): void => {
      closeToolMenuRef.current = null;
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [showToolMenu, closeGroup, closeToolMenuRef]);
  useEffect(() => {
    const row = secondaryRef.current;
    if (!row) return undefined;
    const update = (): void => {
      const start = row.scrollLeft > 1;
      const end = row.scrollWidth - row.clientWidth - row.scrollLeft > 1;
      setOverflow(current => current.start === start && current.end === end ? current : {start, end});
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(row);
    for (const child of row.children) observer.observe(child);
    row.addEventListener('scroll', update, {passive: true});
    return (): void => {observer.disconnect(); row.removeEventListener('scroll', update);};
  }, [activePrimaryMenu, selectedKind, pinnedTools, disabledDrawingTools]);
  const renderToolButton = (
    id: IitcIrisToolId,
    label: string,
    onClick: () => void,
    active?: boolean,
    disabled = false,
  ): h.JSX.Element => (
    <button
      className={`iitc-iris-sheet-tab iitc-iris-sheet-subtab ${active ? 'is-active' : ''}`}
      type="button"
      onClick={() => {
        if (showToolMenu) closeGroup();
        onClick();
      }}
      aria-pressed={active}
      disabled={disabled}
      key={id}
    >
      {label}
    </button>
  );

  const renderPrimaryMenuTab = (menu: typeof PRIMARY_MENU_REGISTRY[number]): h.JSX.Element => {
    const label = menu.id === 'selected' ? selectedPrimaryLabel : menu.label;
    return (
      <button
        className={`iitc-iris-sheet-tab ${activePrimaryMenu === menu.id ? 'is-active' : ''}`}
        type="button"
        onClick={() => {
          if (menu.id === group && showToolMenu) closeGroup();
          else {setGroup(null); togglePrimaryMenu(menu.id);}
        }}
        disabled={menu.id === 'selected' && !hasSelectedObject}
        aria-pressed={activePrimaryMenu === menu.id}
        title={`${label} menu (${menu.shortcut})`}
        key={menu.id}
      >
        {label}
      </button>
    );
  };

  const isToolActive = (entry: IitcIrisMenuTool): boolean => {
    if ('commTab' in entry) return activeSheet === 'comm' && commState.tab === entry.commTab;
    if (entry.id === 'portalMissions') return activeSheet === 'missions' && missionsState.source === 'portal';
    if (entry.id === 'selectedDetails') return activeSheet === selectedDetails;
    if (entry.id === 'missions') return activeSheet === 'missions' && missionsState.source !== 'portal';
    return 'sheet' in entry && activeSheet === entry.sheet;
  };

  const renderTool = (entry: IitcIrisMenuTool): h.JSX.Element | null => {
    const {id, label} = entry;
    const active = isToolActive(entry);
    if ('commTab' in entry) {
      return renderToolButton(id, label, () => selectCommTab(entry.commTab), active, active && commState.status === 'loading');
    }
    if (entry.id === 'locate') {
      return renderToolButton(id, label, () => {openSheet('map'); locate();});
    }
    if (id === 'selectedDetails') {
      if (!selectedDetails) return null;
      return renderToolButton(id, label, () => {
        if (selectedDetails === 'portal') toggleSheet(selectedDetails);
        else openSheet(selectedDetails);
      }, active);
    }
    if (id === 'missions' || id === 'portalMissions') {
      return renderToolButton(id, label, () => toggleMissionsSheet(id === 'portalMissions' ? 'portal' : 'view'), active);
    }
    return 'sheet' in entry ? renderToolButton(id, label, () => toggleSheet(entry.sheet), active) : null;
  };

  return (
    <nav className="iitc-iris-sheet-tabbar" aria-label="Panels">
      {showToolMenu && <div id="iitc-iris-more-tools" ref={choicesRef} className="iitc-iris-menu-choices"
        role="group" aria-label={`More ${activeMenuLabel} tools`}>
        <button className="iitc-iris-sheet-tab" type="button" onClick={closeGroup}>
          Back to {activeMenuLabel} menu
        </button>
        {moreTools.map(renderTool)}
      </div>}
      <div className="iitc-iris-sheet-tabbar-primary">
        {PRIMARY_MENU_REGISTRY.map(renderPrimaryMenuTab)}
      </div>
      <div className="iitc-iris-sheet-tabbar-secondary">
        <div className="iitc-iris-menu-strip">
          {overflow.start && <span className="iitc-iris-menu-scroll-hint is-start" aria-hidden="true">‹</span>}
          <div className="iitc-iris-menu-scroll" ref={secondaryRef}>
            {activePrimaryMenu === 'system' && renderToolButton('panelSettings', 'Customize', () => toggleSheet('panelSettings'), activeSheet === 'panelSettings')}
            {menuRowTools.map(renderTool)}
          </div>
          {overflow.end && <span className="iitc-iris-menu-scroll-hint is-end" aria-hidden="true">›</span>}
        </div>
        {moreTools.length > 0 && (
          <button ref={groupButtonRef}
            className={`iitc-iris-sheet-tab iitc-iris-sheet-subtab iitc-iris-more-tools ${moreTools.some(isToolActive) ? 'is-active' : ''}`}
            type="button" aria-expanded={showToolMenu} aria-controls={showToolMenu ? 'iitc-iris-more-tools' : undefined}
            onClick={() => {if (showToolMenu) closeGroup(); else setGroup(activePrimaryMenu);}}>
            More tools
          </button>
        )}
      </div>
    </nav>
  );
}
