import { daysLeft, monthKey, urgencyOf } from './dates.mjs';
import { remainingValue } from './model.mjs';

export function computeStats(items, now = new Date(), months = 6) {
  const live = items.filter(item => !item.deletedAt);
  const active = live.filter(item => item.status === 'active');
  const used = live.filter(item => item.status === 'used');
  const expired = live.filter(item => item.status === 'expired');

  const monthKeys = [];
  for (let offset = months - 1; offset >= 0; offset -= 1) {
    monthKeys.push(monthKey(new Date(now.getFullYear(), now.getMonth() - offset, 1)));
  }
  const monthly = new Map(monthKeys.map(key => [key, { key, value: 0, count: 0 }]));
  const addToMonth = (timestamp, value, count) => {
    if (!timestamp) return;
    const bucket = monthly.get(monthKey(new Date(timestamp)));
    if (!bucket) return;
    bucket.value += value;
    bucket.count += count;
  };

  let savedValue = 0;
  for (const item of live) {
    if (item.kind === 'amount') {
      for (const entry of item.usage || []) {
        savedValue += entry.amount;
        addToMonth(entry.at, entry.amount, 0);
      }
      if (item.status === 'used') addToMonth(item.usedAt, 0, 1);
    } else if (item.status === 'used') {
      savedValue += item.price || 0;
      addToMonth(item.usedAt, item.price || 0, 1);
    }
  }

  const wastedValue = expired.reduce((sum, item) => sum + remainingValue(item), 0);
  const activeValue = active.reduce((sum, item) => sum + remainingValue(item), 0);
  const finished = used.length + expired.length;

  const urgency = { urgent: 0, soon: 0, ok: 0 };
  for (const item of active) {
    const level = urgencyOf(daysLeft(item.expiry, now));
    if (level in urgency) urgency[level] += 1;
  }

  const categoryMap = new Map();
  for (const item of active) {
    const entry = categoryMap.get(item.category) || { category: item.category, count: 0, value: 0 };
    entry.count += 1;
    entry.value += remainingValue(item);
    categoryMap.set(item.category, entry);
  }

  const brandMap = new Map();
  for (const item of live) {
    const key = item.brand || item.category;
    brandMap.set(key, (brandMap.get(key) || 0) + 1);
  }

  return {
    activeCount: active.length,
    usedCount: used.length,
    expiredCount: expired.length,
    activeValue,
    savedValue,
    wastedValue,
    usageRate: finished ? used.length / finished : null,
    urgency,
    monthly: [...monthly.values()],
    categories: [...categoryMap.values()].sort((a, b) => b.count - a.count),
    brands: [...brandMap.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count).slice(0, 5)
  };
}
