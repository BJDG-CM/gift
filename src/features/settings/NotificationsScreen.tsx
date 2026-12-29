import { enableNotifications, rescheduleNow } from '../../app/reminders';
import { WEEKDAYS } from '../../core/dates';
import type { NotifySettings } from '../../core/model';
import { LEAD_DAY_OPTIONS, leadDayLabel } from '../../core/reminders';
import { updateSettings, useStore } from '../../data/store';
import { isAndroid, isNative, openNotificationSettings, tap } from '../../platform/native';
import { openExactAlarmSettings, sendTestNotification } from '../../platform/notifications';
import { Group, Row, Switch } from '../../ui/controls';
import { openMenu, toast } from '../../ui/overlay';
import { BackButton, Page } from '../../ui/page';
import { formatTime, useNotificationStatus } from './notification-status';

export function NotificationsScreen() {
  const notify = useStore(state => state.settings.notify);
  const status = useNotificationStatus();
  const save = (patch: Partial<NotifySettings>) => updateSettings(settings => ({ ...settings, notify: { ...settings.notify, ...patch } }));
  const off = !notify.enabled;

  const toggleLead = (day: number) => {
    tap();
    const days = notify.leadDays.includes(day) ? notify.leadDays.filter(entry => entry !== day) : [...notify.leadDays, day];
    void save({ leadDays: days.sort((a, b) => b - a) });
  };
  const sendTest = async () => {
    try {
      await sendTestNotification();
      toast('곧 시험 알림이 도착해요', { icon: 'bell' });
    } catch (error) {
      toast(error instanceof Error ? error.message : '알림을 보내지 못했어요', { icon: 'alert' });
    }
  };

  const next = status.nextAt ? new Date(status.nextAt) : null;
  const summary = !isNative ? '알림은 Android 앱에서 받을 수 있어요.'
    : off ? '만료일이 다가와도 알리지 않아요.'
    : status.kind === 'error' ? '알림을 예약하지 못했어요. 앱을 다시 열어 주세요.'
    : next ? `다음 알림: ${next.getMonth() + 1}월 ${next.getDate()}일 ${formatTime(`${next.getHours()}:${next.getMinutes()}`)}`
    : status.kind === 'blocked' ? undefined : '예정된 알림이 없어요.';

  return (
    <Page title="알림" large leading={<BackButton />}>
      {status.kind === 'blocked' && notify.enabled && (
        <Group note="알림 권한이 꺼져 있어 알림을 보낼 수 없어요." noteTone="red"><Row title="알림 허용" kind="action" onClick={() => void enableNotifications()} /></Group>
      )}
      {status.kind === 'inexact' && (
        <Group note="지금은 절전 상태에서 알림이 조금 늦을 수 있어요."><Row title="정각에 알림 받기" kind="action" onClick={async () => { await openExactAlarmSettings(); await rescheduleNow(); }} /></Group>
      )}
      <Group note={summary}>
        <Row title="만료 알림" trailing={<Switch label="만료 알림" on={notify.enabled} onChange={enabled => void save({ enabled })} />} />
        <label class="row">
          <span class="row-main">시간</span>
          <input class="field num" type="time" aria-label="알림 시간" value={notify.time} disabled={off} onChange={event => { if (event.currentTarget.value) void save({ time: event.currentTarget.value }); }} />
        </label>
      </Group>
      <Group label="알림 시점" note={notify.leadDays.length ? undefined : '고른 시점이 없어 만료 알림이 오지 않아요.'}>
        <div class="row"><div class="chips wrap">
          {LEAD_DAY_OPTIONS.map(day => <button key={day} class={`chip ${notify.leadDays.includes(day) ? 'on' : ''}`} aria-pressed={notify.leadDays.includes(day)} disabled={off} onClick={() => toggleLead(day)}>{leadDayLabel(day)}</button>)}
        </div></div>
      </Group>
      <Group>
        <Row title="묶어서 받기" sub="같은 시간의 알림을 하나로 모아요" trailing={<Switch label="묶어서 받기" on={notify.digest} disabled={off} onChange={digest => void save({ digest })} />} />
        <Row title="주간 요약" sub="그 주에 만료되는 기프티콘을 알려요" trailing={<Switch label="주간 요약" on={notify.weekly.enabled} disabled={off} onChange={enabled => void save({ weekly: { ...notify.weekly, enabled } })} />} />
        {notify.weekly.enabled && (
          <Row title="요일" value={`${WEEKDAYS[notify.weekly.weekday]}요일`} disabled={off} onClick={event => openMenu(event.currentTarget, WEEKDAYS.map((day, weekday) => ({
            label: `${day}요일`, checked: notify.weekly.weekday === weekday, onSelect: () => void save({ weekly: { ...notify.weekly, weekday } })
          })))} />
        )}
      </Group>
      {isNative && (
        <Group>
          <Row title="시험 알림 보내기" kind="action" onClick={() => void sendTest()} />
          {isAndroid && <Row title="시스템 알림 설정" kind="action" onClick={openNotificationSettings} />}
        </Group>
      )}
    </Page>
  );
}
