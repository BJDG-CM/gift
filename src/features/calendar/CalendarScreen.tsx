import { useMemo, useRef, useState } from 'preact/hooks';
import { navigate } from '../../app/router';
import { WEEKDAYS, daysLeft, formatDate, todayYmd, toYmd, urgencyOf } from '../../core/dates';
import { isUsable, remainingValue, type Gift } from '../../core/model';
import { useStore } from '../../data/store';
import { selection } from '../../platform/native';
import { GiftRow, won } from '../../ui/gift';
import { Icon } from '../../ui/icons';
import { Page } from '../../ui/page';

/** Whole weeks that cover the month, starting on Sunday. */
function monthDays(year: number, month: number): Date[] {
  const lead = new Date(year, month, 1).getDay();
  const count = Math.ceil((lead + new Date(year, month + 1, 0).getDate()) / 7) * 7;
  return Array.from({ length: count }, (_, index) => new Date(year, month, 1 - lead + index));
}

export function CalendarScreen() {
  const items = useStore(state => state.items);
  const today = todayYmd();
  const [selected, setSelected] = useState(today);
  const [offset, setOffset] = useState(0);
  const swipeStart = useRef(0);

  const byDay = useMemo(() => {
    const map = new Map<string, Gift[]>();
    for (const item of items.filter(isUsable)) map.set(item.expiry, [...(map.get(item.expiry) ?? []), item]);
    return map;
  }, [items]);

  const now = new Date();
  const first = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const month = toYmd(first).slice(0, 7);
  const monthItems = [...byDay].filter(([day]) => day.startsWith(month)).flatMap(([, list]) => list);
  const monthValue = monthItems.reduce((sum, item) => sum + remainingValue(item), 0);
  const dayItems = byDay.get(selected) ?? [];
  const move = (delta: number) => { selection(); setOffset(offset + delta); };

  return (
    <Page
      title={`${first.getFullYear()}년 ${first.getMonth() + 1}월`}
      large
      tabbar
      leading={offset !== 0 && <button class="bar-btn" onClick={() => { setOffset(0); setSelected(today); }}>오늘</button>}
      actions={<>
        <button class="icon-btn" aria-label="이전 달" onClick={() => move(-1)}><Icon name="chevronLeft" stroke={2.2} /></button>
        <button class="icon-btn" aria-label="다음 달" onClick={() => move(1)}><Icon name="chevron" stroke={2.2} /></button>
      </>}
    >
      <p class="subtitle num">{monthItems.length ? `${monthItems.length}개 만료${monthValue ? ` · ${won(monthValue)}` : ''}` : '만료되는 기프티콘 없음'}</p>
      <div
        class="calendar"
        onPointerDown={event => { swipeStart.current = event.clientX; }}
        onPointerUp={event => { const dx = event.clientX - swipeStart.current; if (Math.abs(dx) > 60) move(dx < 0 ? 1 : -1); }}
      >
        {WEEKDAYS.map(day => <span key={day} class="calendar-weekday" aria-hidden="true">{day}</span>)}
        {monthDays(first.getFullYear(), first.getMonth()).map(date => {
          const day = toYmd(date);
          const count = byDay.get(day)?.length ?? 0;
          const classes = [day === today && 'today', day === selected && 'selected', date.getMonth() !== first.getMonth() && 'outside', date.getDay() === 0 && 'sunday'];
          return (
            <button key={day} class={`calendar-day num ${classes.filter(Boolean).join(' ')}`} aria-pressed={day === selected} aria-label={`${formatDate(day, 'long')}${count ? `, ${count}개 만료` : ''}`} onClick={() => { selection(); setSelected(day); }}>
              <span>{date.getDate()}</span>
              <span class={`calendar-dots ${urgencyOf(daysLeft(day))}`}>{Array.from({ length: Math.min(count, 3) }, (_, index) => <i key={index} />)}</span>
            </button>
          );
        })}
      </div>
      <section class="section">
        <h2 class="section-title">{selected === today ? '오늘' : formatDate(selected, 'shortDay')}</h2>
        {dayItems.length
          ? <div class="group">{dayItems.map(item => <GiftRow key={item.id} item={item} onOpen={() => navigate(`item/${item.id}`)} />)}</div>
          : <p class="calendar-none">이날 만료되는 기프티콘이 없어요.</p>}
      </section>
    </Page>
  );
}
