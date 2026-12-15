import {h} from 'preact';
import './controls-panel.css';
import '../../ui/panel/panel.css';
import {IitcIrisMapNavigationPanel, IitcIrisMapContextPanel} from './controls-panel';
import {IitcIrisDrawToolsPanel} from '../draw-tools/draw-tools-panel';
import {IitcIrisPortalCountsPanel} from '../portal-analysis/portal-counts-panel';
import {IitcIrisPortalsListPanel} from '../portal-analysis/portals-list-panel';
import {IitcIrisScoreboardPanel} from '../portal-analysis/scoreboard-panel';
import {IitcIrisDisplayPanel} from '../layers/display-panel';
import {formatMapObjectDistance, formatTeamLabel} from '../map-status';
import {type IitcIrisSheetId} from '../../shell/menu-registry';
import {type IitcIrisPanDirection} from '../../shell/keyboard-shortcuts';
import {type IitcIrisMapContextSelection} from '../../portals/selection-lifecycle';
import {type IitcIrisBooleanLayerSettingKey} from '../layers/layer-registry';
import {type DrawToolsLinkEndpointLabels, type DrawToolsLinkStart, type DrawToolsMarkerPortalInfo, type DrawToolsTarget} from '../draw-tools/draw-tools';
import {
  type PortalsListLevelFilter,
  type PortalsListSortField,
  type PortalsListTeamFilter,
  type SortOrder,
} from '../portal-analysis/portal-analysis';
import type {IitcPortalsListEntry, IitcPortalsListSummary} from '@iris/iitc-core';
import {
  type IitcIrisDrawToolsItem,
  type IitcIrisHighlighterSettings,
  type IitcIrisLayerSettings,
  type IitcIrisPortalInsights,
  type IitcIrisMapContextPortalAnchor,
  type IitcIrisPortalAnalysis,
  type IitcIrisPortalHighlighterId,
} from '../../messages';
import {ClearButton} from '../../ui/clear-button';
import {PanelBody, PanelFrame, PanelHeader, PanelTitle} from '../../ui/panel';
import {MapDataNotice} from '../map-data-notice';
import {SavedPlaces, type SavedPlacesProps} from './saved-places';

export interface IitcIrisMapControlsPanelContainerProps {
  savedPlaces: SavedPlacesProps;
  activeSheet: IitcIrisSheetId;
  closeSheets: () => void;

  canPan: boolean;
  geolocationStatus: string;
  locateBrowserPosition: () => void;
  panMap: (direction: IitcIrisPanDirection) => void;
  zoomMap: (delta: number) => void;

  mapContext: IitcIrisMapContextSelection | null;
  centerMapContext: () => void;
  copyMapContextGuid: () => void;
  copyMapContextLatLng: () => void;
  copyMapContextPortalGuids: () => void;
  copyMapContextUrl: () => void;
  copyStatus: string;
  selectMapContextAnchor: (anchor: IitcIrisMapContextPortalAnchor) => void;

  drawToolsItems: IitcIrisDrawToolsItem[];
  drawLinksEnabled: boolean;
  drawMarkersEnabled: boolean;
  drawToolsClearConfirm: 'polyline' | 'marker' | null;
  editingDrawToolsMarkerIndex: number | null;
  drawToolsImportMerge: boolean;
  drawToolsImportStatus: string;
  drawToolsImportText: string;
  drawToolsLinkItems: Extract<IitcIrisDrawToolsItem, {type: 'polyline'}>[];
  drawToolsLinkEndpointLabelsByStorageIndex: Record<number, DrawToolsLinkEndpointLabels>;
  drawToolsLinkStart: DrawToolsLinkStart | null;
  drawToolsMarkerItems: Extract<IitcIrisDrawToolsItem, {type: 'marker'}>[];
  drawToolsMarkerLabel: string;
  drawToolsMarkerPortalInfoByStorageIndex: Record<number, DrawToolsMarkerPortalInfo>;
  drawToolsTarget: DrawToolsTarget | null;
  addDrawToolsLinkPoint: () => void;
  addDrawToolsMarker: (color: string) => void;
  centerDrawToolsItem: (item: IitcIrisDrawToolsItem) => void;
  clearDrawToolsItems: (itemType?: 'polyline' | 'marker') => void;
  copyDrawToolsItems: (itemType?: 'polyline' | 'marker') => void;
  deleteDrawToolsAtContext: (itemType?: 'polyline' | 'marker') => void;
  deleteDrawToolsItem: (item: IitcIrisDrawToolsItem) => void;
  importDrawToolsItems: () => void;
  saveDrawToolsMarkerLabel: (item: Extract<IitcIrisDrawToolsItem, {type: 'marker'}>, label: string) => void;
  setEditingMarkerIndex: (index: number | null) => void;
  setImportMerge: (value: boolean) => void;
  setImportText: (value: string) => void;
  setLinkStart: (value: DrawToolsLinkStart | null) => void;
  setMarkerLabel: (value: string) => void;
  undoDrawToolsItem: (itemType?: 'polyline' | 'marker') => void;

