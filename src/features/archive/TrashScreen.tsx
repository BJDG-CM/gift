import { emptyTrash } from './trash';
import { purge, restoreDeleted, useStore } from '../../data/store';
import { Empty, Group } from '../../ui/controls';
import { Mono } from '../../ui/gift';
import { Icon } from '../../ui/icons';
import { confirmDialog, openMenu, toast } from '../../ui/overlay';
import { BackButton, Page } from '../../ui/page';

const DAY_MS = 86_400_000;

export function TrashScreen() {
  const items = useStore(state => state.items);
  const trashDays = useStore(state => state.settings.trashDays);
  const list = items.filter(item => item.deletedAt).sort((a, b) => b.deletedAt! - a.deletedAt!);
  return (
    <Page title="휴지통" large leading={<BackButton />} actions={list.length > 0 && <button class="bar-btn" onClick={() => void emptyTrash(list)}>비우기</button>}>
      {list.length === 0 ? (
        <Empty icon="trash" title="비어 있어요"><p>삭제한 기프티콘을 {trashDays}일 동안 보관해요.</p></Empty>
      ) : (
        <Group note={`삭제하고 ${trashDays}일이 지나면 완전히 지워져요.`}>
          {list.map(item => (
            <div key={item.id} class="row gift faded">
              <Mono item={item} size={46} />
              <span class="row-main">
                <span class="gift-name" style={{ display: 'block' }}>{item.name}</span>
                <span class="gift-sub num" style={{ display: 'block' }}>{Math.max(1, Math.ceil(trashDays - (Date.now() - item.deletedAt!) / DAY_MS))}일 뒤 삭제</span>
              </span>
              <button class="icon-btn row-delete" aria-label={`${item.name} 메뉴`} onClick={event => openMenu(event.currentTarget, [
                { label: '복원', icon: 'undo', onSelect: async () => { await restoreDeleted([item.id]); toast('복원했어요'); } },
                { label: '완전히 삭제', icon: 'trash', danger: true, onSelect: async () => {
                  if (await confirmDialog({ title: '완전히 삭제할까요?', message: '사진과 정보를 되돌릴 수 없어요.', confirmLabel: '삭제', danger: true })) await purge([item.id]);
                } }
              ])}><Icon name="more" /></button>
            </div>
          ))}
        </Group>
      )}
    </Page>
  );
}
