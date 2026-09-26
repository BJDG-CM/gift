import { useEffect, useMemo, useState } from 'preact/hooks';
import { Row, Screen, Segmented, Spinner, Switch, TopBar, useAutoFocus, useScrolled } from '../ui/kit.jsx';
import { Icon } from '../ui/icons.jsx';
import { navigate, back } from '../ui/router.js';
import { Sheet, alertDialog, confirmDialog, openLayer, openMenu, openSheet, toast } from '../ui/overlay.jsx';
import { PinPad } from './Lock.jsx';
import { collectImages, importBackup, removeCategory, renameCategory, resetAll, updateSettings, useStore } from '../data/store.js';
import { storageUsage } from '../data/images.js';
import { LEAD_DAY_OPTIONS, leadDayLabel } from '../lib/notification-schedule.mjs';
import { BackupError, buildBackup, parseBackup, toCsv } from '../lib/backup.mjs';
import { WEEKDAYS, todayYmd } from '../lib/dates.mjs';
import { biometricStatus, exportTextFile, isAndroid, isNative, openNotificationSettings, success, tap } from '../native/platform.js';
import { getNotificationStatus, openExactAlarmSettings, requestPermission, sendTestNotification, subscribeNotificationStatus } from '../native/notifications.js';
import { hashPin, newSalt, rescheduleNow } from '../services.js';

export const APP_VERSION = '2.0.0';

const ACCENTS = [
  { key: 'coral', label: '코랄', color: '#FF5B3A' },
  { key: 'indigo', label: '인디고', color: '#4F5BFF' },
  { key: 'emerald', label: '에메랄드', color: '#0FA37F' },
  { key: 'rose', label: '로즈', color: '#F0457A' },
  { key: 'graphite', label: '그래파이트', color: '#26262B' }
];

function formatTime(value) {
  const [hour, minute] = String(value || '10:00').split(':').map(Number);
  const period = hour < 12 ? '오전' : '오후';
  const displayHour = hour % 12 === 0 ? 12 : hour % 12;
  return `${period} ${displayHour}:${String(minute).padStart(2, '0')}`;
}

function useNotificationStatus() {
  const [status, setStatus] = useState(getNotificationStatus);
  useEffect(() => subscribeNotificationStatus(setStatus), []);
  return status;
}

