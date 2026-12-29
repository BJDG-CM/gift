import { LocalNotifications } from '@capacitor/local-notifications';
import { isAndroid, isNative } from './native';
import { isUsable, type Gift, type NotifySettings } from '../core/model';
import { buildReminderPlan } from '../core/reminders';

export interface NotificationStatus {
  kind: 'web' | 'checking' | 'blocked' | 'off' | 'inexact' | 'ready' | 'error';
  scheduled: number;
  nextAt: number | null;
}

const EXPIRY_CHANNEL = 'gift-expiry-v2';
const SUMMARY_CHANNEL = 'gift-summary';
const TEST_ID = 999;
const BASE_ID = 20000;
const MAX_SCHEDULED = 64;

let status: NotificationStatus = { kind: isNative ? 'checking' : 'web', scheduled: 0, nextAt: null };
const listeners = new Set<(status: NotificationStatus) => void>();
let queue: Promise<void> = Promise.resolve();
let channelsReady = false;

function setStatus(next: NotificationStatus): void {
  status = next;
  for (const listener of listeners) listener(status);
}

export function getNotificationStatus(): NotificationStatus {
  return status;
}

export function subscribeNotificationStatus(listener: (status: NotificationStatus) => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

async function ensureChannels(): Promise<void> {
  if (!isAndroid || channelsReady) return;
  await LocalNotifications.createChannel({
    id: EXPIRY_CHANNEL,
    name: '만료 알림',
    description: '기프티콘 만료일이 다가오면 알려드려요.',
    importance: 4,
    visibility: 0,
    vibration: true,
    lights: true,
    lightColor: '#0A66E8'
  });
  await LocalNotifications.createChannel({
    id: SUMMARY_CHANNEL,
    name: '주간 요약',
    description: '이번 주에 만료되는 기프티콘을 한 번에 알려드려요.',
    importance: 3,
    visibility: 0,
    vibration: false
  });
  channelsReady = true;
}

export async function hasPermission(): Promise<boolean> {
  return isNative && (await LocalNotifications.checkPermissions()).display === 'granted';
}

export async function requestPermission(): Promise<boolean> {
  if (!isNative) return false;
  return (await hasPermission()) || (await LocalNotifications.requestPermissions()).display === 'granted';
}

export async function openExactAlarmSettings(): Promise<void> {
  if (isAndroid) await LocalNotifications.changeExactNotificationSetting();
}

/** `onOpen` receives the route of a tapped notification. */
export async function initNotifications(onOpen: (route: string) => void): Promise<void> {
  if (!isNative) return;
  try {
    await ensureChannels();
    await LocalNotifications.registerActionTypes({
      types: [{ id: 'GIFT_SINGLE', actions: [{ id: 'present', title: '바코드 보기', foreground: true }] }]
    });
  } catch (error) {
    console.error('Notification setup failed', error);
  }
  void LocalNotifications.addListener('localNotificationActionPerformed', event => {
    const extra = (event.notification.extra ?? {}) as { itemId?: string; route?: string };
    if (event.actionId === 'present' && extra.itemId) onOpen(`present/${extra.itemId}`);
    else if (extra.route) onOpen(extra.route);
  });
}

async function reschedule(items: Gift[], notify: NotifySettings): Promise<void> {
  if (!isNative) return;
  try {
    const pending = await LocalNotifications.getPending();
    const stale = pending.notifications.filter(notification => notification.id !== TEST_ID);
    if (stale.length) await LocalNotifications.cancel({ notifications: stale.map(({ id }) => ({ id })) });

    if (!(await hasPermission())) {
      setStatus({ kind: 'blocked', scheduled: 0, nextAt: null });
      return;
    }
    await ensureChannels();

    const plan = buildReminderPlan(items.filter(isUsable), notify, new Date(), { limit: MAX_SCHEDULED });
    if (plan.length) {
      await LocalNotifications.schedule({
        notifications: plan.map((entry, index) => ({
          id: BASE_ID + index,
          title: entry.title,
          body: entry.body,
          largeBody: entry.lines ? entry.lines.join('\n') : entry.body,
          summaryText: entry.kind === 'weekly' ? '주간 요약' : undefined,
          inboxList: entry.lines,
          channelId: entry.kind === 'weekly' ? SUMMARY_CHANNEL : EXPIRY_CHANNEL,
          actionTypeId: entry.kind === 'expiry' ? 'GIFT_SINGLE' : undefined,
          autoCancel: true,
          group: 'gift-expiry',
          extra: { route: entry.route, itemId: entry.itemIds.length === 1 ? entry.itemIds[0] : null },
          schedule: { at: entry.at, allowWhileIdle: true }
        }))
      });
    }

    const exact = !isAndroid || (await LocalNotifications.checkExactNotificationSetting()).exact_alarm === 'granted';
    setStatus({
      kind: !notify.enabled ? 'off' : exact ? 'ready' : 'inexact',
      scheduled: plan.length,
      nextAt: plan[0]?.at.getTime() ?? null
    });
  } catch (error) {
    console.error('Failed to schedule notifications', error);
    setStatus({ kind: 'error', scheduled: 0, nextAt: null });
  }
}

/** Rebuilds every scheduled reminder. Calls run one at a time, in order. */
export function scheduleReminders(items: Gift[], notify: NotifySettings): Promise<void> {
  queue = queue.then(() => reschedule(items, notify));
  return queue;
}

export async function sendTestNotification(): Promise<void> {
  if (!(await requestPermission())) throw new Error('알림 권한이 꺼져 있어요.');
  await ensureChannels();
  await LocalNotifications.schedule({
    notifications: [{
      id: TEST_ID,
      title: '알림이 잘 도착했어요',
      body: '만료일이 다가오면 이렇게 알려드릴게요.',
      channelId: EXPIRY_CHANNEL,
      schedule: { at: new Date(Date.now() + 1500), allowWhileIdle: true }
    }]
  });
}
