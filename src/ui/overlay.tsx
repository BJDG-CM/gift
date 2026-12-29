import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { tap } from '../platform/native';
import { Icon, type IconName } from './icons';

/* ---------------- stack ---------------- */

interface Overlay {
  id: number;
  render: (close: () => void) => JSX.Element;
  close: () => void;
  closing: boolean;
}

const CLOSE_MS = 240;
let overlays: Overlay[] = [];
let nextId = 1;
const listeners = new Set<(overlays: Overlay[]) => void>();

function emit(next: Overlay[]): void {
  overlays = next;
  for (const listener of listeners) listener(overlays);
}

/** Opens a layer above every screen. `onClosed` runs however it is closed. */
export function openOverlay(render: Overlay['render'], onClosed?: () => void): () => void {
  const id = nextId++;
  const returnFocus = document.activeElement;
  const close = () => {
    const current = overlays.find(overlay => overlay.id === id);
    if (!current || current.closing) return;
    emit(overlays.map(overlay => (overlay.id === id ? { ...overlay, closing: true } : overlay)));
    setTimeout(() => {
      emit(overlays.filter(overlay => overlay.id !== id));
      if (returnFocus instanceof HTMLElement) returnFocus.focus({ preventScroll: true });
      onClosed?.();
    }, CLOSE_MS);
  };
  emit([...overlays, { id, render, close, closing: false }]);
  return close;
}

export function closeTopLayer(): boolean {
  const top = overlays.findLast(overlay => !overlay.closing);
  top?.close();
  return top !== undefined;
}

export function useOverlays(): Overlay[] {
  const [value, setValue] = useState(overlays);
  useEffect(() => {
    listeners.add(setValue);
    setValue(overlays);
    return () => { listeners.delete(setValue); };
  }, []);
  return value;
}

export function OverlayHost() {
  const open = useOverlays();
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') closeTopLayer(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <>
      {open.map((overlay, index) => (
        <div key={overlay.id} class={`overlay ${overlay.closing ? 'closing' : ''}`} inert={overlay.closing || index < open.length - 1}>
          {overlay.render(overlay.close)}
        </div>
      ))}
      <ToastHost />
    </>
  );
}

/** Moves focus into a panel when it appears. */
function useInitialFocus() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.focus({ preventScroll: true }); }, []);
  return ref;
}

/* ---------------- sheet ---------------- */

export function Sheet({ title, subtitle, close, footer, children }: { title: string; subtitle?: string; close: () => void; footer?: ComponentChildren; children: ComponentChildren }) {
  const sheet = useInitialFocus();
  const startY = useRef<number | null>(null);

  const drag = (event: PointerEvent): number => Math.max(0, event.clientY - (startY.current ?? event.clientY));
  const onDown = (event: JSX.TargetedPointerEvent<HTMLDivElement>) => {
    startY.current = event.clientY;
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onMove = (event: PointerEvent) => {
    if (startY.current === null) return;
    sheet.current!.style.transition = 'none';
    sheet.current!.style.transform = `translateY(${drag(event)}px)`;
  };
  const onUp = (event: PointerEvent) => {
    if (startY.current === null) return;
    const distance = drag(event);
    startY.current = null;
    if (distance > 110) {
      close();
    } else {
      sheet.current!.style.transition = 'transform 320ms var(--spring)';
      sheet.current!.style.transform = '';
    }
  };

  return (
    <>
      <div class="scrim" onClick={close} />
      <div class="sheet" ref={sheet} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}>
        <div class="sheet-grab" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
          <h2>{title}</h2>
          {subtitle && <p class="sheet-sub">{subtitle}</p>}
        </div>
        <div class="sheet-body">{children}</div>
        {footer && <div class="sheet-foot">{footer}</div>}
      </div>
    </>
  );
}

/* ---------------- menu ---------------- */

export interface MenuItem {
  label: string;
  icon?: IconName;
  checked?: boolean;
  danger?: boolean;
  onSelect: () => void;
}

/** `null` draws a divider. */
export type MenuEntry = MenuItem | null | false | undefined | '';

