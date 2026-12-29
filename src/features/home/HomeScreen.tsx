import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { navigate } from '../../app/router';
import { daysLeft } from '../../core/dates';
import { isUsable, remainingValue, type Gift, type SortKey } from '../../core/model';
import { setStatus, softDelete, updateSettings, useStore } from '../../data/store';
import { success, tap, warn } from '../../platform/native';
import { Empty } from '../../ui/controls';
import { GiftRow, GiftTile, PassStrip, won } from '../../ui/gift';
import { Icon } from '../../ui/icons';
import { Logo } from '../../ui/logo';
import { openMenu, undoToast } from '../../ui/overlay';
import { Page, useBackHandler } from '../../ui/page';

const SORTS: Record<SortKey, string> = { expiry: '만료 임박순', recent: '최근 추가순', name: '이름순', value: '금액 높은순' };
const SOON_DAYS = 14;
const STACK_LIMIT = 5;

const compare: Record<SortKey, (a: Gift, b: Gift) => number> = {
  expiry: (a, b) => a.expiry.localeCompare(b.expiry),
  recent: (a, b) => b.createdAt - a.createdAt,
  name: (a, b) => a.name.localeCompare(b.name, 'ko'),
  value: (a, b) => remainingValue(b) - remainingValue(a)
};

function matches(item: Gift, query: string): boolean {
  const text = [item.name, item.brand, item.category, item.memo, item.from, item.barcode?.value].join(' ').toLowerCase();
  return query.toLowerCase().split(/\s+/).every(term => text.includes(term));
}

// Survives switching tabs, resets with the app.
let savedFilter = '';

