import { useState } from 'preact/hooks';
import type { Gift } from '../../core/model';
import { recordUsage } from '../../data/store';
import { success, tap } from '../../platform/native';
import { won } from '../../ui/gift';
import { Sheet, openOverlay, undoToast } from '../../ui/overlay';

const PRESETS = [1000, 5000, 10000];

function AmountSheet({ item, close, onEmpty }: { item: Gift; close: () => void; onEmpty?: () => void }) {
  const balance = item.balance ?? item.price ?? 0;
  const [value, setValue] = useState(0);
  const [note, setNote] = useState('');
  const over = value > balance;

  const add = (amount: number) => { tap(); setValue(amount); };
  const submit = async () => {
    const undo = await recordUsage(item.id, value, note);
    success();
    close();
    undoToast(value < balance ? `${won(balance - value)} 남았어요` : '잔액을 모두 썼어요', undo);
    if (value === balance) onEmpty?.();
  };

  return (
    <Sheet
      title="사용한 금액"
      subtitle={`잔액 ${won(balance)}`}
      close={close}
      footer={<button class="btn primary" disabled={!value || over} onClick={submit}>기록</button>}
    >
      <input
        class="input amount num"
        inputMode="numeric"
        aria-label="사용한 금액"
        placeholder="0원"
        value={value ? value.toLocaleString('ko-KR') : ''}
        onInput={event => {
          const next = Number(event.currentTarget.value.replace(/\D/g, '').slice(0, 9));
          event.currentTarget.value = next ? next.toLocaleString('ko-KR') : '';
          setValue(next);
        }}
      />
      <div class="chips wrap" style={{ justifyContent: 'center', margin: '14px 0' }}>
        {PRESETS.filter(preset => preset < balance).map(preset => <button key={preset} class="chip num" onClick={() => add(value + preset)}>+{preset.toLocaleString('ko-KR')}</button>)}
        <button class="chip" onClick={() => add(balance)}>전액</button>
      </div>
      <input class="input" aria-label="메모" placeholder="메모 (선택)" maxLength={100} value={note} onInput={event => setNote(event.currentTarget.value)} />
      <p class={`section-note ${over ? 'red' : ''}`} role="status">{over ? '잔액보다 큰 금액이에요.' : value ? `기록하면 ${won(balance - value)}이 남아요.` : ' '}</p>
    </Sheet>
  );
}

export function openAmountSheet(item: Gift, onEmpty?: () => void): void {
  openOverlay(close => <AmountSheet item={item} close={close} onEmpty={onEmpty} />);
}
