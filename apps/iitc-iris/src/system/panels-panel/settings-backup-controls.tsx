import {h} from 'preact';
import {useState} from 'preact/hooks';
import {copyIitcIrisText} from '../../shell/feedback';
import {useCopyFeedbackStatus} from '../../shell/use-copy-feedback';
import {ActionButton} from '../../ui/action-button';
import {ControlRow} from '../../ui/control-row';
import {Section} from '../../ui/section';
import {StatusText} from '../../ui/status-text';
import '../../ui/shared/input-surface.css';
import '../../ui/shared/section-summary.css';
import './settings-backup.css';
import {parseSettingsBackup, serializeSettingsBackup, type SettingsBackup} from './settings-backup';

export function SettingsBackupControls({settings, restore}: {
  settings: SettingsBackup;
  restore: (settings: SettingsBackup) => void;
}): h.JSX.Element {
  const [text, setText] = useState('');
  const [restoreStatus, setRestoreStatus] = useState('');
  const [copyStatus, setCopyStatus] = useCopyFeedbackStatus();
  return <Section>
    <details>
      <summary className="iitc-iris-section-summary">Settings backup</summary>
      <label>Backup JSON
        <textarea className="iitc-iris-input-surface iitc-iris-settings-backup-text" rows={4} value={text}
          placeholder="Paste an IRIS settings backup" spellcheck={false} onInput={event => {
            setText(event.currentTarget.value);
            setCopyStatus('');
            setRestoreStatus('');
          }} />
      </label>
      <ControlRow>
        <ActionButton onClick={() => {
          const backup = serializeSettingsBackup(settings);
          setText(backup);
          setRestoreStatus('');
          copyIitcIrisText(backup, {setStatus: setCopyStatus, successStatus: 'Settings backup copied.',
            failureStatus: 'Select and copy the backup text manually.'});
        }}>Copy backup</ActionButton>
        <ActionButton disabled={!text.trim()} onClick={() => {
          setCopyStatus('');
          const result = parseSettingsBackup(text);
          if (!result) {
            setRestoreStatus('This text is not a supported IRIS settings backup.');
            return;
          }
          if (result.applied.length) restore(result.settings);
          const summary = result.applied.length ? `Restored ${result.applied.join(', ')}.` : 'No settings were restored.';
          setRestoreStatus(result.skipped ? `${summary} Skipped ${result.skipped} ${result.skipped === 1 ? 'entry' : 'entries'}.` : summary);
        }}>Restore settings</ActionButton>
      </ControlRow>
      {(copyStatus || restoreStatus) && <StatusText role="status">{copyStatus || restoreStatus}</StatusText>}
    </details>
  </Section>;
}
