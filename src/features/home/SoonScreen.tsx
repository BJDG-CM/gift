import { navigate } from '../../app/router';
import { daysLeft } from '../../core/dates';
import { isUsable } from '../../core/model';
import { useStore } from '../../data/store';
import { Empty, Group } from '../../ui/controls';
import { GiftRow } from '../../ui/gift';
import { BackButton, Page } from '../../ui/page';

const GROUPS: [label: string, from: number, to: number][] = [
  ['오늘까지', 0, 0], ['내일까지', 1, 1], ['일주일 안에', 2, 7], ['2주 안에', 8, 14], ['한 달 안에', 15, 31]
];

export function SoonScreen() {
  const items = useStore(state => state.items);
  const usable = items.filter(isUsable).sort((a, b) => a.expiry.localeCompare(b.expiry));
  const groups = GROUPS.map(([label, from, to]) => ({
    label,
    items: usable.filter(item => { const left = daysLeft(item.expiry); return left >= from && left <= to; })
  })).filter(group => group.items.length);
  return (
    <Page title="곧 만료" large leading={<BackButton />}>
      {groups.length === 0 && <Empty icon="checkCircle" title="여유로워요"><p>한 달 안에 만료되는 기프티콘이 없어요.</p></Empty>}
      {groups.map(group => (
        <Group key={group.label} label={group.label}>
          {group.items.map(item => <GiftRow key={item.id} item={item} onOpen={() => navigate(`item/${item.id}`)} />)}
        </Group>
      ))}
    </Page>
  );
}
