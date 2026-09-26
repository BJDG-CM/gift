import { useEffect, useRef, useState } from 'preact/hooks';
import { Icon } from './icons.jsx';
import { tap } from '../native/platform.js';

/* ---------------- layer stack ---------------- */

let layers = [];
let layerSeq = 0;
const layerListeners = new Set();

function emitLayers() {
  for (const listener of layerListeners) listener(layers);
}

/**
 * Opens a layer. render(close) returns the layer content.
 * Returns a function that closes it.
 */
export function openLayer(render, { kind = 'sheet', onClose, dismissible = true } = {}) {
  const id = ++layerSeq;
  const layer = { id, kind, render, onClose, dismissible, closing: false };
  const close = result => {
    const current = layers.find(entry => entry.id === id);
    if (!current || current.closing) return;
    current.closing = true;
    emitLayers();
    setTimeout(() => {
      layers = layers.filter(entry => entry.id !== id);
      emitLayers();
      onClose?.(result);
    }, kind === 'dialog' ? 140 : 220);
  };
  layer.close = close;
  layers = [...layers, layer];
  emitLayers();
  return close;
}

export function closeTopLayer() {
  const top = [...layers].reverse().find(layer => !layer.closing);
  if (!top) return false;
  if (top.dismissible) top.close();
  return true;
}

export function hasOpenLayer() {
  return layers.some(layer => !layer.closing);
}

/* ---------------- back handlers (screen-level) ---------------- */

const backHandlers = [];

export function useBackHandler(handler, active = true) {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    if (!active) return undefined;
    const entry = () => ref.current();
    backHandlers.push(entry);
    return () => {
      const index = backHandlers.indexOf(entry);
      if (index >= 0) backHandlers.splice(index, 1);
    };
  }, [active]);
}

export function runBackHandlers() {
  for (let index = backHandlers.length - 1; index >= 0; index -= 1) {
    if (backHandlers[index]() === true) return true;
  }
  return false;
}

/* ---------------- host ---------------- */

export function OverlayHost() {
  const [current, setCurrent] = useState(layers);
  useEffect(() => {
    const listener = next => setCurrent([...next]);
    layerListeners.add(listener);
    return () => layerListeners.delete(listener);
  }, []);
  return (
    <>
      {current.map(layer => (
        <div key={layer.id} class={`overlay ${layer.closing ? 'closing' : ''}`}>
          <div class="scrim" onClick={() => layer.dismissible && layer.close()} />
          {layer.render(layer.close)}
        </div>
      ))}
      <ToastHost />
    </>
  );
}

/* ---------------- sheet ---------------- */

export function Sheet({ title, subtitle, children, footer, close, flush = false }) {
  const sheetRef = useRef(null);
  const drag = useRef(null);

  const onPointerDown = event => {
    drag.current = { y: event.clientY, dy: 0, id: event.pointerId };
    sheetRef.current.style.transition = 'none';
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };
  const onPointerMove = event => {
    if (!drag.current) return;
    const dy = Math.max(0, event.clientY - drag.current.y);
    drag.current.dy = dy;
    sheetRef.current.style.transform = `translateY(${dy}px)`;
  };
  const onPointerUp = () => {
    if (!drag.current) return;
    const { dy } = drag.current;
    drag.current = null;
    const sheet = sheetRef.current;
    if (dy > 110) {
      sheet.style.setProperty('--drag', `${dy}px`);
      close();
    } else {
      sheet.style.transition = 'transform 260ms cubic-bezier(0.16, 1, 0.3, 1)';
      sheet.style.transform = '';
    }
  };

  return (
    <div class="sheet" ref={sheetRef} role="dialog" aria-modal="true" aria-label={title}>
      <div class="sheet-grab" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
        <div class="sheet-handle" />
        {(title || subtitle) && (
          <div class="sheet-head">
            {title && <h3>{title}</h3>}
            {subtitle && <p>{subtitle}</p>}
          </div>
        )}
      </div>
      <div class={`sheet-body ${flush ? 'flush' : ''}`}>{children}</div>
      {footer && <div class="sheet-foot">{footer}</div>}
    </div>
  );
}

