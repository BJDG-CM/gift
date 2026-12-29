import { useEffect, useState } from 'preact/hooks';

export const TABS = ['', 'calendar', 'archive', 'settings'] as const;
export type Tab = (typeof TABS)[number];

export interface Route {
  path: string;
  parts: string[];
  query: Record<string, string>;
}

export interface Layer {
  key: number;
  route: Route;
  /** Modals rise from the bottom; everything else slides in from the side. */
  modal: boolean;
  leaving: boolean;
}

export interface Navigation {
  tab: Tab;
  layers: Layer[];
}

/** Matches the leave animations in base.css. */
const LEAVE_MS = 340;

let navigation: Navigation = { tab: '', layers: [] };
let nextKey = 1;
const listeners = new Set<(navigation: Navigation) => void>();

function emit(next: Navigation): void {
  navigation = next;
  for (const listener of listeners) listener(navigation);
}

export function parsePath(path: string): Route {
  const [pathname = '', search = ''] = path.replace(/^#?\/*/, '').split('?');
  return { path: pathname, parts: pathname.split('/').filter(Boolean), query: Object.fromEntries(new URLSearchParams(search)) };
}

function isTab(path: string): path is Tab {
  return (TABS as readonly string[]).includes(path);
}

function isModal({ parts }: Route): boolean {
  return parts[0] === 'add' || parts[0] === 'present' || parts[2] === 'edit';
}

function open(): Layer[] {
  return navigation.layers.filter(layer => !layer.leaving);
}

function add(route: Route): void {
  emit({ ...navigation, layers: [...navigation.layers, { key: nextKey++, route, modal: isModal(route), leaving: false }] });
}

/** Closes layers from the top until `depth` are left. */
function closeTo(depth: number): void {
  const doomed = new Set(open().slice(depth).map(layer => layer.key));
  if (!doomed.size) return;
  emit({ ...navigation, layers: navigation.layers.map(layer => (doomed.has(layer.key) ? { ...layer, leaving: true } : layer)) });
  setTimeout(() => emit({ ...navigation, layers: navigation.layers.filter(layer => !doomed.has(layer.key)) }), LEAVE_MS);
}

export function navigate(path: string): void {
  const route = parsePath(path);
  if (isTab(route.path)) {
    selectTab(route.path);
    return;
  }
  if (open().at(-1)?.route.path === route.path) return;
  add(route);
  history.pushState({ depth: open().length }, '', `#/${path}`);
}

export function selectTab(tab: Tab): void {
  const depth = open().length;
  emit({ ...navigation, tab });
  if (depth) {
    closeTo(0);
    history.go(-depth);
  } else {
    history.replaceState({ depth: 0 }, '', `#/${tab}`);
  }
}

/** Returns false when there is nothing left to close. */
export function back(): boolean {
  if (!open().length) return false;
  history.back();
  return true;
}

export function currentTab(): Tab {
  return navigation.tab;
}

window.addEventListener('popstate', event => {
  const state = event.state as { depth?: number } | null;
  if (state && typeof state.depth === 'number') {
    closeTo(state.depth);
    if (state.depth === 0) history.replaceState({ depth: 0 }, '', `#/${navigation.tab}`);
    return;
  }
  // The address was typed or linked rather than opened through navigate().
  openAddress();
});

function openAddress(): void {
  const route = parsePath(location.hash);
  if (isTab(route.path)) {
    closeTo(0);
    emit({ ...navigation, tab: route.path });
  } else {
    add(route);
  }
  history.replaceState({ depth: open().length }, '', location.hash || '#/');
}

export function startRouter(): void {
  const address = location.hash;
  history.replaceState({ depth: 0 }, '', '#/');
  if (parsePath(address).path) navigate(address.replace(/^#\/*/, ''));
}

export function useNavigation(): Navigation {
  const [value, setValue] = useState(navigation);
  useEffect(() => {
    listeners.add(setValue);
    setValue(navigation);
    return () => { listeners.delete(setValue); };
  }, []);
  return value;
}
