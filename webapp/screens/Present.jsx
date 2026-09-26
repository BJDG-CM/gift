import { useEffect, useState } from 'preact/hooks';
import { Screen } from '../ui/kit.jsx';
import { Icon } from '../ui/icons.jsx';
import { Barcode, canRenderBarcode, formatBarcodeValue, styleFor, useImageUrl, won } from '../ui/gift.jsx';
import { back } from '../ui/router.js';
import { openSheet, undoToast } from '../ui/overlay.jsx';
import { UseAmountSheet } from './Detail.jsx';
import { getItem, setStatus, useStore } from '../data/store.js';
import { formatDate } from '../lib/dates.mjs';
import { copyText, setPresentMode, success, tap } from '../native/platform.js';

export function PresentScreen({ id }) {
  const item = useStore(state => state.items.find(entry => entry.id === id));
  const imageUrl = useImageUrl(item?.imageId);
  const hasBarcode = canRenderBarcode(item?.barcode);
  const [mode, setMode] = useState(hasBarcode ? 'barcode' : 'image');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setPresentMode(true);
    return () => setPresentMode(false);
  }, []);

  if (!item) {
    back();
    return null;
  }

  const brand = styleFor(item);
  const done = async () => {
    const undo = await setStatus([item.id], 'used');
    success();
    back();
    undoToast('사용 완료! 보관함으로 옮겼어요', undo);
  };
  const useAmount = () => openSheet(close => (
    <UseAmountSheet item={getItem(item.id)} close={close} onDone={remaining => { if (remaining <= 0) back(); }} />
  ));
  const copy = async () => {
    if (await copyText(item.barcode.value)) {
      tap();
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    }
  };

  return (
    <Screen class="present">
      <header class="present-top">
        <button class="icon-btn" aria-label="닫기" onClick={() => back()}><Icon name="close" size={26} stroke={2.1} /></button>
        <span class="present-bright"><Icon name="sun" size={16} />화면 밝기 최대</span>
        <span style={{ width: '44px' }} />
      </header>

      <div class="present-body">
        <div class="present-title">
          <span class="present-brand" style={{ background: brand.color, color: brand.ink }}>{brand.mono}</span>
          <div class="grow">
            <div class="present-brand-name">{item.brand || item.category}</div>
            <div class="present-name">{item.name}</div>
          </div>
        </div>

        {mode === 'barcode' && hasBarcode ? (
          <div class={`present-code ${item.barcode.format === 'QR' ? 'is-qr' : ''}`}>
            <Barcode value={item.barcode.value} format={item.barcode.format} height={150} />
            <button class="present-number num" onClick={copy}>
              {copied ? '복사했어요' : formatBarcodeValue(item.barcode.value)}
            </button>
          </div>
        ) : imageUrl ? (
          <div class="present-image"><img src={imageUrl} alt="기프티콘 이미지" /></div>
        ) : (
          <div class="present-code empty-code">이미지가 없어요</div>
        )}

        <div class="present-info">
          <span>{formatDate(item.expiry)}까지</span>
          {item.kind === 'amount' && item.balance != null && <span>잔액 <b class="num">{won(item.balance)}</b></span>}
        </div>

        {hasBarcode && imageUrl && (
          <div class="pass-toggle light">
            <button class={mode === 'barcode' ? 'on' : ''} onClick={() => setMode('barcode')}>바코드</button>
            <button class={mode === 'image' ? 'on' : ''} onClick={() => setMode('image')}>원본 이미지</button>
          </div>
        )}
      </div>

      <div class="present-foot">
        {item.status === 'active' && (item.kind === 'amount'
          ? <button class="btn btn-dark btn-block" onClick={useAmount}><Icon name="coins" size={20} />사용한 금액 입력</button>
          : <button class="btn btn-dark btn-block" onClick={done}><Icon name="check" size={20} stroke={2.4} />사용 완료했어요</button>)}
      </div>
    </Screen>
  );
}
