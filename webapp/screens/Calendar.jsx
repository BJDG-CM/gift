import { useMemo, useRef, useState } from 'preact/hooks';
import { Screen, useScrolled } from '../ui/kit.jsx';
import { Icon } from '../ui/icons.jsx';
import { EmptyArt, GiftRow, compactWon, styleFor } from '../ui/gift.jsx';
import { navigate } from '../ui/router.js';
import { useStore } from '../data/store.js';
import { WEEKDAYS, daysLeft, formatDate, parseYmd, toYmd, urgencyOf } from '../lib/dates.mjs';
import { remainingValue } from '../lib/model.mjs';
import { selection } from '../native/platform.js';

let savedMonth = null;
let savedDay = null;

function monthMatrix(year, month) {
  const first = new Date(year, month, 1);
  const start = new Date(year, month, 1 - first.getDay());
  const weeks = [];
  const lastDay = new Date(year, month + 1, 0).getDate();
  const cells = Math.ceil((first.getDay() + lastDay) / 7) * 7;
  for (let index = 0; index < cells; index += 1) {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    if (index % 7 === 0) weeks.push([]);
    weeks[weeks.length - 1].push(date);
  }
  return weeks;
}

export function CalendarScreen() {
  const items = useStore(state => state.items);
  const today = toYmd(new Date());
  const [month, setMonth] = useState(() => savedMonth || { year: new Date().getFullYear(), month: new Date().getMonth() });
  const [selected, setSelected] = useState(savedDay || today);
  const [scrollRef, scrolled] = useScrolled();
  const swipe = useRef(null);
  const [slide, setSlide] = useState('');

  const active = useMemo(() => items.filter(item => item.status === 'active' && !item.deletedAt), [items]);
  const byDay = useMemo(() => {
    const map = new Map();
    for (const item of active) {
      if (!map.has(item.expiry)) map.set(item.expiry, []);
      map.get(item.expiry).push(item);
    }
    return map;
  }, [active]);

  const weeks = useMemo(() => monthMatrix(month.year, month.month), [month]);
  const monthItems = useMemo(() => active.filter(item => {
    const date = parseYmd(item.expiry);
    return date && date.getFullYear() === month.year && date.getMonth() === month.month;
  }), [active, month]);
  const monthValue = monthItems.reduce((sum, item) => sum + remainingValue(item), 0);
  const dayItems = (byDay.get(selected) || []).slice().sort((a, b) => a.name.localeCompare(b.name, 'ko'));

  const shift = delta => {
    selection();
    setSlide(delta > 0 ? 'slide-next' : 'slide-prev');
    setMonth(current => {
      const next = new Date(current.year, current.month + delta, 1);
      const value = { year: next.getFullYear(), month: next.getMonth() };
      savedMonth = value;
      return value;
    });
  };
  const goToday = () => {
    const now = new Date();
    savedMonth = { year: now.getFullYear(), month: now.getMonth() };
    setMonth(savedMonth);
    setSelected(today);
    savedDay = today;
  };
  const pick = ymd => {
    selection();
    setSelected(ymd);
    savedDay = ymd;
  };

  const onPointerDown = event => { swipe.current = { x: event.clientX, y: event.clientY }; };
  const onPointerUp = event => {
    if (!swipe.current) return;
    const dx = event.clientX - swipe.current.x;
    const dy = event.clientY - swipe.current.y;
    swipe.current = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) shift(dx < 0 ? 1 : -1);
  };

  const isCurrentMonth = month.year === new Date().getFullYear() && month.month === new Date().getMonth();

  return (
    <Screen tabbar class="calendar">
      <header class={`topbar cal-topbar ${scrolled ? 'is-scrolled' : ''}`}>
        <div class="cal-title num">{month.year}년 {month.month + 1}월</div>
        <div class="topbar-side end">
          {!isCurrentMonth && <button class="chip sm" onClick={goToday}>오늘</button>}
          <button class="icon-btn" aria-label="이전 달" onClick={() => shift(-1)}><Icon name="chevronLeft" size={22} /></button>
          <button class="icon-btn" aria-label="다음 달" onClick={() => shift(1)}><Icon name="chevron" size={22} /></button>
        </div>
      </header>
      <div class="scroll" ref={scrollRef}>
        <div class="cal-summary">
          {monthItems.length
            ? <>이번 달 만료 <b class="num">{monthItems.length}개</b>{monthValue > 0 && <> · <b class="num">{compactWon(monthValue)}</b></>}</>
            : '이번 달에 만료되는 기프티콘이 없어요'}
        </div>
        <div class="cal-card card" onPointerDown={onPointerDown} onPointerUp={onPointerUp}>
          <div class="cal-weekdays">
            {WEEKDAYS.map((day, index) => <span key={day} class={index === 0 ? 'sun' : index === 6 ? 'sat' : ''}>{day}</span>)}
          </div>
          <div key={`${month.year}-${month.month}`} class={`cal-grid ${slide}`}>
            {weeks.map((week, weekIndex) => (
              <div class="cal-week" key={weekIndex}>
                {week.map(date => {
                  const ymd = toYmd(date);
                  const outside = date.getMonth() !== month.month;
                  const dayList = byDay.get(ymd) || [];
                  const level = dayList.length ? urgencyOf(daysLeft(ymd)) : null;
                  return (
                    <button
                      key={ymd}
                      class={`cal-day ${outside ? 'outside' : ''} ${ymd === today ? 'today' : ''} ${ymd === selected ? 'selected' : ''} ${date.getDay() === 0 ? 'sun' : ''}`}
                      onClick={() => pick(ymd)}
                      aria-label={`${formatDate(ymd, 'long')}${dayList.length ? `, ${dayList.length}개 만료` : ''}`}
                    >
                      <span class="cal-num num">{date.getDate()}</span>
                      <span class="cal-dots">
                        {dayList.slice(0, 3).map(item => <i key={item.id} class={level} style={{ background: level === 'ok' ? styleFor(item).color : undefined }} />)}
                      </span>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        <div class="section-head">
          <h2>{selected === today ? '오늘' : formatDate(selected, 'shortDay')}</h2>
          {dayItems.length > 0 && <span class="more">{dayItems.length}개 만료</span>}
        </div>
        {dayItems.length ? (
          <div class="gift-list">
            {dayItems.map(item => <GiftRow key={item.id} item={item} onOpen={() => navigate(`item/${item.id}`)} />)}
          </div>
        ) : (
          <div class="empty compact">
            <EmptyArt variant="check" size={96} />
            <p>이 날 만료되는 기프티콘이 없어요</p>
          </div>
        )}
        <div class="scroll-end" />
      </div>
    </Screen>
  );
}
