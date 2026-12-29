import { navigate } from '../../app/router';
import type { Theme } from '../../core/model';
import { updateSettings, useStore } from '../../data/store';
import { tap } from '../../platform/native';
import { Group, Row } from '../../ui/controls';
import { Icon } from '../../ui/icons';
import { Sheet, openMenu, openOverlay } from '../../ui/overlay';
import { Page } from '../../ui/page';
import { formatTime, useNotificationStatus } from './notification-status';

const THEMES: Record<Theme, string> = { system: '시스템 설정', light: '라이트', dark: '다크' };
const ACCENTS: Record<string, [label: string, color: string]> = {
  blue: ['블루', '#0A66E8'], coral: ['코랄', '#D9411F'], indigo: ['인디고', '#4B4DDB'],
  emerald: ['에메랄드', '#0B7F63'], rose: ['로즈', '#D1295F'], graphite: ['그래파이트', '#5C5C61']
};
const LICENSES: [string, string][] = [
  ['Preact', 'MIT'], ['Capacitor', 'MIT'], ['JsBarcode', 'MIT'], ['qrcode-generator', 'MIT'],
  ['Pretendard', 'SIL Open Font License 1.1'], ['AndroidX', 'Apache License 2.0'], ['Google ML Kit', 'ML Kit Terms of Service']
];

function openLicenses(): void {
  openOverlay(close => (
    <Sheet title="오픈소스 라이선스" close={close} footer={<button class="btn" onClick={close}>닫기</button>}>
      <div class="group">{LICENSES.map(([name, license]) => <Row key={name} title={name} sub={license} />)}</div>
    </Sheet>
  ));
}

export function SettingsScreen() {
  const settings = useStore(state => state.settings);
  const { kind } = useNotificationStatus();
  const blocked = settings.notify.enabled && kind === 'blocked';
  return (
    <Page title="설정" large tabbar>
      <Group note={blocked ? '알림 권한이 꺼져 있어 만료 알림을 받을 수 없어요.' : undefined} noteTone="red">
        <Row icon="bell" tone="red" title="알림" value={!settings.notify.enabled ? '끔' : blocked ? '권한 필요' : formatTime(settings.notify.time)} onClick={() => navigate('settings/notifications')} />
        <Row icon="lock" tone="green" title="앱 잠금" value={settings.lock.enabled ? '켬' : '끔'} onClick={() => navigate('settings/lock')} />
      </Group>
      <Group>
        <Row icon="sun" tone="indigo" title="화면 모드" value={THEMES[settings.theme]} onClick={event => openMenu(event.currentTarget, (Object.keys(THEMES) as Theme[]).map(theme => ({
          label: THEMES[theme], checked: settings.theme === theme, onSelect: () => void updateSettings({ theme })
        })))} />
        <div class="row">
          <span class="row-main">강조 색상</span>
          <span class="accents" role="radiogroup" aria-label="강조 색상">
            {Object.entries(ACCENTS).map(([accent, [label, color]]) => (
              <button key={accent} role="radio" aria-checked={settings.accent === accent} aria-label={label} style={{ background: color }} onClick={() => { tap(); void updateSettings({ accent }); }}>
                {settings.accent === accent && <Icon name="check" size={16} stroke={3} />}
              </button>
            ))}
          </span>
        </div>
      </Group>
      <Group>
        <Row icon="tag" tone="orange" title="카테고리" value={settings.categories.length} onClick={() => navigate('settings/categories')} />
        <Row icon="database" tone="blue" title="백업 및 데이터" onClick={() => navigate('settings/data')} />
      </Group>
      <Group note="모든 기프티콘은 이 기기에만 저장돼요.">
        <Row title="개인정보 보호" onClick={() => navigate('settings/privacy')} />
        <Row title="오픈소스 라이선스" onClick={openLicenses} />
        <Row title="버전" value={__APP_VERSION__} />
      </Group>
    </Page>
  );
}
