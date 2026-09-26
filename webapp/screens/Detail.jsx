import { useMemo, useRef, useState } from 'preact/hooks';
import { Screen, TopBar, useAutoFocus, useScrolled } from '../ui/kit.jsx';
import { Icon } from '../ui/icons.jsx';
import { Barcode, DdayPill, EmptyArt, canRenderBarcode, formatBarcodeValue, statusOf, styleFor, useImageUrl, won } from '../ui/gift.jsx';
import { back, navigate } from '../ui/router.js';
import { Sheet, confirmDialog, openLayer, openMenu, openSheet, toast, undoToast } from '../ui/overlay.jsx';
import { getItem, recordUsage, removeUsage, setStatus, softDelete, toggleFavorite, useStore } from '../data/store.js';
import { getImageDataUrl } from '../data/images.js';
import { daysLeft, formatDate, formatTimestamp, remainingLabel } from '../lib/dates.mjs';
import { copyText, openMapSearch, shareImage, shareText, success, tap } from '../native/platform.js';

export function ImageViewer({ url, close }) {
  const [zoomed, setZoomed] = useState(false);
  const lastTap = useRef(0);
  const onTap = () => {
    const now = Date.now();
    if (now - lastTap.current < 300) setZoomed(value => !value);
    lastTap.current = now;
  };
  return (
    <div class="viewer">
      <div class={`viewer-stage ${zoomed ? 'zoomed' : ''}`} onClick={onTap}>
        <img src={url} alt="기프티콘 원본 이미지" />
      </div>
      <div class="viewer-bar">
        <button class="icon-btn glass" aria-label="닫기" onClick={() => close()}><Icon name="close" size={24} /></button>
        <span class="viewer-hint">두 번 탭해서 {zoomed ? '맞춤 보기' : '확대'}</span>
        <button class="icon-btn glass" aria-label={zoomed ? '축소' : '확대'} onClick={() => setZoomed(value => !value)}><Icon name="expand" size={21} /></button>
      </div>
    </div>
  );
}

export function openImageViewer(url) {
  openLayer(close => <ImageViewer url={url} close={close} />, { kind: 'viewer' });
}

export function UseAmountSheet({ item, close, onDone }) {
  const balance = item.balance ?? item.price ?? 0;
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const inputRef = useAutoFocus();
  const value = Number(String(amount).replace(/[^\d]/g, '')) || 0;
  const presets = [1000, 5000, 10000].filter(preset => preset < balance);

  const submit = async () => {
    if (!value) { setError('사용한 금액을 입력해 주세요.'); return; }
    if (value > balance) { setError(`잔액(${won(balance)})보다 많이 사용할 수 없어요.`); return; }
    const undo = await recordUsage(item.id, value, note);
    success();
    close();
    const remaining = balance - value;
    undoToast(remaining > 0 ? `${won(value)} 사용 · ${won(remaining)} 남았어요` : '잔액을 모두 사용했어요', undo);
    onDone?.(remaining);
  };

  return (
    <Sheet
      title="사용한 금액 기록"
      subtitle={`현재 잔액 ${won(balance)}`}
      close={close}
      footer={<button class="btn btn-primary" onClick={submit}>기록하기</button>}
    >
      <div class="input-wrap">
        <input
          class={`input lg num ${error ? 'invalid' : ''}`}
          inputMode="numeric"
          placeholder="0"
          value={value ? value.toLocaleString('ko-KR') : ''}
          onInput={event => { setAmount(event.currentTarget.value); setError(''); }}
          ref={inputRef}
        />
        <span class="suffix">원</span>
      </div>
      {error && <p class="form-error">{error}</p>}
      <div class="chip-wrap preset-row">
        {presets.map(preset => (
          <button key={preset} class="chip sm" onClick={() => { tap(); setAmount(String(value + preset)); setError(''); }}>+{preset.toLocaleString('ko-KR')}</button>
        ))}
        <button class="chip sm accent active" onClick={() => { tap(); setAmount(String(balance)); setError(''); }}>전액 사용</button>
      </div>
      <div class="field" style={{ marginTop: '20px' }}>
        <label class="field-label" for="usage-note">메모 <span class="opt">선택</span></label>
        <input id="usage-note" class="input" placeholder="예: 케이크 구매" value={note} onInput={event => setNote(event.currentTarget.value)} maxLength={100} />
      </div>
    </Sheet>
  );
}

async function shareItem(item) {
  const text = `${item.brand ? `${item.brand} ` : ''}${item.name} (${formatDate(item.expiry)}까지)`;
  if (item.imageId) {
    const dataUrl = await getImageDataUrl(item.imageId);
    if (dataUrl) {
      await shareImage({ dataUrl, fileName: `${(item.brand || 'gifticon').replace(/[^\w가-힣]/g, '')}_${item.expiry}.jpg`, text });
      return;
    }
  }
  const code = item.barcode?.value ? `\n바코드: ${item.barcode.value}` : '';
  await shareText(`${text}${code}`);
}

