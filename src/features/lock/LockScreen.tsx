import { useEffect, useState } from 'preact/hooks';
import { lockoutRemaining, tryPin, unlock } from '../../app/lock';
import { useStore } from '../../data/store';
import { authenticateBiometric } from '../../platform/native';
import { PinPad } from './PinPad';

function waitText(ms: number): string {
  const minutes = Math.floor(ms / 60_000);
  const seconds = Math.ceil((ms % 60_000) / 1000);
  return minutes ? `${minutes}분 ${seconds}초` : `${seconds}초`;
}

export function LockScreen() {
  const biometric = useStore(state => state.settings.lock.biometric);
  const [wait, setWait] = useState(lockoutRemaining);
  const [message, setMessage] = useState('PIN을 입력하세요');

  useEffect(() => {
    if (!wait) return undefined;
    const timer = setInterval(() => setWait(lockoutRemaining()), 500);
    return () => clearInterval(timer);
  }, [wait > 0]);

  const useBiometric = async () => { if (await authenticateBiometric()) unlock(); };
  useEffect(() => { if (biometric) void useBiometric(); }, []);

  const submit = async (pin: string) => {
    const accepted = await tryPin(pin);
    if (!accepted) {
      setMessage('PIN이 맞지 않아요');
      setWait(lockoutRemaining());
    }
    return accepted;
  };

  return (
    <div class="lock">
      <PinPad
        title="기프티콘 관리"
        message={wait ? `여러 번 틀렸어요. ${waitText(wait)} 뒤에 다시 시도하세요` : message}
        disabled={wait > 0}
        onPin={submit}
        onBiometric={biometric ? () => void useBiometric() : undefined}
      />
    </div>
  );
}
