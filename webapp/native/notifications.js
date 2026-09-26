import { LocalNotifications } from '@capacitor/local-notifications';
import { isAndroid, isNative } from './platform.js';
import { buildNotificationPlan } from '../lib/notification-schedule.mjs';

const EXPIRY_CHANNEL = 'gift-expiry-v2';
const SUMMARY_CHANNEL = 'gift-summary';
const TEST_ID = 999;
const BASE_ID = 20000;
const MAX_SCHEDULED = 64;

let status = {
  kind: isNative ? 'checking' : 'web',
  permission: isNative ? 'unknown' : 'web',
  exactAlarm: 'unknown',
  scheduled: 0,
  next: null
};
const listeners = new Set();
let queue = Promise.resolve();
let channelsReady = false;

function setStatus(patch) {
  status = { ...status, ...patch };
  for (const listener of listeners) listener(status);
}

export function getNotificationStatus() {
  return status;
}

export function subscribeNotificationStatus(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

async function ensureChannels() {
  if (!isAndroid || channelsReady) return;
  await LocalNotifications.createChannel({
    id: EXPIRY_CHANNEL,
    name: '만료 알림',
    description: '기프티콘 만료일이 다가오면 알려드려요.',
    importance: 4,
    visibility: 1,
    vibration: true,
    lights: true,
    lightColor: '#FF5B3A'
  });
  await LocalNotifications.createChannel({
    id: SUMMARY_CHANNEL,
    name: '주간 요약',
    description: '이번 주에 만료되는 기프티콘을 한 번에 알려드려요.',
    importance: 3,
    visibility: 1,
    vibration: false
  });
  channelsReady = true;
}

export async function checkPermission() {
  if (!isNative) return 'web';
  const result = await LocalNotifications.checkPermissions();
  return result.display;
}

export async function requestPermission() {
  if (!isNative) return 'web';
  const current = await LocalNotifications.checkPermissions();
  if (current.display === 'granted') return 'granted';
  const result = await LocalNotifications.requestPermissions();
  return result.display;
}

export async function openExactAlarmSettings() {
  if (isAndroid) await LocalNotifications.changeExactNotificationSetting();
}

/**
 * onOpen(route) is called when the user taps a notification.
 */
export async function initNotifications(onOpen) {
  if (!isNative) return;
  try {
    await ensureChannels();
    await LocalNotifications.registerActionTypes({
      types: [{ id: 'GIFT_SINGLE', actions: [{ id: 'present', title: '바코드 열기', foreground: true }] }]
    });
  } catch (error) {
    console.error('Notification setup failed', error);
  }
  LocalNotifications.addListener('localNotificationActionPerformed', event => {
    const extra = event.notification?.extra || {};
    if (event.actionId === 'present' && extra.itemId) onOpen(`present/${extra.itemId}`);
    else if (extra.route) onOpen(extra.route);
  });
}

async function performReschedule(items, notify) {
  if (!isNative) return;
  setStatus({ kind: 'checking' });
  try {
    const pending = await LocalNotifications.getPending();
    const stale = pending.notifications.filter(notification => notification.id !== TEST_ID);
    if (stale.length) await LocalNotifications.cancel({ notifications: stale.map(({ id }) => ({ id })) });

    const permission = await checkPermission();
    if (permission !== 'granted') {
      setStatus({ kind: 'blocked', permission, scheduled: 0, next: null });
      return;
    }
    await ensureChannels();

    const active = items.filter(item => item.status === 'active' && !item.deletedAt);
    const plan = buildNotificationPlan(active, notify, new Date(), { limit: MAX_SCHEDULED });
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

    const exactAlarm = isAndroid ? (await LocalNotifications.checkExactNotificationSetting()).exact_alarm : 'granted';
    setStatus({
      kind: !notify.enabled ? 'off' : exactAlarm === 'granted' ? 'ready' : 'inexact',
      permission,
      exactAlarm,
      scheduled: plan.length,
      next: plan[0] ? { at: plan[0].at.getTime(), title: plan[0].title } : null
    });
  } catch (error) {
    console.error('Failed to schedule notifications', error);
    setStatus({ kind: 'error', error: error?.message || String(error) });
  }
}

export function rescheduleNotifications(items, notify) {
  const run = () => performReschedule(items, notify);
  queue = queue.then(run, run);
  return queue;
}

export async function sendTestNotification() {
  if (!isNative) throw new Error('알림은 Android 앱에서 확인할 수 있어요.');
  const permission = await requestPermission();
  if (permission !== 'granted') throw new Error('알림 권한이 꺼져 있어요.');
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
