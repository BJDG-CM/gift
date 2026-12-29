import { useState } from 'preact/hooks';
import { FALLBACK_CATEGORY } from '../../core/model';
import { removeCategory, renameCategory, updateSettings, useStore } from '../../data/store';
import { Group, Row } from '../../ui/controls';
import { Icon } from '../../ui/icons';
import { Sheet, confirmDialog, openMenu, openOverlay } from '../../ui/overlay';
import { BackButton, Page } from '../../ui/page';

function NameSheet({ title, initial = '', taken, onSave, close }: { title: string; initial?: string; taken: string[]; onSave: (name: string) => Promise<void>; close: () => void }) {
  const [value, setValue] = useState(initial);
  const name = value.trim();
  const duplicate = name !== initial && taken.includes(name);
  return (
    <Sheet title={title} close={close} footer={<button class="btn primary" disabled={!name || duplicate} onClick={async () => { if (name !== initial) await onSave(name); close(); }}>저장</button>}>
      <input class="input" aria-label="카테고리 이름" value={value} maxLength={20} placeholder="이름" onInput={event => setValue(event.currentTarget.value)} />
      <p class="section-note red" role="status">{duplicate ? '이미 있는 이름이에요.' : ' '}</p>
    </Sheet>
  );
}

export function CategoriesScreen() {
  const categories = useStore(state => state.settings.categories);
  const items = useStore(state => state.items);
  const own = categories.filter(category => category !== FALLBACK_CATEGORY);
  const count = (category: string) => items.filter(item => !item.deletedAt && item.category === category).length;
  const store = (list: string[]) => updateSettings({ categories: [...list, FALLBACK_CATEGORY] });

  const move = (from: number, to: number) => {
    const list = own.slice();
    list.splice(to, 0, ...list.splice(from, 1));
    void store(list);
  };
  const add = () => openOverlay(close => <NameSheet title="새 카테고리" taken={categories} close={close} onSave={name => store([...own, name])} />);
  const openActions = (event: MouseEvent, category: string, index: number) => openMenu(event.currentTarget, [
    { label: '이름 변경', icon: 'pencil', onSelect: () => openOverlay(close => <NameSheet title="이름 변경" initial={category} taken={categories} close={close} onSave={name => renameCategory(category, name)} />) },
    index > 0 && { label: '위로 이동', onSelect: () => move(index, index - 1) },
    index < own.length - 1 && { label: '아래로 이동', onSelect: () => move(index, index + 1) },
    null,
    { label: '삭제', icon: 'trash', danger: true, onSelect: async () => {
      const used = count(category);
      if (!used || await confirmDialog({ title: `‘${category}’를 삭제할까요?`, message: `기프티콘 ${used}개는 ‘${FALLBACK_CATEGORY}’로 옮겨요.`, confirmLabel: '삭제', danger: true })) await removeCategory(category);
    } }
  ]);

  return (
    <Page title="카테고리" large leading={<BackButton />} actions={<button class="icon-btn" aria-label="카테고리 추가" onClick={add}><Icon name="plus" size={26} /></button>}>
      <Group>
        {own.map((category, index) => <Row key={category} title={category} value={count(category) || ''} onClick={event => openActions(event, category, index)} />)}
        <Row title={FALLBACK_CATEGORY} value={count(FALLBACK_CATEGORY) || ''} />
      </Group>
    </Page>
  );
}
