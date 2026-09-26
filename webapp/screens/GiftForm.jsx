import { useMemo, useState } from 'preact/hooks';
import { Icon } from '../ui/icons.jsx';
import { Segmented, Spinner } from '../ui/kit.jsx';
import { formatBarcodeValue, won } from '../ui/gift.jsx';
import { openMenu } from '../ui/overlay.jsx';
import { BRANDS, categoryForBrand } from '../lib/brands.mjs';
import { addMonths, daysLeft, formatDate, isValidYmd, todayYmd } from '../lib/dates.mjs';
import { tap } from '../native/platform.js';

export function emptyDraft(categories = []) {
  return {
    key: Math.random().toString(36).slice(2),
    name: '',
    brand: '',
    expiry: '',
    category: categories.includes('카페') ? '카페' : categories[0] || '기타',
    categoryTouched: false,
    kind: 'item',
    price: '',
    balance: '',
    barcodeValue: '',
    barcodeFormat: 'CODE128',
    from: '',
    memo: '',
    image: null,
    imageId: null,
    thumb: null,
    removeImage: false,
    ocr: { state: 'idle', message: '', filled: [] },
    duplicateOf: null
  };
}

export function validateDraft(draft) {
  const errors = {};
  if (!draft.name.trim()) errors.name = '상품명을 입력해 주세요.';
  if (!draft.expiry) errors.expiry = '유효기간을 입력해 주세요.';
  else if (!isValidYmd(draft.expiry)) errors.expiry = '날짜 형식을 확인해 주세요.';
  if (draft.kind === 'amount' && !Number(String(draft.price).replace(/[^\d]/g, ''))) errors.price = '금액권의 충전 금액을 입력해 주세요.';
  return errors;
}

export function draftToItem(draft) {
  const price = Number(String(draft.price).replace(/[^\d]/g, '')) || null;
  const balanceInput = String(draft.balance).replace(/[^\d]/g, '');
  const barcode = draft.barcodeValue.trim() ? { value: draft.barcodeValue.replace(/\s/g, '').trim() || draft.barcodeValue.trim(), format: draft.barcodeFormat || 'CODE128' } : null;
  return {
    name: draft.name.trim(),
    brand: draft.brand.trim(),
    expiry: draft.expiry,
    category: draft.category,
    kind: draft.kind,
    price,
    balance: draft.kind === 'amount' ? (balanceInput ? Number(balanceInput) : price) : null,
    barcode,
    from: draft.from.trim(),
    memo: draft.memo.trim(),
    source: draft.ocr.filled.length ? 'ocr' : 'manual'
  };
}

function digitsOnly(value) {
  return String(value || '').replace(/[^\d]/g, '');
}

function formatMoneyInput(value) {
  const digits = digitsOnly(value);
  return digits ? Number(digits).toLocaleString('ko-KR') : '';
}

