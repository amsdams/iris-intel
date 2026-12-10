import {h} from 'preact';
import {getPanelStatusClass} from '../ui-status';
import {Panel, PanelHeader, PanelTitle} from '../ui/panel';
import {ClearButton} from '../ui/clear-button';
import {StatusText} from '../ui/status-text';
import {IitcIrisProfilePanel} from '../agent/profile-panel';
import {IitcIrisCommPanel} from '../comm/comm-panel';
import {IitcIrisInventoryPanel} from '../agent/inventory/inventory-panel';
import {IitcIrisMissionsPanel} from '../map/missions/missions-panel';
import {IitcIrisPasscodePanel} from '../agent/passcode/passcode-panel';
import {IitcIrisScoresPanel} from '../map/scores/scores-panel';
import {type IitcIrisSidePanelId} from './menu-registry';
import {
  type IitcIrisAgentState,
  type IitcIrisCommState,
  type IitcIrisCommTab,
  type IitcIrisInventoryState,
  type IitcIrisMissionSource,
  type IitcIrisMissionsState,
  type IitcIrisPasscodeState,
  type IitcIrisScoresState,
} from '../messages';

export interface IitcIrisRequestSidePanelContainerProps {
  activeSidePanel: IitcIrisSidePanelId | null;
  activeSidePanelOption: { id: string; label: string; title: string };
  activeSidePanelStatus: string;
  activePanelNeedsAuth: boolean;
  inlineAuthActions: h.JSX.Element;
  closeSidePanel: () => void;

  agentState: IitcIrisAgentState;

  commState: IitcIrisCommState;
  commDraft: string;
  commListRef: import('preact').RefObject<HTMLDivElement>;
  commNewBelow: boolean;
  commUserAtBottom: boolean;
  addCommNickname: (nickname: string) => void;
  handleCommScroll: () => void;
  jumpCommToLatest: () => void;
  refreshComm: (tab?: IitcIrisCommTab) => void;
  requestOlderComm: () => void;
  selectCommPortal: (latE6?: number, lngE6?: number, portalGuid?: string) => void;
  selectCommTab: (tab: IitcIrisCommTab) => void;
  sendComm: () => void;
  setCommDraft: (draft: string) => void;

  scoresState: IitcIrisScoresState;
  refreshScores: () => void;

  missionsState: IitcIrisMissionsState;
  cameraZoom: number;
  hasSelectedPortal: boolean;
  refreshMissions: (source?: IitcIrisMissionSource) => void;
  requestMissionDetails: (missionGuid: string) => void;
  zoomToAndShowPortal: (portalGuid?: string, latE6?: number, lngE6?: number, zoom?: number) => void;
  zoomToMission: () => void;

  inventoryState: IitcIrisInventoryState;
  inventoryMapCenter: {lat: number; lng: number};
  refreshInventory: () => void;

  passcodeState: IitcIrisPasscodeState;
  passcodeDraft: string;
  setPasscodeDraft: (draft: string) => void;
  redeemPasscode: () => void;
}

export function IitcIrisRequestSidePanelContainer(props: IitcIrisRequestSidePanelContainerProps): h.JSX.Element {
  const {
    activeSidePanel,
    activeSidePanelOption,
    activeSidePanelStatus,
    activePanelNeedsAuth,
    inlineAuthActions,
    closeSidePanel,
    agentState,
    commState,
    commDraft,
    commListRef,
    commNewBelow,
    commUserAtBottom,
    addCommNickname,
    handleCommScroll,
    jumpCommToLatest,
    refreshComm,
    requestOlderComm,
    selectCommPortal,
    selectCommTab,
    sendComm,
    setCommDraft,
    scoresState,
    refreshScores,
    missionsState,
    cameraZoom,
    hasSelectedPortal,
    refreshMissions,
    requestMissionDetails,
    zoomToAndShowPortal,
    zoomToMission,
    inventoryState,
    refreshInventory,
    passcodeState,
    passcodeDraft,
    setPasscodeDraft,
    redeemPasscode,
  } = props;

  return (
    <Panel aria-label={`${activeSidePanelOption.title} panel`}>
      <PanelHeader description={((activeSidePanelStatus !== 'ready' && activeSidePanelStatus !== 'idle') || activePanelNeedsAuth) && <>
        {activeSidePanelStatus !== 'ready' && activeSidePanelStatus !== 'idle' && <StatusText className={`iitc-iris-panel-state ${getPanelStatusClass(activeSidePanelStatus)}`}>
          {activeSidePanelStatus}
        </StatusText>}
        {activePanelNeedsAuth && inlineAuthActions}
      </>}>
        <PanelTitle>{activeSidePanelOption.label}</PanelTitle>
        <span className="iitc-iris-panel-header-actions">
          <ClearButton
            onClick={closeSidePanel}
            title={`Close ${activeSidePanelOption.title}`}
            aria-label={`Close ${activeSidePanelOption.title}`}
          />
        </span>
      </PanelHeader>
      {activeSidePanel === 'agent' && (
        <IitcIrisProfilePanel agentState={agentState} />
      )}
      {activeSidePanel === 'comm' && (
        <IitcIrisCommPanel
          ownNickname={agentState.nickname}
          addNickname={addCommNickname}
          commDraft={commDraft}
          commListRef={commListRef}
          commNewBelow={commNewBelow}
          commState={commState}
          commUserAtBottom={commUserAtBottom}
          jumpToLatest={jumpCommToLatest}
          onDraftChange={setCommDraft}
          onScroll={handleCommScroll}
          refresh={refreshComm}
          requestOlder={requestOlderComm}
          selectPortal={selectCommPortal}
          selectTab={selectCommTab}
          send={sendComm}
        />
      )}
      {activeSidePanel === 'scores' && (
        <IitcIrisScoresPanel refresh={refreshScores} scoresState={scoresState} />
      )}
      {activeSidePanel === 'missions' && (
        <IitcIrisMissionsPanel
          cameraZoom={cameraZoom}
          hasSelectedPortal={hasSelectedPortal}
          missionsState={missionsState}
          refreshMissions={refreshMissions}
          requestMissionDetails={requestMissionDetails}
          zoomToAndShowPortal={zoomToAndShowPortal}
          zoomToMission={zoomToMission}
        />
      )}
      {activeSidePanel === 'inventory' && (
        <IitcIrisInventoryPanel
          inventoryState={inventoryState}
          mapCenter={props.inventoryMapCenter}
          refresh={refreshInventory}
          zoomToAndShowPortal={zoomToAndShowPortal}
        />
      )}
      {activeSidePanel === 'passcode' && (
        <IitcIrisPasscodePanel
          onDraftChange={setPasscodeDraft}
          passcodeDraft={passcodeDraft}
          passcodeState={passcodeState}
          redeem={redeemPasscode}
        />
      )}
    </Panel>
  );
}
