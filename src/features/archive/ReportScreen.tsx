import { useMemo, useState } from 'preact/hooks';
import { brandStyle } from '../../core/brands';
import { computeStats, type MonthStat } from '../../core/stats';
import { useStore } from '../../data/store';
import { selection } from '../../platform/native';
import { Empty, Group, InfoRow, Row } from '../../ui/controls';
import { won } from '../../ui/gift';
import { BackButton, Page } from '../../ui/page';

function monthName(key: string): string {
  return `${Number(key.slice(5))}월`;
}

/** One series, so the title names it and only the chosen month is labelled. */
function MonthlyChart({ months }: { months: MonthStat[] }) {
  const byValue = months.some(month => month.value > 0);
  const amount = (month: MonthStat) => (byValue ? month.value : month.count);
  const [selected, setSelected] = useState(months.at(-1)!.key);
  const max = Math.max(1, ...months.map(amount));
  const current = months.find(month => month.key === selected) ?? months.at(-1)!;
  const describe = (month: MonthStat) => (byValue ? won(month.value) : `${month.count}개`);
  return (
    <div class="chart">
      <p class="chart-label">{monthName(current.key)}에 사용</p>
      <p class="chart-value num">{describe(current)}</p>
      <div class="chart-bars" role="group" aria-label="월별 사용">
        {months.map(month => (
          <button key={month.key} class={month === current ? 'on' : ''} aria-pressed={month === current} aria-label={`${monthName(month.key)} ${describe(month)}`} onClick={() => { selection(); setSelected(month.key); }}>
            <span><i style={{ height: `${(amount(month) / max) * 100}%` }} /></span>
            {monthName(month.key)}
          </button>
        ))}
      </div>
    </div>
  );
}

export function ReportScreen() {
  const items = useStore(state => state.items);
  const stats = useMemo(() => computeStats(items), [items]);
  if (!items.some(item => !item.deletedAt)) {
    return <Page title="리포트" large leading={<BackButton />}><Empty icon="chart" title="아직 기록이 없어요"><p>기프티콘을 추가하고 쓰면 여기에 정리돼요.</p></Empty></Page>;
  }
  return (
    <Page title="리포트" large leading={<BackButton />}>
      <Group label="월별 사용" note={stats.savedValue ? undefined : '가격을 입력해 두면 금액으로도 볼 수 있어요.'}><MonthlyChart months={stats.monthly} /></Group>
      <Group label="전체">
        <InfoRow label="사용 가능">{stats.activeCount}개{stats.activeValue > 0 && ` · ${won(stats.activeValue)}`}</InfoRow>
        <InfoRow label="사용 완료">{stats.usedCount}개{stats.savedValue > 0 && ` · ${won(stats.savedValue)}`}</InfoRow>
        <InfoRow label="만료로 놓침">{stats.expiredCount}개{stats.wastedValue > 0 && ` · ${won(stats.wastedValue)}`}</InfoRow>
        {stats.usageRate !== null && <InfoRow label="제때 쓴 비율">{Math.round(stats.usageRate * 100)}%</InfoRow>}
      </Group>
      {stats.brands.length > 0 && (
        <Group label="많이 받은 브랜드">
          {stats.brands.map(({ name, count }) => {
            const style = brandStyle(name);
            return (
              <div key={name} class="row has-tile">
                <span class="mono" style={{ width: '30px', height: '30px', fontSize: style.mono.length > 2 ? '9px' : '13px', background: style.color, color: style.ink }} aria-hidden="true">{style.mono}</span>
                <span class="row-main">{name}</span><span class="row-value num">{count}개</span>
              </div>
            );
          })}
        </Group>
      )}
      {stats.categories.length > 0 && <Group label="남은 기프티콘">{stats.categories.map(entry => <Row key={entry.category} title={entry.category} value={`${entry.count}개`} />)}</Group>}
    </Page>
  );
}
