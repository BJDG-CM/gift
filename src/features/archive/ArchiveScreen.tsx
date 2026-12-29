import { useState } from 'preact/hooks';
import { navigate } from '../../app/router';
import { useStore } from '../../data/store';
import { Empty, Group, Row, Segmented } from '../../ui/controls';
import { GiftRow } from '../../ui/gift';
import { Page } from '../../ui/page';

type Tab = 'used' | 'expired';
let savedTab: Tab = 'used';

export function ArchiveScreen() {
  const items = useStore(state => state.items);
  const [tab, setTab] = useState(savedTab);
  const trashed = items.filter(item => item.deletedAt).length;
  const list = items.filter(item => item.status === tab && !item.deletedAt)
    .sort((a, b) => (tab === 'used' ? (b.usedAt ?? 0) - (a.usedAt ?? 0) : b.expiry.localeCompare(a.expiry)));
  return (
    <Page title="보관함" large tabbar>
      <Group>
        <Row icon="chart" tone="blue" title="리포트" onClick={() => navigate('report')} />
        <Row icon="trash" title="휴지통" value={trashed || ''} onClick={() => navigate('trash')} />
      </Group>
      <section class="section">
        <Segmented label="보관함 분류" value={tab} onChange={value => { savedTab = value; setTab(value); }} options={[{ value: 'used', label: '사용 완료' }, { value: 'expired', label: '만료' }]} />
      </section>
      {list.length
        ? <Group>{list.map(item => <GiftRow key={item.id} item={item} onOpen={() => navigate(`item/${item.id}`)} />)}</Group>
        : tab === 'used'
          ? <Empty icon="archive" title="비어 있어요"><p>사용한 기프티콘이 여기에 모여요.</p></Empty>
          : <Empty icon="checkCircle" title="놓친 게 없어요"><p>기간이 지난 기프티콘이 여기에 모여요.</p></Empty>}
    </Page>
  );
}