function formatBytes(bytes) {
  if (bytes == null) return '확인 불가';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))}KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)}MB`;
}

/* ================= main ================= */

export function SettingsScreen() {
  const settings = useStore(state => state.settings);
  const itemCount = useStore(state => state.items.filter(item => !item.deletedAt).length);
  const trashCount = useStore(state => state.items.filter(item => item.deletedAt).length);
  const status = useNotificationStatus();
  const [scrollRef, scrolled] = useScrolled();

  const notifySummary = !settings.notify.enabled
    ? '꺼짐'
    : status.kind === 'blocked' ? '권한 필요' : formatTime(settings.notify.time);

  return (
    <Screen tabbar class="settings">
      <header class={`topbar tab-topbar ${scrolled ? 'is-scrolled' : ''}`}>
        <div class="tab-title">설정</div>
      </header>
      <div class="scroll" ref={scrollRef}>
        {status.kind === 'blocked' && settings.notify.enabled && (
          <div class="inset" style={{ marginBottom: '16px' }}>
            <div class="notice danger">
              <Icon name="bellOff" size={19} class="n-icon" />
              <div class="n-body">
                <div class="n-title">알림이 꺼져 있어요</div>
                만료 알림을 받으려면 알림 권한을 허용해 주세요.
                <div class="n-action"><button class="btn btn-sm btn-dark" onClick={async () => { const result = await requestPermission(); if (result !== 'granted') openNotificationSettings(); rescheduleNow(); }}>알림 허용하기</button></div>
              </div>
            </div>
          </div>
        )}

        <div class="section-label">알림</div>
        <div class="group">
          <Row icon="bell" iconTone="accent" title="만료 알림" value={notifySummary} onClick={() => navigate('settings/notifications')} />
        </div>

        <div class="section-label">화면</div>
        <div class="group">
          <div class="row stack">
            <div class="row-title">테마</div>
            <Segmented
              label="테마"
              value={settings.theme}
              onChange={theme => updateSettings({ theme })}
              options={[{ value: 'system', label: '시스템' }, { value: 'light', label: '라이트' }, { value: 'dark', label: '다크' }]}
            />
          </div>
          <div class="row stack">
            <div class="row-title">강조 색상</div>
            <div class="accent-row">
              {ACCENTS.map(accent => (
                <button
                  key={accent.key}
                  class={`accent-dot ${settings.accent === accent.key ? 'on' : ''}`}
                  style={{ '--dot': accent.color }}
                  aria-label={accent.label}
                  onClick={() => { tap(); updateSettings({ accent: accent.key }); }}
                >
                  <Icon name="check" size={16} stroke={3} />
                </button>
              ))}
            </div>
          </div>
          <div class="row stack">
            <div class="row-title">홈 목록 보기</div>
            <Segmented
              label="홈 목록 보기"
              value={settings.viewMode}
              onChange={viewMode => updateSettings({ viewMode })}
              options={[{ value: 'list', label: '목록' }, { value: 'grid', label: '카드' }]}
            />
          </div>
        </div>

        <div class="section-label">보안</div>
        <div class="group">
          <Row icon="lock" iconTone="blue" title="앱 잠금" value={settings.lock.enabled ? '켜짐' : '꺼짐'} onClick={() => navigate('settings/lock')} />
        </div>

        <div class="section-label">데이터</div>
        <div class="group">
          <Row icon="database" iconTone="green" title="백업 및 내보내기" sub="백업 파일, 엑셀(CSV) 내보내기, 복원" onClick={() => navigate('settings/data')} />
          <Row icon="tag" title="카테고리 관리" value={`${settings.categories.length}개`} onClick={() => navigate('settings/categories')} />
          <Row icon="trash" title="휴지통" value={trashCount ? `${trashCount}개` : ''} onClick={() => navigate('archive?tab=trash')} />
        </div>

        <div class="section-label">정보</div>
        <div class="group">
          <Row icon="help" title="사용 가이드" onClick={openGuide} />
          <Row icon="file" title="오픈소스 라이선스" onClick={openLicenses} />
          <Row icon="info" title="버전" value={APP_VERSION} chevron={false} />
        </div>
        <p class="settings-foot">등록한 기프티콘 {itemCount}개 · 모든 데이터는 이 기기 안에만 저장돼요.</p>
        <div class="scroll-end" />
      </div>
    </Screen>
  );
}

/* ================= notifications ================= */

export function NotificationSettingsScreen() {
  const notify = useStore(state => state.settings.notify);
  const status = useNotificationStatus();
  const [scrollRef, scrolled] = useScrolled(40);
  const [testing, setTesting] = useState(false);

  const save = async patch => {
    await updateSettings(current => ({ ...current, notify: { ...current.notify, ...patch } }));
    rescheduleNow();
  };
  const toggleLead = day => {
    tap();
    const set = new Set(notify.leadDays);
    if (set.has(day)) set.delete(day); else set.add(day);
    save({ leadDays: [...set].sort((a, b) => b - a) });
  };

  const statusCard = (() => {
    if (!isNative) return { tone: 'neutral', icon: 'info', title: '알림은 Android 앱에서 동작해요', text: '웹 미리보기에서는 알림을 보낼 수 없어요.' };
    if (!notify.enabled) return { tone: 'neutral', icon: 'bellOff', title: '알림이 꺼져 있어요', text: '만료일을 놓치지 않도록 알림을 켜 두는 걸 추천해요.' };
    if (status.kind === 'blocked') return { tone: 'danger', icon: 'bellOff', title: '알림 권한이 필요해요', text: '시스템 설정에서 알림이 꺼져 있어요.', action: '알림 허용하기', onAction: async () => { const result = await requestPermission(); if (result !== 'granted') openNotificationSettings(); rescheduleNow(); } };
    if (status.kind === 'error') return { tone: 'danger', icon: 'alert', title: '알림을 예약하지 못했어요', text: status.error || '잠시 후 다시 시도해 주세요.', action: '다시 시도', onAction: rescheduleNow };
    if (status.kind === 'checking') return { tone: 'neutral', icon: 'clock', title: '알림을 예약하는 중이에요', text: '' };
    const next = status.next ? new Date(status.next.at) : null;
    const nextText = next ? `다음 알림 · ${next.getMonth() + 1}월 ${next.getDate()}일 ${formatTime(`${next.getHours()}:${next.getMinutes()}`)}` : '예약할 알림이 없어요';
    if (status.kind === 'inexact') return { tone: 'warn', icon: 'clock', title: `알림 ${status.scheduled}개 예약됨`, text: `${nextText}\n정확한 시간 알림을 켜면 절전 모드에서도 제시간에 도착해요.`, action: '정확한 알림 켜기', onAction: async () => { await openExactAlarmSettings(); setTimeout(rescheduleNow, 800); } };
    return { tone: 'ok', icon: 'checkCircle', title: `알림 ${status.scheduled}개 예약됨`, text: nextText };
  })();

  return (
    <Screen class="settings-sub">
      <TopBar title="만료 알림" showTitle={scrolled} scrolled={scrolled} />
      <div class="scroll" ref={scrollRef}>
        <div class="page-head">
          <h1>만료 알림</h1>
          <p>정해진 날에 한 번씩만 알려드려요. 같은 시간에 만료되는 기프티콘은 하나로 묶어요.</p>
        </div>

        <div class="inset">
          <div class={`status-card ${statusCard.tone}`}>
            <span class="sc-icon"><Icon name={statusCard.icon} size={20} /></span>
            <div class="grow">
              <div class="sc-title">{statusCard.title}</div>
              {statusCard.text && <div class="sc-text">{statusCard.text}</div>}
              {statusCard.action && <button class="btn btn-sm btn-dark sc-action" onClick={statusCard.onAction}>{statusCard.action}</button>}
            </div>
          </div>
        </div>

        <div class="section-label">기본</div>
        <div class="group">
          <Row icon="bell" iconTone="accent" title="만료 알림 받기" trailing={<Switch on={notify.enabled} label="만료 알림 받기" onChange={enabled => save({ enabled })} />} />
          <label class="row has-icon">
            <span class="row-icon"><Icon name="clock" size={19} /></span>
            <div class="row-main"><div class="row-title">알림 시간</div></div>
            <div class="row-trail time-trail">
              <span>{formatTime(notify.time)}</span>
              <Icon name="chevron" size={18} class="chev" />
            </div>
            <input
              type="time"
              class="time-input"
              value={notify.time}
              onClick={event => { try { event.currentTarget.showPicker?.(); } catch { /* picker opens natively */ } }}
              onChange={event => event.currentTarget.value && save({ time: event.currentTarget.value })}
              aria-label="알림 시간"
            />
          </label>
        </div>

        <div class="section-label">언제 알려드릴까요?</div>
        <div class="group">
          <div class="row stack">
            <div class="chip-wrap">
              {LEAD_DAY_OPTIONS.map(day => (
                <button key={day} class={`chip ${notify.leadDays.includes(day) ? 'active' : ''}`} onClick={() => toggleLead(day)} disabled={!notify.enabled}>
                  {leadDayLabel(day)}
                </button>
              ))}
            </div>
            <div class="row-sub">{notify.leadDays.length ? `만료 ${notify.leadDays.map(leadDayLabel).join(', ')}에 알려드려요.` : '선택한 시점이 없어 만료 알림이 오지 않아요.'}</div>
          </div>
        </div>

        <div class="section-label">추가 알림</div>
        <div class="group">
          <Row icon="list" title="묶어서 알림" sub="같은 시간의 알림을 하나로 모아요" trailing={<Switch on={notify.digest} label="묶어서 알림" onChange={digest => save({ digest })} disabled={!notify.enabled} />} />
          <Row icon="calendar" title="주간 요약" sub={notify.weekly.enabled ? `매주 ${WEEKDAYS[notify.weekly.weekday]}요일, 그 주에 만료될 기프티콘을 알려드려요` : '한 주에 만료될 기프티콘을 미리 알려드려요'} trailing={<Switch on={notify.weekly.enabled} label="주간 요약" onChange={enabled => save({ weekly: { ...notify.weekly, enabled } })} disabled={!notify.enabled} />} />
          {notify.weekly.enabled && (
            <div class="row stack">
              <div class="weekday-row">
                {WEEKDAYS.map((day, index) => (
                  <button key={day} class={`weekday ${notify.weekly.weekday === index ? 'on' : ''}`} onClick={() => { tap(); save({ weekly: { ...notify.weekly, weekday: index } }); }}>{day}</button>
                ))}
              </div>
            </div>
          )}
        </div>

        {isNative && (
          <>
            <div class="section-label">점검</div>
            <div class="group">
              <Row icon="flash" title="테스트 알림 보내기" sub="알림이 제대로 오는지 확인해요" trailing={testing ? <Spinner size={18} /> : null} onClick={async () => {
                setTesting(true);
                try { await sendTestNotification(); toast('잠시 후 테스트 알림이 도착해요', { icon: 'bell' }); } catch (error) { toast(error.message, { icon: 'alert' }); }
                setTesting(false);
              }} />
              {isAndroid && <Row icon="settings" title="시스템 알림 설정" sub="소리, 진동, 잠금화면 표시를 바꿀 수 있어요" onClick={openNotificationSettings} />}
            </div>
          </>
        )}
        <div class="scroll-end" />
      </div>
    </Screen>
  );
}

/* ================= lock ================= */

function SetPinLayer({ close, onDone }) {
  const [first, setFirst] = useState(null);
  const [error, setError] = useState('');
  return (
    <div class="lock-screen enter-rise">
      <PinPad
        title={first ? 'PIN 확인' : '새 PIN 설정'}
        subtitle={first ? '한 번 더 입력해 주세요' : '앱을 열 때 사용할 4자리 숫자'}
        error={error}
        onCancel={() => close()}
        onComplete={async (pin, reset) => {
          if (!first) { setFirst(pin); reset(); return; }
          if (pin !== first) {
            setError('PIN이 일치하지 않아요. 처음부터 다시 입력해 주세요.');
            setFirst(null);
            setTimeout(() => setError(''), 1400);
            reset();
            return;
          }
          const salt = newSalt();
          await onDone({ salt, pinHash: await hashPin(pin, salt) });
          close();
        }}
      />
    </div>
  );
}

function openSetPin(onDone) {
  openLayer(close => <SetPinLayer close={close} onDone={onDone} />, { kind: 'lock', dismissible: true });
}

export function LockSettingsScreen() {
  const lock = useStore(state => state.settings.lock);
  const [bio, setBio] = useState({ available: false });
  useEffect(() => { biometricStatus().then(setBio); }, []);

  const saveLock = patch => updateSettings(current => ({ ...current, lock: { ...current.lock, ...patch } }));

  return (
    <Screen class="settings-sub">
      <TopBar title="앱 잠금" />
      <div class="scroll">
        <div class="page-head">
          <h1>앱 잠금</h1>
          <p>앱을 열 때 PIN이나 생체 인증을 요구해 기프티콘 바코드를 안전하게 지켜요.</p>
        </div>
        <div class="group">
          <Row icon="lock" iconTone="blue" title="앱 잠금 사용" trailing={<Switch on={lock.enabled} label="앱 잠금" onChange={enabled => {
            if (enabled) {
              openSetPin(async ({ salt, pinHash }) => { await saveLock({ enabled: true, salt, pinHash }); success(); toast('앱 잠금을 켰어요', { icon: 'lock' }); });
            } else {
              saveLock({ enabled: false, pinHash: '', salt: '', biometric: false });
              toast('앱 잠금을 껐어요', { icon: 'lock' });
            }
          }} />} />
          {lock.enabled && (
            <>
              <Row icon="fingerprint" title="생체 인증 사용" sub={bio.available ? '지문이나 얼굴로 빠르게 잠금을 해제해요' : '이 기기에 등록된 생체 정보가 없어요'} trailing={<Switch on={lock.biometric} disabled={!bio.available} label="생체 인증" onChange={biometric => saveLock({ biometric })} />} />
              <Row icon="clock" title="잠금 시점" value={lock.timeout === 0 ? '즉시' : lock.timeout === 60 ? '1분 후' : '5분 후'} onClick={() => openMenu({
                title: '잠금 시점',
                subtitle: '앱에서 나간 뒤 얼마 후에 잠글지 정해요',
                items: [[0, '즉시'], [60, '1분 후'], [300, '5분 후']].map(([value, label]) => ({ label, active: lock.timeout === value, onSelect: () => saveLock({ timeout: value }) }))
              })} />
              <Row icon="pencil" title="PIN 변경" onClick={() => openSetPin(async ({ salt, pinHash }) => { await saveLock({ salt, pinHash }); toast('PIN을 변경했어요', { icon: 'lock' }); })} />
            </>
          )}
        </div>
        <p class="settings-foot">PIN을 잊으면 앱 데이터를 초기화해야 해요. 백업을 미리 만들어 두세요.</p>
      </div>
    </Screen>
  );
}

/* ================= data ================= */

function RestoreSheet({ parsed, close, currentCount }) {
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const run = async mode => {
    if (mode === 'replace') {
      const ok = await confirmDialog({ title: '현재 데이터를 모두 바꿀까요?', message: `지금 저장된 ${currentCount}개가 백업 내용으로 교체돼요.`, confirmLabel: '바꾸기', danger: true });
      if (!ok) return;
    }
    setBusy(true);
    try {
      const result = await importBackup(parsed, mode, setProgress);
      success();
      close();
      rescheduleNow();
      toast(mode === 'replace' ? `${result.items.length}개로 복원했어요` : `${result.added}개 추가, ${result.updated}개 갱신했어요`, { icon: 'checkCircle' });
    } catch (error) {
      console.error(error);
      setBusy(false);
      toast('복원하지 못했어요', { icon: 'alert' });
    }
  };
  const imageCount = Object.keys(parsed.images).length;
  return (
    <Sheet
      title="백업에서 복원"
      subtitle={parsed.exportedAt ? `${new Date(parsed.exportedAt).toLocaleString('ko-KR')} 백업` : '이전 버전 백업'}
      close={close}
      footer={busy ? (
        <div class="restore-progress"><div class="bar"><i style={{ width: `${Math.max(5, progress * 100)}%` }} /></div><span>복원 중…</span></div>
      ) : (
        <>
          <button class="btn btn-soft" onClick={() => run('replace')}>모두 바꾸기</button>
          <button class="btn btn-primary" onClick={() => run('merge')}>합치기</button>
        </>
      )}
    >
      <div class="restore-summary">
        <div><b class="num">{parsed.items.length}</b><span>기프티콘</span></div>
        <div><b class="num">{imageCount}</b><span>이미지</span></div>
        <div><b class="num">{parsed.items.filter(item => item.status === 'active' && !item.deletedAt).length}</b><span>사용 가능</span></div>
      </div>
      <p class="sheet-note"><b>합치기</b>는 지금 데이터를 유지하면서 백업에만 있는 항목을 추가해요. 같은 항목은 더 최근에 수정한 쪽을 남겨요.</p>
    </Sheet>
  );
}

export function DataSettingsScreen() {
  const items = useStore(state => state.items);
  const settings = useStore(state => state.settings);
  const [usage, setUsage] = useState(null);
  const [busy, setBusy] = useState('');
  useEffect(() => { storageUsage().then(setUsage); }, [items.length]);

  const liveCount = items.filter(item => !item.deletedAt).length;
  const stamp = todayYmd().replace(/-/g, '');

  const exportBackup = async mode => {
    setBusy(`backup-${mode}`);
    try {
      const images = await collectImages();
      const backup = buildBackup({ items, settings, images, appVersion: APP_VERSION });
      const ok = await exportTextFile({ fileName: `기프티콘_백업_${stamp}.json`, text: JSON.stringify(backup), mimeType: 'application/json', mode });
      if (ok) { success(); toast(mode === 'share' ? '백업 파일을 공유했어요' : '백업 파일을 저장했어요', { icon: 'download' }); }
    } catch (error) {
      console.error(error);
      toast('백업 파일을 만들지 못했어요', { icon: 'alert' });
    } finally {
      setBusy('');
    }
  };

  const exportCsv = async mode => {
    setBusy(`csv-${mode}`);
    try {
      const ok = await exportTextFile({ fileName: `기프티콘_목록_${stamp}.csv`, text: toCsv(items), mimeType: 'text/csv', mode });
      if (ok) { success(); toast('목록을 내보냈어요', { icon: 'table' }); }
    } catch (error) {
      console.error(error);
      toast('내보내지 못했어요', { icon: 'alert' });
    } finally {
      setBusy('');
    }
  };

  const pickBackup = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json,text/plain,application/octet-stream';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      setBusy('restore');
      try {
        const parsed = parseBackup(await file.text());
        openSheet(close => <RestoreSheet parsed={parsed} close={close} currentCount={liveCount} />);
      } catch (error) {
        alertDialog({ title: '복원할 수 없어요', message: error instanceof BackupError ? error.message : '파일을 읽지 못했어요.', icon: 'alert' });
      } finally {
        setBusy('');
      }
    };
    input.click();
  };

  const reset = async () => {
    const first = await confirmDialog({ title: '모든 데이터를 지울까요?', message: '기프티콘, 사진, 설정이 모두 삭제되며\n되돌릴 수 없어요.', confirmLabel: '계속', danger: true, icon: 'alert' });
    if (!first) return;
    const second = await confirmDialog({ title: '정말 초기화할까요?', message: `기프티콘 ${liveCount}개가 영구 삭제돼요.`, confirmLabel: '모두 삭제', danger: true });
    if (!second) return;
    await resetAll();
    toast('모든 데이터를 초기화했어요', { icon: 'trash' });
    back();
  };

  const spin = key => (busy === key ? <Spinner size={18} /> : null);

  return (
    <Screen class="settings-sub">
      <TopBar title="백업 및 내보내기" />
      <div class="scroll">
        <div class="page-head">
          <h1>백업 및 내보내기</h1>
          <p>휴대폰을 바꾸거나 앱을 다시 설치할 때 백업 파일로 그대로 옮길 수 있어요.</p>
        </div>

        <div class="section-label">백업 (사진 포함)</div>
        <div class="group">
          <Row icon="download" iconTone="green" title="백업 파일 저장" sub="원하는 폴더에 .json 파일로 저장해요" trailing={spin('backup-save')} onClick={() => !busy && exportBackup('save')} />
          <Row icon="share" iconTone="green" title="백업 파일 공유" sub="구글 드라이브, 카카오톡 나에게 보내기 등" trailing={spin('backup-share')} onClick={() => !busy && exportBackup('share')} />
          <Row icon="upload" iconTone="blue" title="백업에서 복원" sub="백업 파일을 골라 데이터를 불러와요" trailing={spin('restore')} onClick={() => !busy && pickBackup()} />
        </div>

        <div class="section-label">내보내기</div>
        <div class="group">
          <Row icon="table" title="엑셀(CSV)로 저장" sub="목록을 표로 정리해 저장해요" trailing={spin('csv-save')} onClick={() => !busy && exportCsv('save')} />
          <Row icon="share" title="엑셀(CSV) 공유" trailing={spin('csv-share')} onClick={() => !busy && exportCsv('share')} />
        </div>

        <div class="section-label">저장 공간</div>
        <div class="group">
          <Row icon="database" title="앱 데이터" value={formatBytes(usage)} chevron={false} sub={`기프티콘 ${liveCount}개 · 사진은 기기 안에만 보관돼요`} />
          <Row icon="trash" title="모든 데이터 초기화" danger onClick={reset} />
        </div>
        <div class="scroll-end" />
      </div>
    </Screen>
  );
}

/* ================= categories ================= */

function CategoryNameSheet({ close, initial = '', title, onSubmit, existing }) {
  const [value, setValue] = useState(initial);
  const [error, setError] = useState('');
  const inputRef = useAutoFocus();
  const submit = async () => {
    const name = value.trim();
    if (!name) { setError('이름을 입력해 주세요.'); return; }
    if (name !== initial && existing.includes(name)) { setError('이미 있는 카테고리예요.'); return; }
    await onSubmit(name);
    close();
  };
  return (
    <Sheet title={title} close={close} footer={<button class="btn btn-primary" onClick={submit}>저장</button>}>
      <input class={`input ${error ? 'invalid' : ''}`} value={value} maxLength={20} placeholder="예: 영화" onInput={event => { setValue(event.currentTarget.value); setError(''); }} ref={inputRef} />
      {error && <p class="form-error">{error}</p>}
    </Sheet>
  );
}

export function CategorySettingsScreen() {
  const categories = useStore(state => state.settings.categories);
  const items = useStore(state => state.items);
  const counts = useMemo(() => {
    const map = new Map();
    for (const item of items) if (!item.deletedAt) map.set(item.category, (map.get(item.category) || 0) + 1);
    return map;
  }, [items]);

  const add = () => openSheet(close => (
    <CategoryNameSheet close={close} title="새 카테고리" existing={categories} onSubmit={name => updateSettings({ categories: [...categories.filter(category => category !== '기타'), name, '기타'] })} />
  ));
  const edit = category => openMenu({
    title: category,
    items: [
      { label: '이름 바꾸기', icon: 'pencil', onSelect: () => openSheet(close => <CategoryNameSheet close={close} title="이름 바꾸기" initial={category} existing={categories} onSubmit={name => renameCategory(category, name)} />) },
      { label: '위로 이동', icon: 'chevronDown', onSelect: () => move(category, -1) },
      { label: '삭제', icon: 'trash', danger: true, onSelect: async () => {
        const count = counts.get(category) || 0;
        const ok = await confirmDialog({ title: `'${category}'를 삭제할까요?`, message: count ? `이 카테고리의 기프티콘 ${count}개는 '기타'로 옮겨져요.` : '', confirmLabel: '삭제', danger: true });
        if (ok) removeCategory(category);
      } }
    ]
  });
  const move = (category, delta) => {
    const list = categories.filter(entry => entry !== '기타');
    const index = list.indexOf(category);
    const target = index + delta;
    if (index < 0 || target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];
    updateSettings({ categories: [...list, '기타'] });
  };

  return (
    <Screen class="settings-sub">
      <TopBar title="카테고리 관리" actions={<button class="text-btn" onClick={add}>추가</button>} />
      <div class="scroll">
        <div class="page-head">
          <h1>카테고리</h1>
          <p>홈 화면 필터와 리포트에 사용돼요. 항목을 눌러 이름을 바꾸거나 순서를 정리하세요.</p>
        </div>
        <div class="group">
          {categories.map(category => (
            <Row key={category} title={category} value={`${counts.get(category) || 0}개`} onClick={category === '기타' ? null : () => edit(category)} chevron={category !== '기타'} />
          ))}
        </div>
        <button class="link-row" onClick={add}><Icon name="plus" size={17} />카테고리 추가</button>
        <div class="scroll-end" />
      </div>
    </Screen>
  );
}

/* ================= info sheets ================= */

function openGuide() {
  const steps = [
    ['share', '카카오톡에서 바로 저장', '기프티콘 이미지를 길게 눌러 공유 → 기프티콘 관리를 선택하세요. 여러 장도 한 번에 돼요.'],
    ['sparkle', '자동 인식', '사진 속 상품명, 브랜드, 유효기간, 바코드, 금액을 기기 안에서 읽어요. 사진은 외부로 전송되지 않아요.'],
    ['flash', '매장에서 사용', '「매장에서 사용」을 누르면 화면이 가장 밝아지고 선명한 바코드가 크게 표시돼요.'],
    ['coins', '금액권 잔액 관리', '금액권은 사용할 때마다 금액을 기록하면 잔액이 자동으로 계산돼요.'],
    ['grid', '홈 화면 위젯', '홈 화면을 길게 눌러 위젯 → 기프티콘 관리를 추가하면 곧 만료될 기프티콘을 바로 볼 수 있어요.'],
    ['select', '여러 개 한 번에', '목록에서 항목을 길게 누르면 여러 개를 선택해 사용 완료나 삭제를 할 수 있어요.']
  ];
  openSheet(close => (
    <Sheet title="사용 가이드" close={close} footer={<button class="btn btn-primary" onClick={() => close()}>확인</button>}>
      <ul class="guide-list">
        {steps.map(([icon, title, text]) => (
          <li key={title}><span class="row-icon accent"><Icon name={icon} size={19} /></span><div><b>{title}</b><p>{text}</p></div></li>
        ))}
      </ul>
    </Sheet>
  ));
}

function openLicenses() {
  const licenses = [
    ['Preact', 'MIT'], ['Capacitor', 'MIT'], ['JsBarcode', 'MIT'], ['qrcode-generator', 'MIT'],
    ['Pretendard', 'SIL Open Font License 1.1'], ['Google ML Kit', 'Google APIs Terms of Service'], ['AndroidX', 'Apache License 2.0']
  ];
  openSheet(close => (
    <Sheet title="오픈소스 라이선스" close={close}>
      <ul class="license-list">
        {licenses.map(([name, license]) => <li key={name}><b>{name}</b><span>{license}</span></li>)}
      </ul>
      <div style={{ height: 'calc(var(--safe-bottom) + 16px)' }} />
    </Sheet>
  ));
}
