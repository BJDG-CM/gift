import { useEffect, useState } from 'preact/hooks';
import { removePin } from '../../app/lock';
import type { LockSettings } from '../../core/model';
import { updateSettings, useStore } from '../../data/store';
import { authenticateBiometric, hasBiometrics } from '../../platform/native';
import { Group, Row, Switch } from '../../ui/controls';
import { openMenu, toast } from '../../ui/overlay';
import { BackButton, Page } from '../../ui/page';
import { openConfirmPin, openSetPin } from '../lock/SetPin';

const TIMEOUTS: [seconds: number, label: string][] = [[0, '바로'], [60, '1분 뒤'], [300, '5분 뒤']];

export function LockSettingsScreen() {
  const lock = useStore(state => state.settings.lock);
  const [biometrics, setBiometrics] = useState(false);
  useEffect(() => { void hasBiometrics().then(setBiometrics); }, []);
  const save = (patch: Partial<LockSettings>) => updateSettings(settings => ({ ...settings, lock: { ...settings.lock, ...patch } }));

  const toggle = (enabled: boolean) => {
    if (enabled) openSetPin(() => toast('앱 잠금을 켰어요', { icon: 'lock' }));
    else openConfirmPin(() => void removePin());
  };

  return (
    <Page title="앱 잠금" large leading={<BackButton />}>
      <Group note="앱을 열 때 PIN을 물어보고, 최근 앱 화면과 위젯에서 내용을 가려요. 잠금을 켜면 스크린샷도 찍을 수 없어요.">
        <Row title="앱 잠금" trailing={<Switch label="앱 잠금" on={lock.enabled} onChange={toggle} />} />
      </Group>
      {lock.enabled && (
        <Group note="PIN을 잊으면 앱을 다시 설치해야 하고, 백업이 없으면 기프티콘을 되찾을 수 없어요.">
          <Row title="잠그는 시점" value={TIMEOUTS.find(([seconds]) => seconds === lock.timeout)?.[1]} onClick={event => openMenu(event.currentTarget, TIMEOUTS.map(([timeout, label]) => ({
            label, checked: lock.timeout === timeout, onSelect: () => void save({ timeout })
          })))} />
          {biometrics && <Row title="생체 인증" trailing={<Switch label="생체 인증" on={lock.biometric} onChange={async biometric => { if (!biometric || await authenticateBiometric()) await save({ biometric }); }} />} />}
          <Row title="PIN 변경" kind="action" onClick={() => openConfirmPin(() => openSetPin(() => toast('PIN을 변경했어요', { icon: 'lock' })))} />
        </Group>
      )}
    </Page>
  );
}
