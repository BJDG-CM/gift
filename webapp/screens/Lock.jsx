import { useEffect, useState } from 'preact/hooks';
import { Icon } from '../ui/icons.jsx';
import { authenticateBiometric, selection, warn } from '../native/platform.js';
import { unlock, verifyPin } from '../services.js';
import { useStore } from '../data/store.js';

const PIN_LENGTH = 4;
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'bio', '0', 'del'];

export function PinPad({ title, subtitle, error, onComplete, onBiometric, onCancel }) {
  const [value, setValue] = useState('');
  const [shake, setShake] = useState(false);

  useEffect(() => {
    if (!error) return;
    setShake(true);
    warn();
    const timer = setTimeout(() => { setShake(false); setValue(''); }, 420);
    return () => clearTimeout(timer);
  }, [error]);

  const press = key => {
    if (key === 'del') { setValue(current => current.slice(0, -1)); return; }
    if (key === 'bio') { onBiometric?.(); return; }
    selection();
    setValue(current => {
      if (current.length >= PIN_LENGTH) return current;
      const next = current + key;
      if (next.length === PIN_LENGTH) setTimeout(() => onComplete(next, () => setValue('')), 90);
      return next;
    });
  };

  return (
    <div class="pinpad">
      <div class="pin-head">
        <span class="pin-logo"><Icon name="lock" size={24} /></span>
        <h2>{title}</h2>
        <p class={error ? 'error' : ''}>{error || subtitle}</p>
        <div class={`pin-dots ${shake ? 'shake' : ''}`} aria-label={`${value.length}자리 입력됨`}>
          {Array.from({ length: PIN_LENGTH }, (_, index) => <i key={index} class={index < value.length ? 'on' : ''} />)}
        </div>
      </div>
      <div class="pin-keys">
        {KEYS.map(key => {
          if (key === 'bio') {
            return onBiometric
              ? <button key={key} class="pin-key fn" aria-label="생체 인증" onClick={() => press(key)}><Icon name="fingerprint" size={28} /></button>
              : onCancel
                ? <button key={key} class="pin-key fn text" onClick={onCancel}>취소</button>
                : <span key={key} />;
          }
          if (key === 'del') return <button key={key} class="pin-key fn" aria-label="지우기" onClick={() => press(key)}><Icon name="back" size={26} /></button>;
          return <button key={key} class="pin-key num" onClick={() => press(key)}>{key}</button>;
        })}
      </div>
    </div>
  );
}

export function LockScreen() {
  const lock = useStore(state => state.settings.lock);
  const [error, setError] = useState('');
  const [attempts, setAttempts] = useState(0);

  const tryBiometric = async () => {
    if (await authenticateBiometric()) unlock();
  };

  useEffect(() => {
    if (lock.biometric) setTimeout(tryBiometric, 250);
  }, []);

  return (
    <div class="lock-screen enter-fade">
      <PinPad
        title="기프티콘 관리"
        subtitle="PIN 4자리를 입력해 주세요"
        error={error}
        onBiometric={lock.biometric ? tryBiometric : null}
        onComplete={async (pin, reset) => {
          if (await verifyPin(pin)) {
            unlock();
            return;
          }
          const next = attempts + 1;
          setAttempts(next);
          setError(`PIN이 일치하지 않아요 (${next}회)`);
          setTimeout(() => setError(''), 1200);
          reset();
        }}
      />
    </div>
  );
}