function Menu({ anchor, entries, close }: { anchor: DOMRect; entries: MenuEntry[]; close: () => void }) {
  const panel = useInitialFocus();
  const [style, setStyle] = useState<JSX.CSSProperties>({ visibility: 'hidden' });
  useLayoutEffect(() => {
    const { offsetWidth: width, offsetHeight: height } = panel.current!;
    const fromRight = anchor.left + anchor.width / 2 > innerWidth / 2;
    const below = anchor.bottom + 6 + height < innerHeight - 20;
    const left = Math.min(Math.max(12, fromRight ? anchor.right - width : anchor.left), innerWidth - width - 12);
    const top = below ? anchor.bottom + 6 : Math.max(20, anchor.top - height - 6);
    setStyle({ left: `${left}px`, top: `${top}px`, '--origin': `${below ? 'top' : 'bottom'} ${fromRight ? 'right' : 'left'}` });
  }, []);
  return (
    <>
      <div class="scrim clear" onClick={close} />
      <div class="popover" role="menu" ref={panel} style={style} tabIndex={-1}>
        {entries.map((entry, index) => {
          if (entry === null) return <div key={index} class="menu-line" role="separator" />;
          if (!entry) return null;
          return (
            <button
              key={entry.label}
              role={entry.checked === undefined ? 'menuitem' : 'menuitemradio'}
              aria-checked={entry.checked}
              class={`menu-item ${entry.danger ? 'danger' : ''}`}
              onClick={() => { tap(); close(); entry.onSelect(); }}
            >
              <span>{entry.label}</span>
              {entry.checked ? <Icon name="check" size={20} stroke={2.4} /> : entry.icon && <Icon name={entry.icon} size={20} />}
            </button>
          );
        })}
      </div>
    </>
  );
}

export function openMenu(target: EventTarget | null, entries: MenuEntry[]): void {
  const anchor = (target as Element).getBoundingClientRect();
  openOverlay(close => <Menu anchor={anchor} entries={entries} close={close} />);
}

/* ---------------- alerts ---------------- */

interface DialogOptions {
  title: string;
  message?: string;
  confirmLabel?: string;
  /** `null` leaves a single button. */
  cancelLabel?: string | null;
  danger?: boolean;
}

function Alert({ title, message, confirmLabel = '확인', cancelLabel = '취소', danger, answer }: DialogOptions & { answer: (ok: boolean) => void }) {
  const panel = useInitialFocus();
  return (
    <>
      <div class="scrim" />
      <div class="alert" role="alertdialog" aria-modal="true" aria-label={title} ref={panel} tabIndex={-1}>
        <h2>{title}</h2>
        {message && <p>{message}</p>}
        <div class="alert-actions">
          {cancelLabel && <button class="btn" onClick={() => answer(false)}>{cancelLabel}</button>}
          <button class={`btn ${danger ? 'danger' : 'primary'}`} onClick={() => answer(true)}>{confirmLabel}</button>
        </div>
      </div>
    </>
  );
}

export function confirmDialog(options: DialogOptions): Promise<boolean> {
  return new Promise(resolve => {
    let result = false;
    openOverlay(close => <Alert {...options} answer={ok => { result = ok; close(); }} />, () => resolve(result));
  });
}

export async function alertDialog(title: string, message?: string): Promise<void> {
  await confirmDialog({ title, message, cancelLabel: null });
}

/* ---------------- toast ---------------- */

interface Toast {
  id: number;
  message: string;
  icon: IconName;
  action?: { label: string; run: () => void };
  leaving: boolean;
}

let current: Toast | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
const toastListeners = new Set<(toast: Toast | null) => void>();

function showToast(next: Toast | null): void {
  current = next;
  for (const listener of toastListeners) listener(current);
}

function hideToast(id: number): void {
  if (current?.id !== id) return;
  showToast({ ...current, leaving: true });
  setTimeout(() => { if (current?.id === id) showToast(null); }, 200);
}

export function dismissToast(): void {
  if (current) hideToast(current.id);
}

export function toast(message: string, { icon = 'checkCircle', action, duration = 3200 }: { icon?: IconName; action?: Toast['action']; duration?: number } = {}): void {
  clearTimeout(timer);
  const id = nextId++;
  showToast({ id, message, icon, action, leaving: false });
  timer = setTimeout(() => hideToast(id), duration);
}

export function undoToast(message: string, undo: () => Promise<void>): void {
  toast(message, { duration: 5000, action: { label: '실행 취소', run: () => void undo() } });
}

function ToastHost() {
  const [value, setValue] = useState(current);
  useEffect(() => {
    toastListeners.add(setValue);
    setValue(current);
    return () => { toastListeners.delete(setValue); };
  }, []);
  return (
    <div class="toast-host" role="status" aria-live="polite">
      {value && (
        <div key={value.id} class={`toast ${value.leaving ? 'leaving' : ''}`}>
          <Icon name={value.icon} size={21} />
          <span>{value.message}</span>
          {value.action && <button onClick={() => { hideToast(value.id); value.action!.run(); }}>{value.action.label}</button>}
        </div>
      )}
    </div>
  );
}
