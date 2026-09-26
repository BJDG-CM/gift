import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Icon } from './icons.jsx';
import { back, getDirection, switchTab } from './router.js';
import { selection, tap } from '../native/platform.js';

const ENTER_CLASS = { forward: 'enter-push', back: 'enter-pop', fade: 'enter-fade', none: '' };

export function Screen({ children, tabbar = false, class: className = '', style }) {
  const enter = useMemo(() => ENTER_CLASS[getDirection()] || '', []);
  return (
    <section class={`screen ${enter} ${tabbar ? 'has-tabbar' : ''} ${className}`} style={style}>
      {children}
    </section>
  );
}

export function useScrolled(threshold = 8) {
  const ref = useRef(null);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    const onScroll = () => setScrolled(element.scrollTop > threshold);
    element.addEventListener('scroll', onScroll, { passive: true });
    return () => element.removeEventListener('scroll', onScroll);
  }, [threshold]);
  return [ref, scrolled];
}

export function TopBar({ title, showTitle = true, onBack, backIcon = 'back', actions, scrolled = false, transparent = false, left }) {
  return (
    <header class={`topbar ${scrolled ? 'is-scrolled' : ''} ${transparent ? 'is-transparent' : ''}`}>
      <div class="topbar-side">
        {left ?? (onBack !== false && (
          <button class={`icon-btn ${transparent ? 'glass' : ''}`} aria-label="뒤로" onClick={() => (onBack ? onBack() : back())}>
            <Icon name={backIcon} size={24} stroke={2.1} />
          </button>
        ))}
      </div>
      <div class={`topbar-title ${showTitle ? '' : 'is-hidden'}`}>{title}</div>
      <div class="topbar-side end">{actions}</div>
    </header>
  );
}

const TABS = [
  { path: '', label: '홈', icon: 'home' },
  { path: 'calendar', label: '캘린더', icon: 'calendar' },
  { path: 'add', label: '추가', icon: 'plus', add: true },
  { path: 'archive', label: '보관함', icon: 'archive' },
  { path: 'settings', label: '설정', icon: 'settings' }
];

export function TabBar({ active, onAdd }) {
  return (
    <nav class="tabbar" aria-label="주요 메뉴">
      {TABS.map(tab => tab.add ? (
        <button key="add" class="tab-add" aria-label="기프티콘 추가" onClick={() => { tap(); onAdd(); }}>
          <span><Icon name="plus" size={26} stroke={2.4} /></span>
        </button>
      ) : (
        <button
          key={tab.path}
          class={`tab ${active === tab.path ? 'active' : ''}`}
          aria-current={active === tab.path ? 'page' : undefined}
          onClick={() => { selection(); switchTab(tab.path); }}
        >
          <Icon name={tab.icon} size={24} stroke={active === tab.path ? 2.2 : 1.9} />
          <span>{tab.label}</span>
        </button>
      ))}
    </nav>
  );
}

export function Switch({ on, onChange, label, disabled }) {
  return (
    <button
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      class={`switch ${on ? 'on' : ''}`}
      onClick={event => { event.stopPropagation(); selection(); onChange(!on); }}
    />
  );
}

export function Segmented({ options, value, onChange, label }) {
  const index = Math.max(0, options.findIndex(option => option.value === value));
  return (
    <div class="seg" role="radiogroup" aria-label={label}>
      <span class="seg-thumb" style={{ width: `calc((100% - 8px) / ${options.length})`, transform: `translateX(${index * 100}%)` }} />
      {options.map(option => (
        <button
          key={option.value}
          role="radio"
          aria-checked={option.value === value}
          class={`seg-btn ${option.value === value ? 'active' : ''}`}
          onClick={() => { if (option.value !== value) { selection(); onChange(option.value); } }}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function Row({ icon, iconTone, title, sub, value, onClick, chevron = !!onClick, trailing, danger, children }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag class={`row ${icon ? 'has-icon' : ''} ${danger ? 'danger' : ''}`} onClick={onClick}>
      {icon && <span class={`row-icon ${iconTone || ''}`}><Icon name={icon} size={19} /></span>}
      <div class="row-main">
        <div class="row-title">{title}</div>
        {sub && <div class="row-sub">{sub}</div>}
        {children}
      </div>
      {(value != null || trailing || chevron) && (
        <div class="row-trail">
          {value != null && <span>{value}</span>}
          {trailing}
          {chevron && <Icon name="chevron" size={18} class="chev" />}
        </div>
      )}
    </Tag>
  );
}

/** Focuses an input once a sheet has finished sliding in. */
export function useAutoFocus(delay = 320) {
  const ref = useRef(null);
  useEffect(() => {
    const timer = setTimeout(() => ref.current?.focus(), delay);
    return () => clearTimeout(timer);
  }, []);
  return ref;
}

export function Spinner({ size = 22 }) {
  return <span class="spinner" style={{ width: `${size}px`, height: `${size}px` }} />;
}
