import { useEffect } from 'preact/hooks';
import { TabBar } from './ui/kit.jsx';
import { Icon } from './ui/icons.jsx';
import { TAB_ROOTS, navigate, useRoute } from './ui/router.js';
import { OverlayHost, openSheet } from './ui/overlay.jsx';
import { init, updateSettings, useStore } from './data/store.js';
import { useLocked } from './services.js';
import { HomeScreen } from './screens/Home.jsx';
import { CalendarScreen } from './screens/Calendar.jsx';
import { ArchiveScreen } from './screens/Archive.jsx';
import { SettingsScreen, NotificationSettingsScreen, LockSettingsScreen, DataSettingsScreen, CategorySettingsScreen } from './screens/Settings.jsx';
import { AddScreen } from './screens/Add.jsx';
import { EditScreen } from './screens/Edit.jsx';
import { DetailScreen } from './screens/Detail.jsx';
import { PresentScreen } from './screens/Present.jsx';
import { ReportScreen } from './screens/Report.jsx';
import { SoonScreen } from './screens/Soon.jsx';
import { LockScreen } from './screens/Lock.jsx';
import { Onboarding, WhatsNewSheet } from './screens/Onboarding.jsx';

function Splash({ migration }) {
  return (
    <div class="splash">
      <div class="splash-logo"><Icon name="ticket" size={38} stroke={2.1} /></div>
      {migration && !migration.finished && (
        <div class="splash-migrate">
          <b>새 버전으로 기프티콘을 옮기고 있어요</b>
          <span class="num">{migration.done} / {migration.total}</span>
          <div class="bar"><i style={{ width: `${(migration.done / Math.max(1, migration.total)) * 100}%` }} /></div>
        </div>
      )}
    </div>
  );
}

function Failure({ error }) {
  return (
    <div class="splash">
      <div class="empty">
        <h3>데이터를 불러오지 못했어요</h3>
        <p>{error}</p>
        <div class="actions"><button class="btn btn-primary" onClick={() => init()}>다시 시도</button></div>
      </div>
    </div>
  );
}

function renderRoute(route) {
  const [first, second, third] = route.parts;
  switch (first) {
    case undefined: return <HomeScreen />;
    case 'calendar': return <CalendarScreen />;
    case 'archive': return <ArchiveScreen tab={route.query.tab} />;
    case 'settings':
      if (second === 'notifications') return <NotificationSettingsScreen />;
      if (second === 'lock') return <LockSettingsScreen />;
      if (second === 'data') return <DataSettingsScreen />;
      if (second === 'categories') return <CategorySettingsScreen />;
      return <SettingsScreen />;
    case 'add': return <AddScreen start={route.query.start} />;
    case 'item':
      if (third === 'edit') return <EditScreen id={second} />;
      return <DetailScreen id={second} />;
    case 'present': return <PresentScreen id={second} />;
    case 'report': return <ReportScreen />;
    case 'soon': return <SoonScreen />;
    default: return <HomeScreen />;
  }
}

export function App() {
  const status = useStore(state => state.status);
  const error = useStore(state => state.error);
  const migration = useStore(state => state.migration);
  const onboarded = useStore(state => state.settings.onboarded);
  const whatsNewSeen = useStore(state => state.settings.whatsNewSeen);
  const hasItems = useStore(state => state.items.length > 0);
  const locked = useLocked();
  const route = useRoute();

  const showTabs = TAB_ROOTS.includes(route.path);
  useEffect(() => {
    document.documentElement.style.setProperty('--toast-offset', showTabs ? 'var(--tabbar-h)' : '76px');
  }, [showTabs]);

  useEffect(() => {
    if (status !== 'ready' || locked) return;
    if (migration?.finished && whatsNewSeen !== '2.0') {
      setTimeout(() => openSheet(close => <WhatsNewSheet close={close} />, { onClose: () => updateSettings({ whatsNewSeen: '2.0' }) }), 500);
    }
  }, [status, locked]);

  if (status === 'booting') return <Splash migration={migration} />;
  if (status === 'error') return <Failure error={error} />;
  if (locked) return <LockScreen />;
  if (!onboarded && !hasItems) return <><Onboarding /><OverlayHost /></>;

  return (
    <>
      <div key={route.key} class="route-host">{renderRoute(route)}</div>
      {showTabs && <TabBar active={route.path} onAdd={() => navigate('add')} />}
      <OverlayHost />
    </>
  );
}
