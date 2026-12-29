import { useEffect, useState } from 'preact/hooks';
import { parseTime } from '../../core/reminders';
import { getNotificationStatus, subscribeNotificationStatus, type NotificationStatus } from '../../platform/notifications';

export function useNotificationStatus(): NotificationStatus {
  const [status, setStatus] = useState(getNotificationStatus);
  useEffect(() => {
    setStatus(getNotificationStatus());
    return subscribeNotificationStatus(setStatus);
  }, []);
  return status;
}

export function formatTime(value: string): string {
  const { hour, minute } = parseTime(value);
  return `${hour < 12 ? '오전' : '오후'} ${hour % 12 || 12}:${String(minute).padStart(2, '0')}`;
}
