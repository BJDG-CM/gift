import { getState } from '../data/store';
import { hasPermission, requestPermission, scheduleReminders } from '../platform/notifications';
import { isNative, openNotificationSettings } from '../platform/native';
import { confirmDialog } from '../ui/overlay';

const ASKED_KEY = 'gk_notif_asked';

export function rescheduleNow(): Promise<void> {
  const { items, settings } = getState();
  return scheduleReminders(items, settings.notify);
}

/** Asks the system; once it refuses to ask again, opens its settings page. */
export async function enableNotifications(): Promise<void> {
  if (!(await requestPermission())) openNotificationSettings();
  await rescheduleNow();
}

/** Offered once, right after the first gift is saved. */
export async function offerNotifications(): Promise<void> {
  if (!isNative || localStorage.getItem(ASKED_KEY) === '1' || await hasPermission()) return;
  localStorage.setItem(ASKED_KEY, '1');
  const accepted = await confirmDialog({
    title: '만료 전에 알려 드릴까요?',
    message: '유효기간이 다가오면 알림을 보내 드려요. 설정에서 언제든 바꿀 수 있어요.',
    confirmLabel: '알림 받기',
    cancelLabel: '나중에'
  });
  if (!accepted) return;
  await requestPermission();
  await rescheduleNow();
}
