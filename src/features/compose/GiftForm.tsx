import { useState } from 'preact/hooks';
import { BRANDS, categoryForBrand } from '../../core/brands';
import { addMonths, daysLeft, todayYmd } from '../../core/dates';
import { useStore } from '../../data/store';
import { pickImages, takePhoto, tap } from '../../platform/native';
import { Group, Segmented, Spinner } from '../../ui/controls';
import { Icon } from '../../ui/icons';
import { openMenu, toast } from '../../ui/overlay';
import { digits, type Draft, type DraftErrors, type DraftField } from './draft';

const QUICK_DATES: [string, number][] = [['1개월', 1], ['3개월', 3], ['6개월', 6], ['1년', 12]];

function grouped(value: string): string {
  return value ? Number(value).toLocaleString('ko-KR') : '';
}

interface GiftFormProps {
  draft: Draft;
  onChange: (change: (draft: Draft) => Draft) => void;
  /** Shown only after a failed attempt to save. */
  errors: DraftErrors;
  photo: string | null;
  onPhoto: (photo: Blob) => void;
  onRescan?: () => void;
  editing?: boolean;
}

export function GiftForm({ draft, onChange, errors, photo, onPhoto, onRescan, editing = false }: GiftFormProps) {
  const categories = useStore(state => state.settings.categories);
  const items = useStore(state => state.items);
  const [brandFocused, setBrandFocused] = useState(false);
  const set = (patch: Partial<Draft>) => onChange(current => ({ ...current, ...patch }));

  const setBrand = (brand: string) => onChange(current => {
    const category = categoryForBrand(brand);
    return { ...current, brand, ...(category && !current.categoryTouched && categories.includes(category) ? { category } : {}) };
  });
  const query = draft.brand.trim().toLowerCase();
  const suggestions = brandFocused && query
    ? [...new Set([...items.map(item => item.brand), ...BRANDS.map(brand => brand.name)])].filter(name => name !== draft.brand && name.toLowerCase().includes(query)).slice(0, 5)
    : [];

  const pick = async (source: typeof pickImages | typeof takePhoto) => {
    try {
      const [blob] = source === pickImages ? await pickImages({ multiple: false }) : await takePhoto();
      if (blob) onPhoto(blob);
    } catch (error) {
      console.error(error);
      toast('사진을 가져오지 못했어요', { icon: 'alert' });
    }
  };
  const openPhotoMenu = (event: MouseEvent) => openMenu(event.currentTarget, [
    { label: '사진 선택', icon: 'images', onSelect: () => void pick(pickImages) },
    { label: '사진 찍기', icon: 'camera', onSelect: () => void pick(takePhoto) },
    photo && onRescan && { label: '다시 읽기', icon: 'scan', onSelect: onRescan },
    photo && null,
    photo && { label: '사진 삭제', icon: 'trash', danger: true, onSelect: () => set({ image: null, removeImage: true }) }
  ]);
  const openCategories = (event: MouseEvent) => openMenu(event.currentTarget, [...new Set([...categories, draft.category])].map(category => ({
    label: category, checked: category === draft.category, onSelect: () => set({ category, categoryTouched: true })
  })));

  const label = (text: string, field?: DraftField) => (
    <span class="row-label">{text}{field && draft.scan.filled.includes(field) && <Icon name="sparkle" size={14} class="auto" />}</span>
  );
  const left = draft.expiry ? daysLeft(draft.expiry) : null;
  const problems = Object.values(errors);

  return (
    <div class="form">
      <button class="form-photo" onClick={openPhotoMenu}>
        {photo ? <img src={photo} alt="기프티콘 사진" /> : <span><Icon name="camera" size={30} /></span>}
        {photo ? '사진 변경' : '사진 추가'}
      </button>

      {draft.scan.state !== 'idle' && (
        <p class="form-status" role="status">
          {draft.scan.state === 'scanning' ? <Spinner size={16} /> : <Icon name={draft.scan.state === 'done' ? 'sparkle' : 'info'} size={17} />}
          {draft.scan.message}
        </p>
      )}
      {draft.duplicateOf && <p class="form-status orange" role="status"><Icon name="alert" size={17} />바코드가 같은 기프티콘이 이미 있어요: {draft.duplicateOf}</p>}
      {problems.length > 0 && <p class="form-status red" role="alert"><Icon name="alert" size={17} />{problems[0]}</p>}

      <section class="section">
        <Segmented label="종류" value={draft.kind} onChange={kind => set({ kind })} options={[{ value: 'item', label: '교환권' }, { value: 'amount', label: '금액권' }]} />
      </section>

      <Group>
        <label class={`row ${errors.name ? 'invalid' : ''}`}>{label('이름', 'name')}
          <input class="field" value={draft.name} placeholder="아이스 아메리카노" maxLength={80} autocomplete="off" enterkeyhint="next" onInput={event => set({ name: event.currentTarget.value })} />
        </label>
        <label class="row">{label('브랜드', 'brand')}
          <input class="field" value={draft.brand} placeholder="스타벅스" maxLength={40} autocomplete="off" enterkeyhint="next" onFocus={() => setBrandFocused(true)} onBlur={() => setBrandFocused(false)} onInput={event => setBrand(event.currentTarget.value)} />
        </label>
        {suggestions.length > 0 && (
          <div class="row"><div class="chips wrap">
            {suggestions.map(name => <button key={name} class="chip" onPointerDown={event => event.preventDefault()} onClick={() => { tap(); setBrand(name); setBrandFocused(false); }}>{name}</button>)}
          </div></div>
        )}
        <button class="row" onClick={openCategories}>{label('카테고리')}<span class="row-value" style={{ marginLeft: 'auto' }}>{draft.category}</span><Icon name="chevronDown" size={17} stroke={2.4} class="chevron" /></button>
      </Group>

      <Group note={left === null ? undefined : left < 0 ? '이미 지난 날짜예요. 저장하면 보관함의 만료 목록에 들어가요.' : left === 0 ? '오늘까지 쓸 수 있어요.' : `${left}일 남았어요.`} noteTone={left !== null && left < 0 ? 'red' : ''}>
        <label class={`row ${errors.expiry ? 'invalid' : ''}`}>{label('유효기간', 'expiry')}
          <input class="field num" type="date" min="2000-01-01" max="2099-12-31" value={draft.expiry} onInput={event => set({ expiry: event.currentTarget.value })} />
        </label>
        {!editing && (
          <div class="row"><div class="chips wrap">
            {QUICK_DATES.map(([text, months]) => <button key={text} class="chip" onClick={() => { tap(); set({ expiry: addMonths(todayYmd(), months) }); }}>{text}</button>)}
          </div></div>
        )}
      </Group>

      <Group>
        <label class={`row ${errors.price ? 'invalid' : ''}`}>{label(draft.kind === 'amount' ? '충전 금액' : '가격', 'price')}
          <input class="field num" inputMode="numeric" value={grouped(draft.price)} placeholder={draft.kind === 'amount' ? '0' : '선택'} onInput={event => {
            const price = digits(event.currentTarget.value);
            event.currentTarget.value = grouped(price);
            set({ price });
          }} /><span>원</span>
        </label>
        {draft.kind === 'amount' && editing && (
          <label class="row">{label('현재 잔액')}
            <input class="field num" inputMode="numeric" value={grouped(draft.balance)} placeholder={grouped(draft.price) || '0'} onInput={event => {
              const balance = digits(event.currentTarget.value);
              event.currentTarget.value = grouped(balance);
              set({ balance });
            }} /><span>원</span>
          </label>
        )}
        <label class="row">{label(draft.barcodeFormat === 'QR' ? 'QR 내용' : '바코드', 'barcode')}
          <input class="field num" value={draft.barcodeValue} placeholder="선택" maxLength={256} autocomplete="off" onInput={event => {
            const barcodeValue = event.currentTarget.value;
            // A retyped number may not satisfy the scanned format any more.
            onChange(current => ({ ...current, barcodeValue, barcodeFormat: current.barcodeFormat === 'QR' && barcodeValue ? 'QR' : 'CODE128' }));
          }} />
        </label>
      </Group>

      <Group>
        <label class="row">{label('보낸 사람')}<input class="field" value={draft.from} placeholder="선택" maxLength={40} autocomplete="off" onInput={event => set({ from: event.currentTarget.value })} /></label>
        <label class="row"><textarea class="field" aria-label="메모" value={draft.memo} placeholder="메모" maxLength={500} onInput={event => set({ memo: event.currentTarget.value })} /></label>
      </Group>
    </div>
  );
}
