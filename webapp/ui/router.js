import { useEffect, useState } from 'preact/hooks';

export const TAB_ROOTS = ['', 'calendar', 'archive', 'settings'];

function currentPath() {
  return location.hash.replace(/^#\/?/, '');
}

export function parsePath(path) {
  const [pathname, search = ''] = path.split('?');
  const parts = pathname.split('/').filter(Boolean);
  const query = Object.fromEntries(new URLSearchParams(search));
  return { path: pathname, parts, query, key: path };
}

const stack = [currentPath()];
let direction = 'none';
let lastReplace = false;
const listeners = new Set();

window.addEventListener('hashchange', () => {
  const next = currentPath();
  const previous = stack[stack.length - 1];
  const prevRoot = parsePath(previous).parts[0] || '';
  const nextRoot = parsePath(next).parts[0] || '';
  const bothTabs = TAB_ROOTS.includes(parsePath(previous).path) && TAB_ROOTS.includes(parsePath(next).path);

  if (lastReplace) {
    stack[stack.length - 1] = next;
    direction = 'fade';
  } else if (stack.length > 1 && stack[stack.length - 2] === next) {
    stack.pop();
    direction = 'back';
  } else {
    stack.push(next);
    direction = bothTabs || (prevRoot === nextRoot && !parsePath(next).parts[1]) ? 'fade' : 'forward';
  }
  if (bothTabs) direction = 'fade';
  lastReplace = false;
  for (const listener of listeners) listener(next);
});

export function navigate(path, { replace = false } = {}) {
  const target = `#/${path.replace(/^[#/]+/, '')}`;
  if (location.hash === target) return;
  if (replace) {
    lastReplace = true;
    location.replace(target);
  } else {
    location.hash = target;
  }
}

/** Switches tabs without growing history: tabs replace each other. */
export function switchTab(path) {
  const current = parsePath(currentPath()).path;
  if (current === path) return;
  if (stack.length > 1 && stack[stack.length - 2] === path) history.back();
  else if (TAB_ROOTS.includes(current) && current !== '') navigate(path, { replace: true });
  else navigate(path);
}

export function canGoBack() {
  return stack.length > 1;
}

export function back(fallback = '') {
  if (stack.length > 1) history.back();
  else navigate(fallback, { replace: true });
}

export function getDirection() {
  return direction;
}

export function useRoute() {
  const [path, setPath] = useState(currentPath);
  useEffect(() => {
    const listener = next => setPath(next);
    listeners.add(listener);
    return () => listeners.delete(listener);
  }, []);
  return parsePath(path);
}