  portalAnalysis: IitcIrisPortalAnalysis | null;
  cameraZoom: number;
  portalsListLevelFilter: PortalsListLevelFilter;
  portalsListSortBy: PortalsListSortField;
  portalsListSortOrder: SortOrder;
  portalsListSummary: IitcPortalsListSummary;
  portalsListTeamFilter: PortalsListTeamFilter;
  portalsListTextFilter: string;
  sortedPortalsList: IitcPortalsListEntry[];
  setPortalsListLevelFilter: (filter: PortalsListLevelFilter) => void;
  setPortalsListTeamFilter: (filter: PortalsListTeamFilter) => void;
  setPortalsListTextFilter: (text: string) => void;
  sortPortalsListBy: (field: PortalsListSortField) => void;
  zoomToAndShowPortal: (portalGuid?: string, latE6?: number, lngE6?: number, zoom?: number) => void;

  highlighterSettings: IitcIrisHighlighterSettings;
  layerSettings: IitcIrisLayerSettings;
  selectPortalHighlighter: (active: IitcIrisPortalHighlighterId) => void;
  setPortalInsights: (settings: IitcIrisPortalInsights) => void;
  toggleLayerSetting: (key: IitcIrisBooleanLayerSettingKey) => void;
}

export function getMapControlsPanelTitle(sheet: IitcIrisSheetId): string {
  switch (sheet) {
    case 'view':
      return 'Controls';
    case 'selectedLink':
      return 'Link';
    case 'selectedField':
      return 'Field';
    case 'layers':
      return 'Layers';
    case 'drawLinks':
      return 'Draw Links';
    case 'drawMarkers':
      return 'Draw Markers';
    case 'portalCounts':
      return 'Portal Counts';
    case 'portalsList':
      return 'Portals List';
    case 'scoreboard':
      return 'Viewport scores';
    default:
      return '';
  }
}

