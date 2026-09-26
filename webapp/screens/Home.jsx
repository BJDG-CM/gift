import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Screen, TopBar, useScrolled } from '../ui/kit.jsx';
import { Icon } from '../ui/icons.jsx';
import { EmptyArt, GiftGridCard, GiftRow, WalletCard, compactWon, won } from '../ui/gift.jsx';
import { navigate } from '../ui/router.js';
import { confirmDialog, openMenu, undoToast, useBackHandler } from '../ui/overlay.jsx';
import { setStatus, softDelete, updateSettings, useStore } from '../data/store.js';
import { daysLeft } from '../lib/dates.mjs';
import { computeStats } from '../lib/stats.mjs';
import { remainingValue } from '../lib/model.mjs';
import { success, tap, warn } from '../native/platform.js';

const SORTS = [
  { value: 'expiry', label: '만료 임박순', icon: 'clock' },
  { value: 'recent', label: '최근 등록순', icon: 'sparkle' },
  { value: 'name', label: '이름순', icon: 'list' },
  { value: 'value', label: '금액 높은순', icon: 'coins' }
];

let savedFilter = 'all';
let savedQuery = '';

function sortItems(list, sort) {
  const copy = list.slice();
  if (sort === 'recent') return copy.sort((a, b) => b.createdAt - a.createdAt);
  if (sort === 'name') return copy.sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  if (sort === 'value') return copy.sort((a, b) => remainingValue(b) - remainingValue(a) || a.expiry.localeCompare(b.expiry));
  return copy.sort((a, b) => a.expiry.localeCompare(b.expiry) || Number(b.favorite) - Number(a.favorite));
}

function matches(item, query) {
  if (!query) return true;
  const text = [item.name, item.brand, item.category, item.memo, item.from, item.barcode?.value].join(' ').toLocaleLowerCase('ko');
  return query.toLocaleLowerCase('ko').split(/\s+/).every(term => text.includes(term));
}

function HeroCard({ stats, onReport }) {
  const total = stats.activeCount || 1;
  const segments = [
    { key: 'urgent', label: '3일 이내', count: stats.urgency.urgent },
    { key: 'soon', label: '2주 이내', count: stats.urgency.soon },
    { key: 'ok', label: '여유', count: stats.urgency.ok }
  ];
  return (
    <div class="hero-card">
      <div class="hero-glow" aria-hidden="true" />
      <div class="hero-top">
        <span class="hero-label">사용 가능한 기프티콘</span>
        <button class="hero-link" onClick={onReport}>
          리포트 <Icon name="chevron" size={15} stroke={2.4} />
        </button>
      </div>
      <div class="hero-figure">
        <span class="num">{stats.activeCount}</span><small>개</small>
      </div>
      <div class="hero-value">
        {stats.activeValue > 0 ? <>총 <b class="num">{won(stats.activeValue)}</b> 상당</> : '금액을 입력하면 총 가치를 계산해 드려요'}
      </div>
      <div class="hero-bar" role="img" aria-label={segments.map(segment => `${segment.label} ${segment.count}개`).join(', ')}>
        {segments.map(segment => segment.count > 0 && (
          <i key={segment.key} class={segment.key} style={{ flexGrow: segment.count / total }} />
        ))}
        {stats.activeCount === 0 && <i class="none" style={{ flexGrow: 1 }} />}
      </div>
      <div class="hero-legend">
        {segments.map(segment => (
          <span key={segment.key}><i class={segment.key} />{segment.label} <b class="num">{segment.count}</b></span>
        ))}
      </div>
    </div>
  );
}

