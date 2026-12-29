import { useEffect, useRef } from 'preact/hooks';
import { init, updateSettings, useStore } from '../data/store';
import { ArchiveScreen } from '../features/archive/ArchiveScreen';
import { ReportScreen } from '../features/archive/ReportScreen';
import { TrashScreen } from '../features/archive/TrashScreen';
import { CalendarScreen } from '../features/calendar/CalendarScreen';
import { AddScreen } from '../features/compose/AddScreen';
import { EditScreen } from '../features/compose/EditScreen';
import { HomeScreen } from '../features/home/HomeScreen';
import { SoonScreen } from '../features/home/SoonScreen';
import { DetailScreen } from '../features/item/DetailScreen';
import { PresentScreen } from '../features/item/PresentScreen';
import { LockScreen } from '../features/lock/LockScreen';
import { Welcome, openWhatsNew, WHATS_NEW } from '../features/onboarding/Welcome';
import { CategoriesScreen } from '../features/settings/CategoriesScreen';
import { DataScreen } from '../features/settings/DataScreen';
import { LockSettingsScreen } from '../features/settings/LockSettingsScreen';
import { NotificationsScreen } from '../features/settings/NotificationsScreen';
import { PrivacyScreen } from '../features/settings/PrivacyScreen';
import { SettingsScreen } from '../features/settings/SettingsScreen';
import { contentReady, selection, tap } from '../platform/native';
import { Progress } from '../ui/controls';
import { Icon, type IconName } from '../ui/icons';
import { Logo } from '../ui/logo';
import { OverlayHost, dismissToast, useOverlays } from '../ui/overlay';
import { IsTopLayer } from '../ui/page';
import { useLocked } from './lock';
import { navigate, selectTab, useNavigation, type Route, type Tab } from './router';

const TAB_ITEMS: { tab: Tab; label: string; icon: IconName }[] = [
  { tab: '', label: '홈', icon: 'home' },
  { tab: 'calendar', label: '캘린더', icon: 'calendar' },
  { tab: 'archive', label: '보관함', icon: 'archive' },
  { tab: 'settings', label: '설정', icon: 'settings' }
];

function TabScreen({ tab }: { tab: Tab }) {
  switch (tab) {
    case 'calendar': return <CalendarScreen />;
    case 'archive': return <ArchiveScreen />;
    case 'settings': return <SettingsScreen />;
    default: return <HomeScreen />;
  }
}

function LayerScreen({ route: { parts: [first, second = '', third], query } }: { route: Route }) {
  switch (first) {
    case 'item': return third === 'edit' ? <EditScreen id={second} /> : <DetailScreen id={second} />;
    case 'present': return <PresentScreen id={second} />;
    case 'add': return <AddScreen start={query.start} />;
    case 'soon': return <SoonScreen />;
    case 'report': return <ReportScreen />;
    case 'trash': return <TrashScreen />;
    case 'settings':
      if (second === 'notifications') return <NotificationsScreen />;
      if (second === 'lock') return <LockSettingsScreen />;
      if (second === 'data') return <DataScreen />;
      if (second === 'categories') return <CategoriesScreen />;
      if (second === 'privacy') return <PrivacyScreen />;
  }
  return <SoonScreen />;
}

function Dock({ active }: { active: Tab }) {
  return (
    <div class="dock">
      <nav class="tabbar" aria-label="주요 메뉴">
        {TAB_ITEMS.map(({ tab, label, icon }) => (
          <button key={tab} class={`tab ${active === tab ? 'on' : ''}`} aria-current={active === tab ? 'page' : undefined} onClick={() => { selection(); selectTab(tab); }}>
            <Icon name={icon} size={24} stroke={active === tab ? 2.2 : 1.9} />
            {label}
          </button>
        ))}
      </nav>
      <button class="dock-add" aria-label="기프티콘 추가" onClick={() => { tap(); navigate('add'); }}><Icon name="plus" size={28} stroke={2.3} /></button>
    </div>
  );
}

function Splash() {
  const migration = useStore(state => state.migration);
  return (
    <div class="splash">
      <Logo />
      {migration && migration.total > 0 && (
        <div class="splash-progress">
          <p>기프티콘을 새 버전으로 옮기는 중</p>
          <Progress value={migration.done / migration.total} />
        </div>
      )}
    </div>
  );
}

function Failure({ message }: { message: string | null }) {
  return (
    <div class="splash">
      <div class="empty">
        <Icon name="alert" size={52} stroke={1.5} />
        <h2>데이터를 불러오지 못했어요</h2>
        <p>기프티콘은 지워지지 않았어요. 다시 시도해 주세요.</p>
        {message && <p>{message}</p>}
        <button class="btn primary" onClick={() => void init()}>다시 시도</button>
      </div>
    </div>
  );
}

export function App() {
  const status = useStore(state => state.status);
  const error = useStore(state => state.error);
  const onboarded = useStore(state => state.settings.onboarded);
  const outdated = useStore(state => state.settings.whatsNewSeen !== WHATS_NEW);
  const hasItems = useStore(state => state.items.length > 0);
  const migration = useStore(state => state.migration);
  const locked = useLocked();
  const { tab, layers } = useNavigation();
  const overlays = useOverlays();

  const ready = status === 'ready';
  const welcome = ready && !onboarded && !hasItems;

  useEffect(() => {
    if (!ready || locked || welcome || !outdated) return;
    if (hasItems) openWhatsNew();
    void updateSettings({ whatsNewSeen: WHATS_NEW });
  }, [ready, locked, welcome, outdated]);

  // Waits for the frame that shows the real screen, or migration progress.
  const visible = status !== 'booting' || (migration?.total ?? 0) > 0;
  useEffect(() => { if (visible) requestAnimationFrame(() => requestAnimationFrame(contentReady)); }, [visible]);

  const open = layers.filter(layer => !layer.leaving);
  const top = open.at(-1);
  useEffect(() => {
    document.documentElement.style.setProperty('--toast-bottom', top ? '24px' : '88px');
  }, [top]);
  // A message about the last screen must not cover the buttons of the next one.
  const depth = open.length;
  const lastDepth = useRef(0);
  useEffect(() => {
    if (depth > lastDepth.current) dismissToast();
    lastDepth.current = depth;
  }, [depth]);

  if (status === 'booting') return <Splash />;
  if (status === 'error') return <Failure message={error} />;
  if (welcome) return locked ? null : <Welcome />;

  // Screens stay mounted under the lock, so a half-written form survives it.
  return (
    <>
      <div class="stage" inert={locked || overlays.some(overlay => !overlay.closing)} style={{ visibility: locked ? 'hidden' : undefined }}>
        <div class={`layer root ${open.some(layer => !layer.modal) ? 'covered' : ''}`} inert={top !== undefined}>
          <IsTopLayer.Provider value={top === undefined}>
            <TabScreen key={tab} tab={tab} />
          </IsTopLayer.Provider>
          <Dock active={tab} />
        </div>
        {layers.map(layer => {
          const index = open.indexOf(layer);
          const covered = index >= 0 && open.slice(index + 1).some(above => !above.modal);
          return (
            <div key={layer.key} class={`layer ${layer.modal ? 'modal' : 'push'} ${layer.leaving ? 'leaving' : ''} ${covered ? 'covered' : ''}`} inert={layer !== top}>
              <IsTopLayer.Provider value={layer === top}>
                <LayerScreen route={layer.route} />
              </IsTopLayer.Provider>
            </div>
          );
        })}
      </div>
      {locked ? <LockScreen /> : <OverlayHost />}
    </>
  );
}
