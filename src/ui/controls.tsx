import type { ComponentChildren } from 'preact';
import { selection } from '../platform/native';
import { Icon, type IconName } from './icons';

export type Tone = 'gray' | 'red' | 'blue' | 'green' | 'orange' | 'indigo';

/** A rounded list with an optional caption above and a note below. */
export function Group({ label, note, noteTone = '', children }: { label?: string; note?: ComponentChildren; noteTone?: '' | 'red'; children: ComponentChildren }) {
  return (
    <section class="section">
      {label && <h2 class="section-label">{label}</h2>}
      <div class="group">{children}</div>
      {note && <p class={`section-note ${noteTone}`}>{note}</p>}
    </section>
  );
}

interface RowProps {
  icon?: IconName;
  tone?: Tone;
  title: ComponentChildren;
  sub?: ComponentChildren;
  value?: ComponentChildren;
  trailing?: ComponentChildren;
  /** `link` opens something and shows a chevron; `action` does something now. */
  kind?: 'link' | 'action' | 'danger';
  disabled?: boolean;
  onClick?: (event: MouseEvent) => void;
}

export function Row({ icon, tone = 'gray', title, sub, value, trailing, kind = 'link', disabled, onClick }: RowProps) {
  const content = (
    <>
      {icon && <span class={`tile ${tone}`}><Icon name={icon} size={19} stroke={2.1} /></span>}
      <span class="row-main">
        {title}
        {sub && <span class="row-sub" style={{ display: 'block' }}>{sub}</span>}
      </span>
      {value != null && <span class="row-value num">{value}</span>}
      {trailing}
      {onClick && kind === 'link' && <Icon name="chevron" size={18} stroke={2.4} class="chevron" />}
    </>
  );
  const className = `row ${icon ? 'has-tile' : ''} ${kind === 'link' ? '' : kind}`;
  return onClick
    ? <button class={className} onClick={onClick} disabled={disabled}>{content}</button>
    : <div class={className}>{content}</div>;
}

export function InfoRow({ label, children }: { label: string; children: ComponentChildren }) {
  return <div class="row"><span class="row-label">{label}</span><span class="row-value num">{children}</span></div>;
}

export function Switch({ on, onChange, label, disabled }: { on: boolean; onChange: (on: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button role="switch" aria-checked={on} aria-label={label} disabled={disabled} class={`switch ${on ? 'on' : ''}`} onClick={() => { selection(); onChange(!on); }} />
  );
}

export function Segmented<T extends string>({ options, value, onChange, label }: { options: { value: T; label: string }[]; value: T; onChange: (value: T) => void; label: string }) {
  const index = Math.max(0, options.findIndex(option => option.value === value));
  return (
    <div class="segmented" role="radiogroup" aria-label={label}>
      <span style={{ width: `calc((100% - 6px) / ${options.length})`, transform: `translateX(${index * 100}%)` }} />
      {options.map(option => (
        <button key={option.value} role="radio" aria-checked={option.value === value} onClick={() => { selection(); onChange(option.value); }}>{option.label}</button>
      ))}
    </div>
  );
}

export function Progress({ value }: { value: number }) {
  const percent = Math.round(Math.max(0, Math.min(1, value)) * 100);
  return <div class="progress" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${percent}%` }} /></div>;
}

export function Spinner({ size = 20 }: { size?: number }) {
  return <span class="spinner" role="status" aria-label="진행 중" style={{ width: `${size}px`, height: `${size}px` }} />;
}

export function Empty({ icon, title, children }: { icon: IconName; title: string; children?: ComponentChildren }) {
  return <div class="empty"><Icon name={icon} size={52} stroke={1.5} /><h2>{title}</h2>{children}</div>;
}
