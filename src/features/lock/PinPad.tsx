import { useEffect, useState } from 'preact/hooks';
import { PIN_LENGTH } from '../../core/pin';
import { selection, warn } from '../../platform/native';
import { Icon } from '../../ui/icons';

interface PinPadProps {
  title: string;
  message: string;
  disabled?: boolean;
  /** Resolves to false when the PIN was refused. */
  onPin: (pin: string) => Promise<boolean>;
  onBiometric?: () => void;
  onCancel?: () => void;
}

export function PinPad({ title, message, disabled = false, onPin, onBiometric, onCancel }: PinPadProps) {
  const [pin, setPin] = useState('');
  const [refused, setRefused] = useState(false);
  const busy = disabled || pin.length === PIN_LENGTH;

  useEffect(() => {
    if (pin.length !== PIN_LENGTH) return;
    void onPin(pin).then(accepted => {
      if (!accepted) { warn(); setRefused(true); }
      setTimeout(() => { setRefused(false); setPin(''); }, accepted ? 0 : 450);
    });
  }, [pin]);

  const press = (digit: string) => { if (!busy) { selection(); setPin(pin + digit); } };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (/^\d$/.test(event.key)) press(event.key);
      else if (event.key === 'Backspace' && !busy) setPin(pin.slice(0, -1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div class="pin">
      <div class="pin-head">
        <h1>{title}</h1>
        <p role="status">{message}</p>
        <div class={`pin-dots ${refused ? 'refused' : ''}`} role="img" aria-label={`${PIN_LENGTH}자리 중 ${pin.length}자리 입력`}>
          {Array.from({ length: PIN_LENGTH }, (_, index) => <i key={index} class={index < pin.length ? 'on' : ''} />)}
        </div>
      </div>
      <div class="pin-keys num">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(digit => <button key={digit} disabled={disabled} onClick={() => press(digit)}>{digit}</button>)}
        {onBiometric ? <button class="plain" aria-label="생체 인증" onClick={onBiometric}><Icon name="fingerprint" size={32} /></button>
          : onCancel ? <button class="plain" onClick={onCancel}>취소</button> : <span />}
        <button disabled={disabled} onClick={() => press('0')}>0</button>
        <button class="plain" aria-label="지우기" disabled={busy || !pin} onClick={() => setPin(pin.slice(0, -1))}><Icon name="delete" size={28} /></button>
      </div>
    </div>
  );
}