export function openSheet(render, options) {
  return openLayer(close => render(close), { kind: 'sheet', ...options });
}

/** Simple action menu. items: [{ icon, label, sub, danger, active, onSelect }] */
export function openMenu({ title, subtitle, items }) {
  return openSheet(close => (
    <Sheet title={title} subtitle={subtitle} close={close} flush>
      <div class="menu">
        {items.filter(Boolean).map(item => (
          <button
            key={item.label}
            class={`menu-item ${item.danger ? 'danger' : ''} ${item.active ? 'active' : ''}`}
            onClick={() => { tap(); close(); setTimeout(() => item.onSelect?.(), 60); }}
          >
            {item.icon && <Icon name={item.icon} class="mi-icon" />}
            <div class="grow">
              <div>{item.label}</div>
              {item.sub && <div class="mi-sub">{item.sub}</div>}
            </div>
            {item.active && <Icon name="check" class="check" size={20} stroke={2.4} />}
          </button>
        ))}
      </div>
      <div style={{ height: 'calc(var(--safe-bottom) + 8px)' }} />
    </Sheet>
  ));
}

/* ---------------- dialog ---------------- */

export function confirmDialog({ title, message, confirmLabel = '확인', cancelLabel = '취소', danger = false, icon }) {
  return new Promise(resolve => {
    openLayer(close => (
      <div class="dialog-wrap" onClick={event => event.target === event.currentTarget && close(false)}>
        <div class="dialog" role="alertdialog" aria-modal="true">
          {icon && <div class={`dialog-icon ${danger ? 'danger' : ''}`}><Icon name={icon} size={26} /></div>}
          <h3>{title}</h3>
          {message && <p>{message}</p>}
          <div class="dialog-actions">
            {cancelLabel && <button class="btn btn-soft" onClick={() => close(false)}>{cancelLabel}</button>}
            <button class={`btn ${danger ? 'btn-danger' : 'btn-primary'}`} onClick={() => close(true)}>{confirmLabel}</button>
          </div>
        </div>
      </div>
    ), { kind: 'dialog', onClose: result => resolve(result === true) });
  });
}

export function alertDialog({ title, message, icon = 'info' }) {
  return confirmDialog({ title, message, icon, cancelLabel: null, confirmLabel: '확인' });
}

/* ---------------- toast ---------------- */

let toastState = null;
let toastSeq = 0;
const toastListeners = new Set();
let toastTimer = null;

function emitToast() {
  for (const listener of toastListeners) listener(toastState);
}

export function toast(message, { icon = 'checkCircle', actionLabel, onAction, duration = 3200 } = {}) {
  clearTimeout(toastTimer);
  toastState = { id: ++toastSeq, message, icon, actionLabel, onAction, leaving: false };
  emitToast();
  const id = toastState.id;
  toastTimer = setTimeout(() => dismissToast(id), duration);
}

export function dismissToast(id) {
  if (!toastState || (id && toastState.id !== id)) return;
  toastState = { ...toastState, leaving: true };
  emitToast();
  setTimeout(() => {
    if (toastState?.leaving) {
      toastState = null;
      emitToast();
    }
  }, 220);
}

export function undoToast(message, undo) {
  toast(message, {
    icon: 'checkCircle',
    actionLabel: '되돌리기',
    duration: 5000,
    onAction: async () => {
      await undo();
      toast('되돌렸어요', { icon: 'undo', duration: 1800 });
    }
  });
}

function ToastHost() {
  const [current, setCurrent] = useState(toastState);
  useEffect(() => {
    toastListeners.add(setCurrent);
    return () => toastListeners.delete(setCurrent);
  }, []);
  if (!current) return null;
  return (
    <div class="toast-host" role="status" aria-live="polite">
      <div key={current.id} class={`toast ${current.leaving ? 'leaving' : ''}`}>
        {current.icon && <Icon name={current.icon} class="t-icon" size={20} />}
        <span class="t-text">{current.message}</span>
        {current.actionLabel && (
          <button class="t-action" onClick={() => { dismissToast(current.id); current.onAction?.(); }}>
            {current.actionLabel}
          </button>
        )}
      </div>
    </div>
  );
}
