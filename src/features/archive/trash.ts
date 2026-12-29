import type { Gift } from '../../core/model';
import { purge } from '../../data/store';
import { confirmDialog } from '../../ui/overlay';

export async function emptyTrash(list: Gift[]): Promise<void> {
  if (await confirmDialog({ title: '휴지통을 비울까요?', message: `${list.length}개를 되돌릴 수 없어요.`, confirmLabel: '비우기', danger: true })) await purge(list.map(item => item.id));
}