export function GiftForm({ draft, onChange, categories, knownBrands = [], errors = {}, onPickImage, onRescan, isEdit = false, previewUrl }) {
  const [brandFocus, setBrandFocus] = useState(false);
  const set = patch => onChange({ ...draft, ...patch });

  const brandSuggestions = useMemo(() => {
    const query = draft.brand.trim().toLowerCase();
    if (!query) return [];
    const pool = [...new Set([...knownBrands, ...BRANDS.map(brand => brand.name)])];
    return pool.filter(name => name.toLowerCase().includes(query) && name !== draft.brand).slice(0, 6);
  }, [draft.brand, knownBrands]);

  const chooseBrand = name => {
    tap();
    const category = categoryForBrand(name);
    set({ brand: name, ...(category && !draft.categoryTouched && categories.includes(category) ? { category } : {}) });
    setBrandFocus(false);
  };

  const imageSrc = previewUrl || draft.thumb;
  const filled = new Set(draft.ocr.filled);
  const left = draft.expiry ? daysLeft(draft.expiry) : null;
  const allCategories = categories.includes(draft.category) ? categories : [...categories, draft.category];

  const imageMenu = () => openMenu({
    title: '사진',
    items: [
      { label: '갤러리에서 선택', icon: 'image', onSelect: () => onPickImage('gallery') },
      { label: '카메라로 촬영', icon: 'camera', onSelect: () => onPickImage('camera') },
      imageSrc && onRescan && { label: '사진에서 정보 다시 읽기', icon: 'sparkle', onSelect: onRescan },
      imageSrc && { label: '사진 삭제', icon: 'trash', danger: true, onSelect: () => set({ image: null, thumb: null, removeImage: true }) }
    ]
  });

  return (
    <div class="gift-form">
      <button class={`form-photo ${imageSrc ? 'has-image' : ''}`} onClick={imageMenu} type="button">
        {imageSrc ? (
          <>
            <img src={imageSrc} alt="선택한 기프티콘 이미지" />
            <span class="form-photo-edit"><Icon name="pencil" size={15} />변경</span>
          </>
        ) : (
          <span class="form-photo-empty">
            <span class="fpe-icon"><Icon name="camera" size={24} /></span>
            <b>사진 추가</b>
            <small>바코드와 유효기간을 자동으로 읽어요</small>
          </span>
        )}
      </button>

      {draft.ocr.state !== 'idle' && (
        <div class={`ocr-banner ${draft.ocr.state}`} role="status" aria-live="polite">
          <span class="ocr-icon">
            {draft.ocr.state === 'scanning' ? <Spinner size={18} /> : <Icon name={draft.ocr.state === 'success' ? 'sparkle' : 'info'} size={18} />}
          </span>
          <span class="grow">{draft.ocr.message}</span>
          {onRescan && imageSrc && draft.ocr.state !== 'scanning' && draft.ocr.state !== 'unavailable' && (
            <button class="text-btn" onClick={onRescan}>다시 읽기</button>
          )}
        </div>
      )}

      {draft.duplicateOf && (
        <div class="notice warn">
          <Icon name="alert" size={18} class="n-icon" />
          <div class="n-body"><div class="n-title">이미 등록된 기프티콘 같아요</div>같은 바코드의 '{draft.duplicateOf.name}'이(가) 있어요.</div>
        </div>
      )}

      <div class="form-section">
        <Segmented
          label="종류"
          value={draft.kind}
          onChange={kind => set({ kind })}
          options={[{ value: 'item', label: '교환권' }, { value: 'amount', label: '금액권' }]}
        />
      </div>

      <div class="field">
        <label class="field-label" for="f-name">상품명 <span class="req">필수</span>{filled.has('name') && <AutoBadge />}</label>
        <input id="f-name" class={`input ${errors.name ? 'invalid' : ''}`} value={draft.name} placeholder={draft.kind === 'amount' ? '예: 모바일 금액권 3만원' : '예: 아이스 카페 아메리카노 T'} onInput={event => set({ name: event.currentTarget.value })} maxLength={80} autocomplete="off" />
        {errors.name && <p class="form-error">{errors.name}</p>}
      </div>

      <div class="field brand-field">
        <label class="field-label" for="f-brand">브랜드 {filled.has('brand') && <AutoBadge />}</label>
        <input
          id="f-brand"
          class="input"
          value={draft.brand}
          placeholder="예: 스타벅스"
          onInput={event => set({ brand: event.currentTarget.value })}
          onFocus={() => setBrandFocus(true)}
          onBlur={() => setTimeout(() => setBrandFocus(false), 150)}
          maxLength={40}
          autocomplete="off"
        />
        {brandFocus && brandSuggestions.length > 0 && (
          <div class="chip-wrap suggest">
            {brandSuggestions.map(name => <button key={name} class="chip sm" onPointerDown={event => event.preventDefault()} onClick={() => chooseBrand(name)}>{name}</button>)}
          </div>
        )}
      </div>

      <div class="field">
        <label class="field-label" for="f-expiry">유효기간 <span class="req">필수</span>{filled.has('expiry') && <AutoBadge />}</label>
        <input id="f-expiry" type="date" class={`input ${errors.expiry ? 'invalid' : ''}`} value={draft.expiry} min="2000-01-01" max="2099-12-31" onInput={event => set({ expiry: event.currentTarget.value })} />
        <div class="chip-wrap quick-dates">
          {[['1개월', 1], ['3개월', 3], ['6개월', 6], ['1년', 12]].map(([label, months]) => (
            <button key={label} type="button" class="chip sm" onClick={() => { tap(); set({ expiry: addMonths(todayYmd(), months) }); }}>+{label}</button>
          ))}
        </div>
        {errors.expiry ? <p class="form-error">{errors.expiry}</p> : left != null && Number.isFinite(left) && (
          <p class={`field-hint ${left < 0 ? 'danger' : ''}`}>{formatDate(draft.expiry, 'long')} · {left < 0 ? '이미 지난 날짜예요' : left === 0 ? '오늘까지' : `${left}일 남음`}</p>
        )}
      </div>

      <div class="field">
        <label class="field-label" for="f-price">
          {draft.kind === 'amount' ? <>충전 금액 <span class="req">필수</span></> : <>상품 가격 <span class="opt">선택 · 리포트에 사용</span></>}
          {filled.has('price') && <AutoBadge />}
        </label>
        <div class="input-wrap">
          <input id="f-price" class={`input num ${errors.price ? 'invalid' : ''}`} inputMode="numeric" value={formatMoneyInput(draft.price)} placeholder="0" onInput={event => set({ price: digitsOnly(event.currentTarget.value) })} />
          <span class="suffix">원</span>
        </div>
        {errors.price && <p class="form-error">{errors.price}</p>}
      </div>

      {draft.kind === 'amount' && isEdit && (
        <div class="field">
          <label class="field-label" for="f-balance">현재 잔액</label>
          <div class="input-wrap">
            <input id="f-balance" class="input num" inputMode="numeric" value={formatMoneyInput(draft.balance)} placeholder={draft.price ? formatMoneyInput(draft.price) : '0'} onInput={event => set({ balance: digitsOnly(event.currentTarget.value) })} />
            <span class="suffix">원</span>
          </div>
        </div>
      )}

      <div class="field">
        <label class="field-label" for="f-barcode">바코드 번호 <span class="opt">선택</span>{filled.has('barcode') && <AutoBadge />}</label>
        <input id="f-barcode" class="input num" inputMode="text" value={draft.barcodeValue} placeholder="이미지에서 자동으로 읽어요" onInput={event => set({ barcodeValue: event.currentTarget.value, barcodeFormat: draft.barcodeFormat === 'QR' ? 'QR' : 'CODE128' })} maxLength={256} autocomplete="off" />
        {draft.barcodeValue && <p class="field-hint">{draft.barcodeFormat === 'QR' ? 'QR 코드' : '바코드'} · {formatBarcodeValue(draft.barcodeValue.replace(/\s/g, ''))}</p>}
      </div>

      <div class="field">
        <span class="field-label">카테고리{filled.has('category') && <AutoBadge />}</span>
        <div class="chip-wrap">
          {allCategories.map(category => (
            <button key={category} type="button" class={`chip ${draft.category === category ? 'active' : ''}`} onClick={() => { tap(); set({ category, categoryTouched: true }); }}>{category}</button>
          ))}
        </div>
      </div>

      <div class="field">
        <label class="field-label" for="f-from">보낸 사람 <span class="opt">선택</span></label>
        <input id="f-from" class="input" value={draft.from} placeholder="예: 민지" onInput={event => set({ from: event.currentTarget.value })} maxLength={40} autocomplete="off" />
      </div>

      <div class="field">
        <label class="field-label" for="f-memo">메모 <span class="opt">선택</span></label>
        <textarea id="f-memo" class="input" value={draft.memo} placeholder="사용 계획이나 주의사항을 적어 두세요" onInput={event => set({ memo: event.currentTarget.value })} maxLength={500} />
      </div>
      {draft.kind === 'amount' && draft.price && !isEdit && <p class="field-hint">잔액 {won(Number(draft.price))}에서 시작해요. 사용할 때마다 금액을 기록하면 잔액이 줄어들어요.</p>}
    </div>
  );
}

function AutoBadge() {
  return <span class="badge accent auto-badge"><Icon name="sparkle" size={11} stroke={2.2} />자동</span>;
}