export function DetailScreen({ id }) {
  const item = useStore(state => state.items.find(entry => entry.id === id));
  const imageUrl = useImageUrl(item?.imageId);
  const [scrollRef, scrolled] = useScrolled(140);
  const [showImage, setShowImage] = useState(false);

  const brand = useMemo(() => (item ? styleFor(item) : null), [item?.brand, item?.category, item?.name]);

  if (!item || item.deletedAt) {
    return (
      <Screen>
        <TopBar title="" />
        <div class="empty">
          <EmptyArt variant="box" />
          <h3>기프티콘을 찾을 수 없어요</h3>
          <p>삭제되었거나 휴지통으로 이동한 항목이에요.</p>
        </div>
      </Screen>
    );
  }

  const status = statusOf(item);
  const left = daysLeft(item.expiry);
  const hasBarcode = canRenderBarcode(item.barcode);
  const isActive = item.status === 'active';

  const markUsed = async () => {
    const undo = await setStatus([item.id], 'used');
    success();
    undoToast('사용 완료로 옮겼어요', undo);
    back();
  };
  const restore = async () => {
    if (item.status === 'expired' || left < 0) {
      const ok = await confirmDialog({ title: '유효기간이 지났어요', message: '유효기간을 연장받았다면 새 날짜로 수정해 주세요.', confirmLabel: '유효기간 수정', icon: 'calendar' });
      if (ok) navigate(`item/${item.id}/edit`);
      return;
    }
    await setStatus([item.id], 'active');
    toast('사용 가능 목록으로 되돌렸어요', { icon: 'undo' });
  };
  const remove = async () => {
    const undo = await softDelete([item.id]);
    undoToast('휴지통으로 옮겼어요', undo);
    back();
  };
  const copyBarcode = async () => {
    if (await copyText(item.barcode.value)) toast('바코드 번호를 복사했어요', { icon: 'copy' });
  };
  const useAmount = () => openSheet(close => <UseAmountSheet item={getItem(item.id)} close={close} />);

  const openMore = () => openMenu({
    items: [
      { label: '정보 수정', icon: 'pencil', onSelect: () => navigate(`item/${item.id}/edit`) },
      { label: '공유하기', icon: 'share', onSelect: () => shareItem(item).catch(() => toast('공유하지 못했어요', { icon: 'alert' })) },
      item.barcode?.value && { label: '바코드 번호 복사', icon: 'copy', onSelect: copyBarcode },
      isActive
        ? { label: '사용 완료로 표시', icon: 'checkCircle', onSelect: markUsed }
        : { label: '다시 사용 가능으로', icon: 'undo', onSelect: restore },
      { label: '휴지통으로 이동', icon: 'trash', danger: true, onSelect: remove }
    ]
  });

  const showBarcode = hasBarcode && !showImage;

  return (
    <Screen class="detail">
      <TopBar
        title={item.name}
        showTitle={scrolled}
        scrolled={scrolled}
        transparent={!scrolled}
        actions={<>
          <button class={`icon-btn ${!scrolled ? 'glass' : ''} ${item.favorite ? 'on' : ''}`} aria-label={item.favorite ? '즐겨찾기 해제' : '즐겨찾기'} onClick={() => { tap(); toggleFavorite(item.id); }}>
            <Icon name="star" size={22} fill={item.favorite ? 'currentColor' : 'none'} />
          </button>
          <button class={`icon-btn ${!scrolled ? 'glass' : ''}`} aria-label="더 보기" onClick={openMore}><Icon name="more" size={24} /></button>
        </>}
      />
      <div class="scroll" ref={scrollRef}>
        <div class="detail-hero" style={{ '--brand': brand.color, '--brand-ink': brand.ink }}>
          <div class={`pass ${!isActive ? 'inactive' : ''}`}>
            <div class="pass-head">
              <div class="pass-brand">
                <span class="pass-mono">{brand.mono}</span>
                <span>{item.brand || item.category}</span>
              </div>
              <h1 class="pass-name">{item.name}</h1>
              <div class="pass-meta">
                <DdayPill item={item} large />
                <span class="pass-expiry num">{formatDate(item.expiry)}까지</span>
              </div>
            </div>
            <div class="pass-cut" aria-hidden="true" />
            <div class="pass-body">
              {showBarcode ? (
                <button class="pass-code" onClick={() => navigate(`present/${item.id}`)} aria-label="바코드 크게 보기">
                  <div class={item.barcode.format === 'QR' ? 'qr-box' : 'barcode-box'}>
                    <Barcode value={item.barcode.value} format={item.barcode.format} height={82} />
                  </div>
                  <div class="pass-code-value num">{formatBarcodeValue(item.barcode.value)}</div>
                </button>
              ) : imageUrl ? (
                <button class="pass-image" onClick={() => openImageViewer(imageUrl)} aria-label="원본 이미지 크게 보기">
                  <img src={imageUrl} alt="" />
                </button>
              ) : (
                <div class="pass-empty">
                  <Icon name="scan" size={26} />
                  <span>바코드 정보가 없어요</span>
                  <button class="btn btn-sm btn-tonal" onClick={() => navigate(`item/${item.id}/edit`)}>사진 또는 번호 추가</button>
                </div>
              )}
              {!isActive && <div class={`pass-stamp ${item.status}`}>{status.label}</div>}
            </div>
          </div>
          {hasBarcode && imageUrl && (
            <div class="pass-toggle">
              <button class={!showImage ? 'on' : ''} onClick={() => setShowImage(false)}>바코드</button>
              <button class={showImage ? 'on' : ''} onClick={() => setShowImage(true)}>원본 이미지</button>
            </div>
          )}
        </div>

        <div class="quick-actions">
          <button class="qa" onClick={() => navigate(`present/${item.id}`)} disabled={!hasBarcode && !imageUrl}>
            <span><Icon name="flash" size={21} /></span>크게 보기
          </button>
          {item.barcode?.value && (
            <button class="qa" onClick={copyBarcode}><span><Icon name="copy" size={21} /></span>번호 복사</button>
          )}
          <button class="qa" onClick={() => openMapSearch(item.brand || item.name)}><span><Icon name="mapPin" size={21} /></span>매장 찾기</button>
          <button class="qa" onClick={() => shareItem(item).catch(() => toast('공유하지 못했어요', { icon: 'alert' }))}><span><Icon name="share" size={21} /></span>공유</button>
        </div>

        {item.kind === 'amount' && (
          <section class="card inset amount-card">
            <div class="amount-top">
              <div>
                <div class="amount-label">남은 금액</div>
                <div class="amount-value num">{won(item.balance ?? item.price ?? 0)}</div>
              </div>
              {item.price ? <div class="amount-total num">/ {won(item.price)}</div> : null}
            </div>
            {item.price ? (
              <div class="bar"><i style={{ width: `${Math.max(0, Math.min(100, ((item.balance ?? item.price) / item.price) * 100))}%` }} /></div>
            ) : null}
            {item.usage.length > 0 && (
              <ul class="usage-list">
                {item.usage.map(entry => (
                  <li key={entry.id}>
                    <div class="grow">
                      <div class="usage-amount num">-{won(entry.amount)}</div>
                      <div class="usage-meta">{formatTimestamp(entry.at)}{entry.note ? ` · ${entry.note}` : ''}</div>
                    </div>
                    <button class="icon-btn sm" aria-label="기록 삭제" onClick={async () => {
                      const ok = await confirmDialog({ title: '사용 기록을 지울까요?', message: `${won(entry.amount)}이 잔액으로 돌아가요.`, confirmLabel: '지우기', danger: true });
                      if (ok) removeUsage(item.id, entry.id);
                    }}><Icon name="close" size={18} /></button>
                  </li>
                ))}
              </ul>
            )}
            {isActive && <button class="btn btn-tonal btn-block btn-md" onClick={useAmount}><Icon name="coins" size={19} />사용한 금액 기록</button>}
          </section>
        )}

        <div class="section-label">정보</div>
        <div class="group info-group">
          <InfoRow icon="calendar" label="유효기간" value={formatDate(item.expiry, 'long')} sub={isActive ? remainingLabel(left) : null} />
          {item.kind !== 'amount' && item.price ? <InfoRow icon="coins" label="상품 가격" value={won(item.price)} /> : null}
          <InfoRow icon="tag" label="카테고리" value={item.category} />
          {item.from && <InfoRow icon="user" label="보낸 사람" value={item.from} />}
          {item.memo && <InfoRow icon="note" label="메모" value={item.memo} multiline />}
          <InfoRow icon="clock" label="등록일" value={formatTimestamp(item.createdAt)} sub={item.usedAt ? `${formatTimestamp(item.usedAt)} 사용` : null} />
        </div>

        <button class="link-row" onClick={() => navigate(`item/${item.id}/edit`)}><Icon name="pencil" size={16} />정보 수정하기</button>
        <div class="scroll-end" style={{ height: 'calc(var(--safe-bottom) + 110px)' }} />
      </div>

      <div class="bottom-bar floating">
        {isActive ? (
          <>
            {item.kind === 'amount'
              ? <button class="btn btn-soft" onClick={useAmount}>금액 사용</button>
              : <button class="btn btn-soft" onClick={markUsed}>사용 완료</button>}
            <button class="btn btn-primary" onClick={() => navigate(`present/${item.id}`)}><Icon name="flash" size={19} />매장에서 사용</button>
          </>
        ) : (
          <button class="btn btn-dark" onClick={restore}><Icon name="undo" size={19} />다시 사용 가능으로</button>
        )}
      </div>
    </Screen>
  );
}

function InfoRow({ icon, label, value, sub, multiline }) {
  return (
    <div class={`row has-icon info-row ${multiline ? 'multiline' : ''}`}>
      <span class="row-icon"><Icon name={icon} size={18} /></span>
      <div class="row-main">
        <div class="info-label">{label}</div>
        <div class="info-value">{value}</div>
        {sub && <div class="row-sub">{sub}</div>}
      </div>
    </div>
  );
}
