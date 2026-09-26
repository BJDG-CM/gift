import { useMemo } from 'preact/hooks';
import { Screen, TopBar, useScrolled } from '../ui/kit.jsx';
import { Icon } from '../ui/icons.jsx';
import { compactWon, won } from '../ui/gift.jsx';
import { navigate } from '../ui/router.js';
import { RateRing } from './Archive.jsx';
import { useStore } from '../data/store.js';
import { computeStats } from '../lib/stats.mjs';
import { brandStyle } from '../lib/brands.mjs';

function insight(stats, notify) {
  if (stats.urgency.urgent > 0) return { icon: 'alert', tone: 'danger', text: `3일 안에 만료되는 기프티콘이 ${stats.urgency.urgent}개 있어요. 이번 주에 먼저 사용해 보세요.`, route: 'soon' };
  if (stats.expiredCount > 0 && !notify.leadDays.includes(30)) return { icon: 'bell', tone: 'warn', text: `만료로 놓친 기프티콘이 ${stats.expiredCount}개 있어요. 한 달 전 알림을 켜 두면 여유 있게 쓸 수 있어요.`, route: 'settings/notifications' };
  if (stats.usageRate != null && stats.usageRate >= 0.9) return { icon: 'sparkle', tone: 'accent', text: '받은 기프티콘의 90% 이상을 제때 썼어요. 정말 알뜰하시네요!' };
  if (stats.activeCount > 0 && stats.activeValue === 0) return { icon: 'coins', tone: 'accent', text: '기프티콘에 가격을 입력하면 절약한 금액과 남은 가치를 더 정확히 보여드려요.' };
  return null;
}

export function ReportScreen() {
  const items = useStore(state => state.items);
  const notify = useStore(state => state.settings.notify);
  const [scrollRef, scrolled] = useScrolled(40);
  const stats = useMemo(() => computeStats(items), [items]);
  const tip = insight(stats, notify);
  const maxMonth = Math.max(1, ...stats.monthly.map(entry => entry.value));
  const hasMonthlyValue = stats.monthly.some(entry => entry.value > 0);
  const maxMonthCount = Math.max(1, ...stats.monthly.map(entry => entry.count));
  const maxCategory = Math.max(1, ...stats.categories.map(entry => entry.count));
  const rate = stats.usageRate == null ? null : Math.round(stats.usageRate * 100);

  return (
    <Screen class="report">
      <TopBar title="리포트" showTitle={scrolled} scrolled={scrolled} />
      <div class="scroll" ref={scrollRef}>
        <div class="page-head">
          <div class="eyebrow">나의 기프티콘 리포트</div>
          {stats.savedValue > 0 ? (
            <h1>지금까지 <span class="accent-text num">{compactWon(stats.savedValue)}</span>을<br />알뜰하게 썼어요</h1>
          ) : stats.usedCount > 0 ? (
            <h1>지금까지 기프티콘 <span class="accent-text num">{stats.usedCount}개</span>를<br />알뜰하게 썼어요</h1>
          ) : (
            <h1>아직 사용한<br />기프티콘이 없어요</h1>
          )}
        </div>

        {tip && (
          <div class="inset">
            <button class={`notice ${tip.tone}`} onClick={() => tip.route && navigate(tip.route)} style={{ width: '100%', textAlign: 'left' }}>
              <Icon name={tip.icon} size={19} class="n-icon" />
              <span class="n-body">{tip.text}</span>
              {tip.route && <Icon name="chevron" size={18} class="n-icon" />}
            </button>
          </div>
        )}

        <div class="stat-grid">
          <div class="stat-tile card">
            <span class="st-label">사용 가능</span>
            <span class="st-value num">{stats.activeCount}<small>개</small></span>
            <span class="st-sub num">{stats.activeValue ? won(stats.activeValue) : '금액 미입력'}</span>
          </div>
          <div class="stat-tile card">
            <span class="st-label">사용 완료</span>
            <span class="st-value num">{stats.usedCount}<small>개</small></span>
            <span class="st-sub num">{stats.savedValue ? won(stats.savedValue) : '-'}</span>
          </div>
          <div class="stat-tile card">
            <span class="st-label">놓친 기프티콘</span>
            <span class="st-value num danger">{stats.expiredCount}<small>개</small></span>
            <span class="st-sub num">{stats.wastedValue ? won(stats.wastedValue) : '-'}</span>
          </div>
          <div class="stat-tile card ring-tile">
            <RateRing value={rate} size={72} />
          </div>
        </div>

        <div class="section-head"><h2>월별 사용</h2><span class="more">최근 6개월</span></div>
        <div class="card inset chart-card">
          <div class="bars">
            {stats.monthly.map(entry => {
              const ratio = hasMonthlyValue ? entry.value / maxMonth : entry.count / maxMonthCount;
              const [, monthNumber] = entry.key.split('-');
              return (
                <div key={entry.key} class="bar-col">
                  <span class="bar-val num">{hasMonthlyValue ? (entry.value ? compactWon(entry.value).replace('원', '') : '') : entry.count || ''}</span>
                  <div class="bar-track"><i style={{ height: `${Math.max(ratio * 100, entry.value || entry.count ? 6 : 0)}%` }} /></div>
                  <span class="bar-label num">{Number(monthNumber)}월</span>
                </div>
              );
            })}
          </div>
          <p class="chart-note">{hasMonthlyValue ? '사용한 기프티콘의 금액 기준이에요.' : '사용한 기프티콘 개수 기준이에요.'}</p>
        </div>

        {stats.categories.length > 0 && (
          <>
            <div class="section-head"><h2>카테고리별 보유</h2></div>
            <div class="card inset category-card">
              {stats.categories.map(entry => (
                <div key={entry.category} class="cat-row">
                  <span class="cat-name">{entry.category}</span>
                  <div class="cat-bar"><i style={{ width: `${(entry.count / maxCategory) * 100}%` }} /></div>
                  <span class="cat-count num">{entry.count}</span>
                </div>
              ))}
            </div>
          </>
        )}

        {stats.brands.length > 0 && (
          <>
            <div class="section-head"><h2>자주 받은 브랜드</h2></div>
            <div class="brand-podium inset">
              {stats.brands.map((entry, index) => {
                const style = brandStyle(entry.name);
                return (
                  <div key={entry.name} class="podium-item card">
                    <span class="podium-rank num">{index + 1}</span>
                    <span class="podium-mono" style={{ background: style.color, color: style.ink }}>{style.mono}</span>
                    <span class="podium-name">{entry.name}</span>
                    <span class="podium-count num">{entry.count}개</span>
                  </div>
                );
              })}
            </div>
          </>
        )}
        <div class="scroll-end" />
      </div>
    </Screen>
  );
}