export function HomeScreen() {
  const items = useStore(state => state.items);
  const settings = useStore(state => state.settings);
  const [filter, setFilter] = useState(savedFilter);
  const [query, setQuery] = useState(savedQuery);
  const [searching, setSearching] = useState(Boolean(savedQuery));
  const [selected, setSelected] = useState(null);
  const [scrollRef, scrolled] = useScrolled(24);
  const searchRef = useRef(null);

  useEffect(() => { savedFilter = filter; }, [filter]);
  useEffect(() => { savedQuery = query; }, [query]);
  useEffect(() => { if (searching) searchRef.current?.focus(); }, [searching]);

  const active = useMemo(() => items.filter(item => item.status === 'active' && !item.deletedAt), [items]);
  const stats = useMemo(() => computeStats(items), [items]);
  const soon = useMemo(() => active.filter(item => daysLeft(item.expiry) <= 14).sort((a, b) => a.expiry.localeCompare(b.expiry)).slice(0, 10), [active]);

  const filters = useMemo(() => {
    const counts = new Map();
    for (const item of active) counts.set(item.category, (counts.get(item.category) || 0) + 1);
    const list = [{ key: 'all', label: '전체', count: active.length }];
    const favorites = active.filter(item => item.favorite).length;
    if (favorites) list.push({ key: 'fav', label: '즐겨찾기', count: favorites, icon: 'star' });
    const amounts = active.filter(item => item.kind === 'amount').length;
    if (amounts) list.push({ key: 'amount', label: '금액권', count: amounts });
    for (const category of settings.categories) {
      if (counts.get(category)) list.push({ key: `c:${category}`, label: category, count: counts.get(category) });
    }
    for (const [category, count] of counts) {
      if (!settings.categories.includes(category)) list.push({ key: `c:${category}`, label: category, count });
    }
    return list;
  }, [active, settings.categories]);

  useEffect(() => {
    if (!filters.some(entry => entry.key === filter)) setFilter('all');
  }, [filters, filter]);

  const visible = useMemo(() => {
    const filtered = active.filter(item => {
      if (filter === 'fav' && !item.favorite) return false;
      if (filter === 'amount' && item.kind !== 'amount') return false;
      if (filter.startsWith('c:') && item.category !== filter.slice(2)) return false;
      return matches(item, query.trim());
    });
    return sortItems(filtered, settings.sort);
  }, [active, filter, query, settings.sort]);

  const selecting = selected !== null;
  useBackHandler(() => {
    if (selecting) { setSelected(null); return true; }
    if (searching) { setSearching(false); setQuery(''); return true; }
    return false;
  }, selecting || searching);

  const toggle = id => {
    tap();
    setSelected(current => {
      const next = new Set(current || []);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };
  const startSelect = id => { warn(); setSelected(new Set([id])); };
  const open = item => (selecting ? toggle(item.id) : navigate(`item/${item.id}`));

  const markUsed = async () => {
    const ids = [...selected];
    const undo = await setStatus(ids, 'used');
    success();
    setSelected(null);
    undoToast(`${ids.length}개를 사용 완료로 옮겼어요`, undo);
  };
  const remove = async () => {
    const ids = [...selected];
    const ok = await confirmDialog({ title: `${ids.length}개를 삭제할까요?`, message: '휴지통으로 이동하며 30일 안에 복원할 수 있어요.', confirmLabel: '삭제', danger: true, icon: 'trash' });
    if (!ok) return;
    const undo = await softDelete(ids);
    setSelected(null);
    undoToast(`${ids.length}개를 휴지통으로 옮겼어요`, undo);
  };

  const openSort = () => openMenu({
    title: '정렬',
    items: SORTS.map(option => ({ label: option.label, icon: option.icon, active: settings.sort === option.value, onSelect: () => updateSettings({ sort: option.value }) }))
  });

  const openMore = () => openMenu({
    items: [
      { label: settings.viewMode === 'grid' ? '목록으로 보기' : '카드로 보기', icon: settings.viewMode === 'grid' ? 'list' : 'grid', onSelect: () => updateSettings({ viewMode: settings.viewMode === 'grid' ? 'list' : 'grid' }) },
      { label: '정렬 방식', sub: SORTS.find(option => option.value === settings.sort)?.label, icon: 'sort', onSelect: openSort },
      active.length > 0 && { label: '여러 개 선택', icon: 'select', onSelect: () => setSelected(new Set()) },
      { label: '만료 임박 모아보기', icon: 'clock', onSelect: () => navigate('soon') }
    ]
  });

  const header = selecting ? (
    <TopBar
      left={<button class="text-btn muted" onClick={() => setSelected(null)}>취소</button>}
      title={selected.size ? `${selected.size}개 선택` : '항목 선택'}
      actions={<button class="text-btn" onClick={() => setSelected(selected.size === visible.length ? new Set() : new Set(visible.map(item => item.id)))}>{selected.size === visible.length && visible.length ? '선택 해제' : '전체 선택'}</button>}
      scrolled={scrolled}
    />
  ) : searching ? (
    <header class="topbar search-bar is-scrolled">
      <div class="search grow">
        <Icon name="search" size={19} />
        <input
          ref={searchRef}
          type="search"
          placeholder="상품명, 브랜드, 메모, 바코드"
          value={query}
          onInput={event => setQuery(event.currentTarget.value)}
          enterkeyhint="search"
        />
        {query && <button class="icon-btn sm" aria-label="지우기" onClick={() => { setQuery(''); searchRef.current?.focus(); }}><Icon name="close" size={18} /></button>}
      </div>
      <button class="text-btn muted" onClick={() => { setSearching(false); setQuery(''); }}>닫기</button>
    </header>
  ) : (
    <header class={`topbar home-topbar ${scrolled ? 'is-scrolled' : ''}`}>
      <div class="home-title">
        <span class="home-logo" aria-hidden="true"><Icon name="ticket" size={18} stroke={2.2} /></span>
        기프티콘
      </div>
      <div class="topbar-side end">
        <button class="icon-btn" aria-label="검색" onClick={() => setSearching(true)}><Icon name="search" size={23} /></button>
        <button class="icon-btn" aria-label="더 보기" onClick={openMore}><Icon name="more" size={24} /></button>
      </div>
    </header>
  );

  const showExtras = !searching && !selecting;

  return (
    <Screen tabbar={!selecting} class="home">
      {header}
      <div class="scroll" ref={scrollRef}>
        {active.length === 0 && !searching ? (
          <div class="empty home-empty enter-rise">
            <EmptyArt />
            <h3>첫 기프티콘을 담아볼까요?</h3>
            <p>받은 기프티콘 사진만 고르면 상품명과 유효기간, 바코드까지 알아서 채워드려요.</p>
            <div class="actions">
              <button class="btn btn-primary btn-block" onClick={() => navigate('add?start=gallery')}><Icon name="images" size={20} />갤러리에서 가져오기</button>
              <button class="btn btn-soft btn-block" onClick={() => navigate('add?start=manual')}>직접 입력하기</button>
            </div>
            <div class="share-tip">
              <Icon name="share" size={16} />
              <span>카카오톡 이미지 → <b>공유</b> → <b>기프티콘 관리</b>로도 바로 저장돼요</span>
            </div>
          </div>
        ) : (
          <>
            {showExtras && (
              <div class="home-hero-wrap">
                <HeroCard stats={stats} onReport={() => navigate('report')} />
              </div>
            )}

            {showExtras && soon.length > 0 && (
              <section class="soon-section">
                <div class="section-head">
                  <h2>곧 만료돼요</h2>
                  <button class="more" onClick={() => navigate('soon')}>모두 보기<Icon name="chevron" size={16} /></button>
                </div>
                <div class="carousel">
                  {soon.map(item => <WalletCard key={item.id} item={item} onOpen={() => navigate(`item/${item.id}`)} />)}
                </div>
              </section>
            )}

            <div class={`filter-bar ${scrolled ? 'stuck' : ''}`}>
              <div class="chip-row">
                {filters.map(entry => (
                  <button key={entry.key} class={`chip ${filter === entry.key ? 'active' : ''}`} onClick={() => { tap(); setFilter(entry.key); }}>
                    {entry.icon && <Icon name={entry.icon} size={14} stroke={0} fill="currentColor" />}
                    {entry.label}<span class="count num">{entry.count}</span>
                  </button>
                ))}
              </div>
              {!searching && (
                <button class="sort-btn" onClick={openSort} aria-label="정렬 방식 변경">
                  <Icon name="sort" size={16} />{SORTS.find(option => option.value === settings.sort)?.label}
                </button>
              )}
            </div>

            {visible.length === 0 ? (
              <div class="empty">
                <EmptyArt variant="search" size={120} />
                <h3>{query ? '검색 결과가 없어요' : '조건에 맞는 기프티콘이 없어요'}</h3>
                <p>{query ? '다른 검색어로 찾아보세요.' : '다른 필터를 선택해 보세요.'}</p>
              </div>
            ) : settings.viewMode === 'grid' ? (
              <div class="gift-grid stagger">
                {visible.map(item => (
                  <GiftGridCard key={item.id} item={item} selecting={selecting} selected={selected?.has(item.id)} onOpen={() => open(item)} onLongPress={() => !selecting && startSelect(item.id)} />
                ))}
              </div>
            ) : (
              <div class="gift-list stagger">
                {visible.map(item => (
                  <GiftRow key={item.id} item={item} selecting={selecting} selected={selected?.has(item.id)} onOpen={() => open(item)} onLongPress={() => !selecting && startSelect(item.id)} />
                ))}
              </div>
            )}
            {showExtras && stats.activeValue > 0 && visible.length > 3 && (
              <p class="list-foot">사용 가능한 기프티콘 {active.length}개 · {compactWon(stats.activeValue)}</p>
            )}
          </>
        )}
        <div class="scroll-end" />
      </div>

      {selecting && (
        <div class="selection-bar">
          <button class="btn btn-soft" disabled={!selected.size} onClick={remove}><Icon name="trash" size={19} />삭제</button>
          <button class="btn btn-dark" disabled={!selected.size} onClick={markUsed}><Icon name="check" size={19} stroke={2.4} />사용 완료</button>
        </div>
      )}
    </Screen>
  );
}
