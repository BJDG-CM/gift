import { useEffect, useState } from 'preact/hooks';
import { back } from '../../app/router';
import { encodeBarcode, formatBarcodeValue } from '../../core/barcode';
import { formatDate } from '../../core/dates';
import { setStatus } from '../../data/store';
import { setPresentMode, success, tap } from '../../platform/native';
import { Segmented } from '../../ui/controls';
import { BarcodeView, useGift, useImageUrl, useSize, won } from '../../ui/gift';
import { Icon } from '../../ui/icons';
import { undoToast } from '../../ui/overlay';
import { openAmountSheet } from './AmountSheet';

export function PresentScreen({ id }: { id: string }) {
  const item = useGift(id);
  const imageUrl = useImageUrl(item?.imageId ?? null);
  const symbol = encodeBarcode(item?.barcode);
  const [view, setView] = useState<'code' | 'photo'>('code');
  const [sideways, setSideways] = useState(false);
  const [stage, size] = useSize<HTMLDivElement>();

  useEffect(() => {
    setPresentMode(true);
    return () => setPresentMode(false);
  }, []);
  useEffect(() => { if (!item) back(); }, []);
  if (!item) return null;

  const showCode = symbol !== null && (view === 'code' || !item.imageId);
  const linear = symbol?.kind === 'linear';
  const finish = async () => {
    const undo = await setStatus([id], 'used');
    success();
    back();
    undoToast('사용 완료로 옮겼어요', undo);
  };

  return (
    <section class="present" aria-label="매장에서 사용">
      <header>
        <button class="icon-btn" aria-label="닫기" onClick={() => back()}><Icon name="close" size={26} stroke={2.1} /></button>
        {showCode && linear && <button class="icon-btn" aria-label="바코드 돌리기" aria-pressed={sideways} onClick={() => { tap(); setSideways(!sideways); }}><Icon name="rotate" /></button>}
      </header>
      {!sideways && (
        <div class="present-title">
          <p>{item.brand || item.category}</p>
          <h1>{item.name}</h1>
          <p class="num">{item.kind === 'amount' ? `잔액 ${won(item.balance ?? 0)}` : `${formatDate(item.expiry)}까지`}</p>
        </div>
      )}
      <div class="present-stage" ref={stage}>
        {showCode
          ? size.width > 0 && <BarcodeView barcode={item.barcode!} width={sideways ? Math.min(size.width, 220) : size.width} height={linear && !sideways ? 180 : size.height} sideways={sideways && linear} />
          : imageUrl && <img src={imageUrl} alt="기프티콘 사진" />}
        {showCode && linear && !sideways && <p class="num">{formatBarcodeValue(item.barcode!.value)}</p>}
      </div>
      <footer>
        {symbol && item.imageId && !sideways && <Segmented label="보기" value={view} onChange={setView} options={[{ value: 'code', label: linear ? '바코드' : 'QR 코드' }, { value: 'photo', label: '사진' }]} />}
        {item.status === 'active' && (item.kind === 'amount'
          ? <button class="btn block" onClick={() => openAmountSheet(item, () => back())}>금액 기록</button>
          : <button class="btn block" onClick={finish}>사용 완료</button>)}
      </footer>
    </section>
  );
}
