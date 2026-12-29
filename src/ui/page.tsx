import { createContext, type ComponentChildren } from 'preact';
import { useContext, useEffect, useRef, useState } from 'preact/hooks';
import { back } from '../app/router';
import { Icon } from './icons';

/** False for screens that are covered by another one. */
export const IsTopLayer = createContext(true);

/* ---------------- hardware back ---------------- */

const backHandlers: (() => void)[] = [];

/** While active, the back button calls `handler` instead of leaving. */
export function useBackHandler(handler: () => void, active: boolean): void {
  const isTop = useContext(IsTopLayer);
  const latest = useRef(handler);
  latest.current = handler;
  useEffect(() => {
    if (!active || !isTop) return undefined;
    const entry = () => latest.current();
    backHandlers.push(entry);
    return () => { backHandlers.splice(backHandlers.indexOf(entry), 1); };
  }, [active, isTop]);
}

export function runBackHandler(): boolean {
  const handler = backHandlers.at(-1);
  handler?.();
  return handler !== undefined;
}

/* ---------------- page ---------------- */

interface PageProps {
  title: string;
  /** Shows the title large above the content until it scrolls away. */
  large?: boolean;
  tabbar?: boolean;
  leading?: ComponentChildren;
  actions?: ComponentChildren;
  children: ComponentChildren;
}

export function Page({ title, large = false, tabbar = false, leading, actions, children }: PageProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const [top, setTop] = useState<'rest' | 'moved' | 'past'>('rest');
  const onScroll = () => {
    const offset = scroller.current?.scrollTop ?? 0;
    setTop(offset > 40 ? 'past' : offset > 4 ? 'moved' : 'rest');
  };
  return (
    <section class={`page ${tabbar ? 'has-tabbar' : ''}`} aria-label={title}>
      <header class={`bar ${(large ? top === 'past' : top !== 'rest') ? 'scrolled' : ''}`}>
        <div class="bar-side">{leading}</div>
        <div class={`bar-title ${large && top !== 'past' ? 'hidden' : ''}`} aria-hidden={large}>{title}</div>
        <div class="bar-side end">{actions}</div>
      </header>
      <div class="scroll" ref={scroller} onScroll={onScroll}>
        {large && <h1 class="large-title">{title}</h1>}
        {children}
      </div>
    </section>
  );
}

export function BackButton({ onClick = back }: { onClick?: () => void }) {
  return <button class="icon-btn" aria-label="뒤로" onClick={() => onClick()}><Icon name="back" size={25} stroke={2.2} /></button>;
}