export function IitcIrisMapControlsPanelContainer(props: IitcIrisMapControlsPanelContainerProps): h.JSX.Element {
  const {
    activeSheet,
    closeSheets,
    canPan,
    geolocationStatus,
    locateBrowserPosition,
    panMap,
    zoomMap,
    mapContext,
    centerMapContext,
    copyMapContextGuid,
    copyMapContextLatLng,
    copyMapContextPortalGuids,
    copyMapContextUrl,
    copyStatus,
    selectMapContextAnchor,
    drawToolsItems,
    drawLinksEnabled,
    drawMarkersEnabled,
    drawToolsClearConfirm,
    editingDrawToolsMarkerIndex,
    drawToolsImportMerge,
    drawToolsImportStatus,
    drawToolsImportText,
    drawToolsLinkItems,
    drawToolsLinkEndpointLabelsByStorageIndex,
    drawToolsLinkStart,
    drawToolsMarkerItems,
    drawToolsMarkerLabel,
    drawToolsMarkerPortalInfoByStorageIndex,
    drawToolsTarget,
    addDrawToolsLinkPoint,
    addDrawToolsMarker,
    centerDrawToolsItem,
    clearDrawToolsItems,
    copyDrawToolsItems,
    deleteDrawToolsAtContext,
    deleteDrawToolsItem,
    importDrawToolsItems,
    saveDrawToolsMarkerLabel,
    setEditingMarkerIndex,
    setImportMerge,
    setImportText,
    setLinkStart,
    setMarkerLabel,
    undoDrawToolsItem,
    portalAnalysis,
    cameraZoom,
    portalsListLevelFilter,
    portalsListSortBy,
    portalsListSortOrder,
    portalsListSummary,
    portalsListTeamFilter,
    portalsListTextFilter,
    sortedPortalsList,
    setPortalsListLevelFilter,
    setPortalsListTeamFilter,
    setPortalsListTextFilter,
    sortPortalsListBy,
    zoomToAndShowPortal,
    highlighterSettings,
    layerSettings,
    selectPortalHighlighter,
    setPortalInsights,
    toggleLayerSetting,
  } = props;

  const showTopBar = activeSheet === 'view' ||
    activeSheet === 'layers' ||
    (activeSheet === 'drawLinks' && drawLinksEnabled) ||
    (activeSheet === 'drawMarkers' && drawMarkersEnabled) ||
    activeSheet === 'portalCounts' ||
    activeSheet === 'portalsList' ||
    activeSheet === 'scoreboard' ||
    activeSheet === 'selectedLink' ||
    activeSheet === 'selectedField';

  return (
    <PanelFrame className="iitc-iris-map-controls" aria-label="Map controls">
      {showTopBar && (
        <PanelHeader>
          <PanelTitle>
            {getMapControlsPanelTitle(activeSheet)}
          </PanelTitle>
          <span className="iitc-iris-panel-header-actions">
            <ClearButton
              onClick={closeSheets}
              title={`Close ${getMapControlsPanelTitle(activeSheet)}`}
              aria-label={`Close ${getMapControlsPanelTitle(activeSheet)}`}
            />
          </span>
        </PanelHeader>
      )}
      <PanelBody>
        {activeSheet === 'view' && (
          <><IitcIrisMapNavigationPanel
            canPan={canPan}
            geolocationStatus={geolocationStatus}
            locateBrowserPosition={locateBrowserPosition}
            panMap={panMap}
            zoomMap={zoomMap}
          /><SavedPlaces {...props.savedPlaces} /></>
        )}
        {mapContext && (
          (activeSheet === 'view' && mapContext.target === 'map') ||
          (activeSheet === 'selectedLink' && mapContext.target === 'link') ||
          (activeSheet === 'selectedField' && mapContext.target === 'field')
        ) && (
          <IitcIrisMapContextPanel
            centerMapContext={centerMapContext}
            copyMapContextGuid={copyMapContextGuid}
            copyMapContextLatLng={copyMapContextLatLng}
            copyMapContextPortalGuids={copyMapContextPortalGuids}
            copyMapContextUrl={copyMapContextUrl}
            copyStatus={copyStatus}
            formatMapObjectDistance={formatMapObjectDistance}
            formatTeamLabel={formatTeamLabel}
            mapContext={mapContext}
            selectMapContextAnchor={selectMapContextAnchor}
          />
        )}
        {activeSheet === 'drawLinks' && drawLinksEnabled && (
          <IitcIrisDrawToolsPanel
            allItemsCount={drawToolsItems.length}
            clearConfirm={drawToolsClearConfirm}
            editingMarkerIndex={editingDrawToolsMarkerIndex}
            importMerge={drawToolsImportMerge}
            importStatus={drawToolsImportStatus}
            importText={drawToolsImportText}
            linkItems={drawToolsLinkItems}
            linkEndpointLabelsByStorageIndex={drawToolsLinkEndpointLabelsByStorageIndex}
            linkStart={drawToolsLinkStart}
            markerItems={drawToolsMarkerItems}
            markerLabel={drawToolsMarkerLabel}
            markerPortalInfoByStorageIndex={drawToolsMarkerPortalInfoByStorageIndex}
            mode="links"
            target={drawToolsTarget}
            addLinkPoint={addDrawToolsLinkPoint}
            addMarker={addDrawToolsMarker}
            centerItem={centerDrawToolsItem}
            clearItems={clearDrawToolsItems}
            copyItems={copyDrawToolsItems}
            deleteAtContext={deleteDrawToolsAtContext}
            deleteItem={deleteDrawToolsItem}
            importItems={importDrawToolsItems}
            saveMarkerLabel={saveDrawToolsMarkerLabel}
            setEditingMarkerIndex={setEditingMarkerIndex}
            setImportMerge={setImportMerge}
            setImportText={setImportText}
            setLinkStart={setLinkStart}
            setMarkerLabel={setMarkerLabel}
            undoItem={undoDrawToolsItem}
          />
        )}
        {activeSheet === 'drawMarkers' && drawMarkersEnabled && (
          <IitcIrisDrawToolsPanel
            allItemsCount={drawToolsItems.length}
            clearConfirm={drawToolsClearConfirm}
            editingMarkerIndex={editingDrawToolsMarkerIndex}
            importMerge={drawToolsImportMerge}
            importStatus={drawToolsImportStatus}
            importText={drawToolsImportText}
            linkItems={drawToolsLinkItems}
            linkEndpointLabelsByStorageIndex={drawToolsLinkEndpointLabelsByStorageIndex}
            linkStart={drawToolsLinkStart}
            markerItems={drawToolsMarkerItems}
            markerLabel={drawToolsMarkerLabel}
            markerPortalInfoByStorageIndex={drawToolsMarkerPortalInfoByStorageIndex}
            mode="markers"
            target={drawToolsTarget}
            addLinkPoint={addDrawToolsLinkPoint}
            addMarker={addDrawToolsMarker}
            centerItem={centerDrawToolsItem}
            clearItems={clearDrawToolsItems}
            copyItems={copyDrawToolsItems}
            deleteAtContext={deleteDrawToolsAtContext}
            deleteItem={deleteDrawToolsItem}
            importItems={importDrawToolsItems}
            saveMarkerLabel={saveDrawToolsMarkerLabel}
            setEditingMarkerIndex={setEditingMarkerIndex}
            setImportMerge={setImportMerge}
            setImportText={setImportText}
            setLinkStart={setLinkStart}
            setMarkerLabel={setMarkerLabel}
            undoItem={undoDrawToolsItem}
          />
        )}
        {(activeSheet === 'portalCounts' || activeSheet === 'portalsList' || activeSheet === 'scoreboard') && (
          <MapDataNotice cameraZoom={cameraZoom} analysis />
        )}
        {activeSheet === 'portalCounts' && (
          <IitcIrisPortalCountsPanel portalAnalysis={portalAnalysis} />
        )}
        {activeSheet === 'portalsList' && (
          <IitcIrisPortalsListPanel
            cameraZoom={cameraZoom}
            portalAnalysis={portalAnalysis}
            portalsListLevelFilter={portalsListLevelFilter}
            portalsListSortBy={portalsListSortBy}
            portalsListSortOrder={portalsListSortOrder}
            portalsListSummary={portalsListSummary}
            portalsListTeamFilter={portalsListTeamFilter}
            portalsListTextFilter={portalsListTextFilter}
            sortedPortalsList={sortedPortalsList}
            setPortalsListLevelFilter={setPortalsListLevelFilter}
            setPortalsListTeamFilter={setPortalsListTeamFilter}
            setPortalsListTextFilter={setPortalsListTextFilter}
            sortPortalsListBy={sortPortalsListBy}
            zoomToAndShowPortal={zoomToAndShowPortal}
          />
        )}
        {activeSheet === 'scoreboard' && (
          <IitcIrisScoreboardPanel portalAnalysis={portalAnalysis} />
        )}
        {activeSheet === 'layers' && (
          <IitcIrisDisplayPanel
            drawLinksEnabled={drawLinksEnabled}
            drawMarkersEnabled={drawMarkersEnabled}
            cameraZoom={cameraZoom}
            highlighterSettings={highlighterSettings}
            layerSettings={layerSettings}
            selectPortalHighlighter={selectPortalHighlighter}
            toggleLayerSetting={toggleLayerSetting}
            setPortalInsights={setPortalInsights}
          />
        )}
      </PanelBody>
    </PanelFrame>
  );
}