export function HomeScreen() {
  const items = useStore(state => state.items);
  const sort = useStore(state => state.settings.sort);
  const viewMode = useStore(state => state.settings.viewMode);
  const [filter, setFilter] = useState(savedFilter);
  const [query, setQuery] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const searchInput = useRef<HTMLInputElement>(null);

  const usable = useMemo(() => items.filter(isUsable).sort(compare.expiry), [items]);
  const soon = usable.filter(item => daysLeft(item.expiry) <= SOON_DAYS);
  const total = usable.reduce((sum, item) => sum + remainingValue(item), 0);
  const searching = query !== null;
  const selecting = picked !== null;

  const filters = useMemo(() => {
    const list: { key: string; label: string; test: (item: Gift) => boolean }[] = [];
    if (usable.some(item => item.favorite)) list.push({ key: 'fav', label: '즐겨찾기', test: item => item.favorite });
    if (usable.some(item => item.kind === 'amount')) list.push({ key: 'amount', label: '금액권', test: item => item.kind === 'amount' });
    for (const category of new Set(usable.map(item => item.category))) list.push({ key: `c:${category}`, label: category, test: item => item.category === category });
    return list;
  }, [usable]);
  const activeFilter = filters.find(entry => entry.key === filter);

  const visible = useMemo(() => usable
    .filter(item => (searching ? matches(item, query.trim()) : activeFilter?.test(item) ?? true))
    .sort(compare[sort]), [usable, searching, query, activeFilter, sort]);

  useEffect(() => { if (searching) searchInput.current?.focus(); }, [searching]);
  useBackHandler(() => { setPicked(null); setQuery(null); }, searching || selecting);

  const chooseFilter = (key: string) => { tap(); savedFilter = key; setFilter(key); };
  const toggle = (id: string) => {
    tap();
    setPicked(current => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  };

  const moveUsed = async () => {
    const ids = [...picked!];
    setPicked(null);
    const undo = await setStatus(ids, 'used');
    success();
    undoToast(`${ids.length}개를 사용 완료로 옮겼어요`, undo);
  };
  const remove = async () => {
    const ids = [...picked!];
    setPicked(null);
    undoToast(`${ids.length}개를 삭제했어요`, await softDelete(ids));
  };

  const openMore = (event: MouseEvent) => openMenu(event.currentTarget, [
    { label: '선택', icon: 'checkCircle', onSelect: () => setPicked(new Set()) },
    { label: '리포트', icon: 'chart', onSelect: () => navigate('report') },
    null,
    { label: '목록', checked: viewMode === 'list', icon: 'list', onSelect: () => void updateSettings({ viewMode: 'list' }) },
    { label: '카드', checked: viewMode === 'grid', icon: 'grid', onSelect: () => void updateSettings({ viewMode: 'grid' }) }
  ]);
  const openSort = (event: MouseEvent) => openMenu(event.currentTarget, (Object.keys(SORTS) as SortKey[]).map(key => ({
    label: SORTS[key], checked: sort === key, onSelect: () => void updateSettings({ sort: key })
  })));

  const list = viewMode === 'grid' ? 'grid' : 'list';
  const props = (item: Gift) => ({
    item,
    picked: picked?.has(item.id),
    onOpen: () => (selecting ? toggle(item.id) : navigate(`item/${item.id}`)),
    onLongPress: selecting ? undefined : () => { warn(); setPicked(new Set([item.id])); }
  });
  const gifts = list === 'grid'
    ? <div class="gift-grid">{visible.map(item => <GiftTile key={item.id} {...props(item)} />)}</div>
    : <div class="group">{visible.map(item => <GiftRow key={item.id} {...props(item)} />)}</div>;

  if (selecting) {
    const all = picked.size === visible.length;
    return (
      <>
        <Page
          title={picked.size ? `${picked.size}개 선택됨` : '항목 선택'}
          tabbar
          leading={<button class="bar-btn" onClick={() => setPicked(all ? new Set() : new Set(visible.map(item => item.id)))}>{all ? '선택 해제' : '전체 선택'}</button>}
          actions={<button class="bar-btn strong" onClick={() => setPicked(null)}>완료</button>}
        >
          <section class="section" style={{ marginTop: '12px' }}>{gifts}</section>
        </Page>
        <div class="select-bar">
          <button class="btn danger" disabled={!picked.size} onClick={remove}>삭제</button>
          <button class="btn primary" disabled={!picked.size} onClick={moveUsed}>사용 완료</button>
        </div>
      </>
    );
  }

  if (searching) {
    return (
      <Page title="검색" tabbar large leading={null} actions={<button class="bar-btn" onClick={() => setQuery(null)}>취소</button>}>
        <label class="search">
          <Icon name="search" size={19} />
          <input ref={searchInput} type="search" enterkeyhint="search" aria-label="기프티콘 검색" placeholder="이름, 브랜드, 메모, 바코드" value={query} onInput={event => setQuery(event.currentTarget.value)} />
          {query && <button class="icon-btn" aria-label="지우기" onClick={() => { setQuery(''); searchInput.current?.focus(); }}><Icon name="close" size={18} /></button>}
        </label>
        {visible.length ? <section class="section">{gifts}</section> : <Empty icon="search" title="결과 없음"><p>‘{query}’에 맞는 기프티콘이 없어요.</p></Empty>}
      </Page>
    );
  }

  return (
    <Page
      title="기프티콘"
      large
      tabbar
      actions={usable.length > 0 && <>
        <button class="icon-btn" aria-label="검색" onClick={() => setQuery('')}><Icon name="search" /></button>
        <button class="icon-btn" aria-label="더 보기" onClick={openMore}><Icon name="more" /></button>
      </>}
    >
      {usable.length === 0 ? (
        <div class="empty">
          <Logo size={88} />
          <h2>첫 기프티콘을 추가해 보세요</h2>
          <p>사진을 고르면 이름과 유효기간, 바코드를 자동으로 읽어요. 카카오톡에서 이미지를 공유해도 돼요.</p>
          <button class="btn primary" onClick={() => navigate('add')}>기프티콘 추가</button>
        </div>
      ) : (
        <>
          <p class="subtitle num">{usable.length}개{total > 0 && ` · ${won(total)}`}</p>

          {soon.length > 0 && (
            <section class="section">
              <h2 class="section-title">곧 만료{soon.length > STACK_LIMIT && <button onClick={() => navigate('soon')}>{soon.length}개 모두 보기</button>}</h2>
              <div class="pass-stack">
                {soon.slice(0, STACK_LIMIT).map(item => <PassStrip key={item.id} item={item} onOpen={() => navigate(`item/${item.id}`)} />)}
              </div>
            </section>
          )}

          <section class="section">
            <h2 class="section-title">전체<button onClick={openSort}>{SORTS[sort]}</button></h2>
            {filters.length > 1 && (
              <div class="chips scrolling" role="group" aria-label="분류">
                <button class={`chip ${activeFilter ? '' : 'on'}`} aria-pressed={!activeFilter} onClick={() => chooseFilter('')}>전체</button>
                {filters.map(entry => (
                  <button key={entry.key} class={`chip ${entry === activeFilter ? 'on' : ''}`} aria-pressed={entry === activeFilter} onClick={() => chooseFilter(entry.key)}>{entry.label}</button>
                ))}
              </div>
            )}
            {gifts}
          </section>
        </>
      )}
    </Page>
  );
}
