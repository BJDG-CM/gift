import { useState } from 'preact/hooks';
import { savePin, tryPin } from '../../app/lock';
import { openOverlay } from '../../ui/overlay';
import { PinPad } from './PinPad';

function SetPin({ close, onDone }: { close: () => void; onDone: () => void }) {
  const [first, setFirst] = useState<string | null>(null);
  const [message, setMessage] = useState('앱을 열 때 쓸 숫자 4자리');
  const submit = async (pin: string) => {
    if (first === null) {
      setFirst(pin);
      setMessage('한 번 더 입력하세요');
      return true;
    }
    if (pin !== first) {
      setFirst(null);
      setMessage('서로 달라요. 처음부터 다시 입력하세요');
      return false;
    }
    await savePin(pin);
    close();
    onDone();
    return true;
  };
  return <div class="lock sheet-lock"><PinPad title="새 PIN" message={message} onPin={submit} onCancel={close} /></div>;
}

function ConfirmPin({ close, onDone }: { close: () => void; onDone: () => void }) {
  const submit = async (pin: string) => {
    const accepted = await tryPin(pin);
    if (accepted) { close(); onDone(); }
    return accepted;
  };
  return <div class="lock sheet-lock"><PinPad title="현재 PIN" message="계속하려면 입력하세요" onPin={submit} onCancel={close} /></div>;
}

export function openSetPin(onDone: () => void): void {
  openOverlay(close => <SetPin close={close} onDone={onDone} />);
}

/** Turning the lock off or changing it needs the PIN again. */
export function openConfirmPin(onDone: () => void): void {
  openOverlay(close => <ConfirmPin close={close} onDone={onDone} />);
}
