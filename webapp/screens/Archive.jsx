import { useMemo, useState } from 'preact/hooks';
import { Screen, Segmented, useScrolled } from '../ui/kit.jsx';
import { Icon } from '../ui/icons.jsx';
import { EmptyArt, GiftRow, GiftThumb, compactWon } from '../ui/gift.jsx';
import { navigate } from '../ui/router.js';
import { confirmDialog, toast } from '../ui/overlay.jsx';
import { emptyTrash, purge, restoreDeleted, useStore } from '../data/store.js';
import { computeStats } from '../lib/stats.mjs';
import { formatTimestamp } from '../lib/dates.mjs';

let savedTab = 'used';
const DAY_MS = 86400000;

export function ArchiveScreen({ tab: initialTab }) {
  const items = useStore(state => state.items);
  const trashDays = useStore(state => state.settings.trashDays);
  const [tab, setTab] = useState(initialTab || savedTab);
  const [scrollRef, scrolled] = useScrolled();
  const stats = useMemo(() => computeStats(items), [items]);

  const lists = useMemo(() => ({
    used: items.filter(item => item.status === 'used' && !item.deletedAt).sort((a, b) => (b.usedAt || 0) - (a.usedAt || 0)),
    expired: items.filter(item => item.status === 'expired' && !item.deletedAt).sort((a, b) => b.expiry.localeCompare(a.expiry)),
    trash: items.filter(item => item.deletedAt).sort((a, b) => b.deletedAt - a.deletedAt)
  }), [items]);
  const list = lists[tab];

  const choose = value => { savedTab = value; setTab(value); };

  const clearTrash = async () => {
    const ok = await confirmDialog({ title: '휴지통을 비울까요?', message: `${lists.trash.length}개가 영구 삭제되며 되돌릴 수 없어요.`, confirmLabel: '비우기', danger: true, icon: 'trash' });
    if (!ok) return;
    await emptyTrash();
    toast('휴지통을 비웠어요', { icon: 'trash' });
  };

  const rate = stats.usageRate == null ? null : Math.round(stats.usageRate * 100);

  return (
    <Screen tabbar class="archive">
      <header class={`topbar tab-topbar ${scrolled ? 'is-scrolled' : ''}`}>
        <div class="tab-title">보관함</div>
        <div class="topbar-side end">
          <button class="icon-btn" aria-label="리포트" onClick={() => navigate('report')}><Icon name="chart" size={23} /></button>
        </div>
      </header>
      <div class="scroll" ref={scrollRef}>
        <button class="archive-hero card inset" onClick={() => navigate('report')}>
          <div class="ah-main">
            <span class="ah-label">지금까지 알뜰하게 쓴 금액</span>
            <span class="ah-value num">{stats.savedValue > 0 ? compactWon(stats.savedValue) : `${stats.usedCount}개 사용`}</span>
          </div>
          <div class="ah-side">
            <RateRing value={rate} />
          </div>
        </button>

        <div class="archive-tabs">
          <Segmented
            label="보관함 분류"
            value={tab}
            onChange={choose}
            options={[
              { value: 'used', label: `사용 완료 ${lists.used.length}` },
              { value: 'expired', label: `만료 ${lists.expired.length}` },
              { value: 'trash', label: `휴지통 ${lists.trash.length}` }
            ]}
          />
        </div>

        {tab === 'trash' && lists.trash.length > 0 && (
          <div class="trash-head">
            <span>삭제 후 {trashDays}일이 지나면 영구 삭제돼요</span>
            <button class="text-btn" onClick={clearTrash}>비우기</button>
          </div>
        )}

        {list.length === 0 ? (
          <div class="empty">
            <EmptyArt variant="box" size={120} />
            <h3>{tab === 'used' ? '사용한 기프티콘이 없어요' : tab === 'expired' ? '만료된 기프티콘이 없어요' : '휴지통이 비어 있어요'}</h3>
            <p>{tab === 'used' ? '사용 완료로 표시한 기프티콘이 여기에 모여요.' : tab === 'expired' ? '이대로 하나도 놓치지 않도록 알려드릴게요.' : '삭제한 기프티콘은 30일 동안 여기서 복원할 수 있어요.'}</p>
          </div>
        ) : tab === 'trash' ? (
          <div class="gift-list">
            {list.map(item => {
              const remain = Math.max(0, trashDays - Math.floor((Date.now() - item.deletedAt) / DAY_MS));
              return (
                <div key={item.id} class="gift-row trash-row">
                  <GiftThumb item={item} />
                  <div class="gift-row-main">
                    <div class="gift-row-brand"><span>{item.brand || item.category}</span></div>
                    <div class="gift-row-name">{item.name}</div>
                    <div class="gift-row-meta">{formatTimestamp(item.deletedAt)} 삭제 · {remain}일 후 영구 삭제</div>
                  </div>
                  <div class="trash-actions">
                    <button class="btn btn-sm btn-soft" onClick={async () => { await restoreDeleted([item.id]); toast('복원했어요', { icon: 'undo' }); }}>복원</button>
                    <button class="icon-btn sm" aria-label="영구 삭제" onClick={async () => {
                      const ok = await confirmDialog({ title: '영구 삭제할까요?', message: '사진과 정보가 모두 지워지며 되돌릴 수 없어요.', confirmLabel: '삭제', danger: true });
                      if (ok) purge([item.id]);
                    }}><Icon name="trash" size={19} /></button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div class="gift-list muted-list">
            {list.map(item => <GiftRow key={item.id} item={item} onOpen={() => navigate(`item/${item.id}`)} />)}
          </div>
        )}
        <div class="scroll-end" />
      </div>
    </Screen>
  );
}

export function RateRing({ value, size = 64 }) {
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const progress = value == null ? 0 : value / 100;
  return (
    <div class="rate-ring" style={{ width: `${size}px`, height: `${size}px` }}>
      <svg viewBox="0 0 64 64" width={size} height={size}>
        <circle cx="32" cy="32" r={radius} fill="none" stroke="var(--surface-3)" stroke-width="7" />
        <circle
          cx="32" cy="32" r={radius} fill="none" stroke="var(--green)" stroke-width="7" stroke-linecap="round"
          stroke-dasharray={`${circumference * progress} ${circumference}`}
          transform="rotate(-90 32 32)"
        />
      </svg>
      <span class="num">{value == null ? '-' : `${value}%`}</span>
      <small>사용률</small>
    </div>
  );
}
