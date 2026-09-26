import { useMemo } from 'preact/hooks';
import { Screen, TopBar, useScrolled } from '../ui/kit.jsx';
import { EmptyArt, GiftRow } from '../ui/gift.jsx';
import { navigate } from '../ui/router.js';
import { useStore } from '../data/store.js';
import { daysLeft } from '../lib/dates.mjs';

const GROUPS = [
  { key: 'today', label: '오늘까지', test: left => left === 0, tone: 'urgent' },
  { key: 'tomorrow', label: '내일까지', test: left => left === 1, tone: 'urgent' },
  { key: 'week', label: '이번 주 안에', test: left => left >= 2 && left <= 7, tone: 'soon' },
  { key: 'twoWeeks', label: '2주 안에', test: left => left >= 8 && left <= 14, tone: 'soon' },
  { key: 'month', label: '한 달 안에', test: left => left >= 15 && left <= 31, tone: 'ok' }
];

export function SoonScreen() {
  const items = useStore(state => state.items);
  const [scrollRef, scrolled] = useScrolled(40);
  const groups = useMemo(() => {
    const active = items
      .filter(item => item.status === 'active' && !item.deletedAt)
      .sort((a, b) => a.expiry.localeCompare(b.expiry));
    return GROUPS.map(group => ({ ...group, items: active.filter(item => group.test(daysLeft(item.expiry))) })).filter(group => group.items.length);
  }, [items]);
  const count = groups.reduce((sum, group) => sum + group.items.length, 0);

  return (
    <Screen class="soon">
      <TopBar title="만료 임박" showTitle={scrolled} scrolled={scrolled} />
      <div class="scroll" ref={scrollRef}>
        <div class="page-head">
          <h1>만료 임박</h1>
          <p>{count ? `한 달 안에 만료되는 기프티콘이 ${count}개 있어요.` : '한 달 안에 만료되는 기프티콘이 없어요.'}</p>
        </div>
        {count === 0 ? (
          <div class="empty">
            <EmptyArt variant="check" />
            <h3>여유롭게 쓰셔도 돼요</h3>
            <p>만료일이 다가오면 알림으로 알려드릴게요.</p>
          </div>
        ) : groups.map(group => (
          <section key={group.key} class="soon-group">
            <div class={`group-title ${group.tone}`}><i />{group.label}<span class="num">{group.items.length}</span></div>
            <div class="gift-list">
              {group.items.map(item => <GiftRow key={item.id} item={item} onOpen={() => navigate(`item/${item.id}`)} />)}
            </div>
          </section>
        ))}
        <div class="scroll-end" />
      </div>
    </Screen>
  );
}
