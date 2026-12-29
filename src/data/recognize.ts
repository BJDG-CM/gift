import { parseGiftText } from '../core/parser';
import { analyzeImage, isAndroid, type Recognition } from '../platform/native';
import type { Draft, DraftField, ScanState } from '../features/compose/draft';

const LABELS: Record<DraftField, string> = { name: '상품명', brand: '브랜드', expiry: '유효기간', barcode: '바코드', price: '금액' };

/** The part of a draft that recognition may fill in. */
export type ScanPatch = Partial<Draft> & { scan: ScanState };

/** Fills only the fields that are still empty; typed text always wins. */
export function applyRecognition(draft: Draft, { text, barcode, preparing }: Recognition, categories: string[]): ScanPatch {
  const parsed = parseGiftText(text);
  const patch: Partial<Draft> = {};
  const filled: DraftField[] = [];
  if (!draft.name.trim() && parsed.name) { patch.name = parsed.name; filled.push('name'); }
  if (!draft.brand.trim() && parsed.brand) { patch.brand = parsed.brand; filled.push('brand'); }
  if (!draft.expiry && parsed.expiry) { patch.expiry = parsed.expiry; filled.push('expiry'); }
  if (!draft.price && parsed.price) {
    patch.price = String(parsed.price);
    if (parsed.kind === 'amount') patch.kind = 'amount';
    filled.push('price');
  }
  if (!draft.barcodeValue) {
    const found = barcode ?? (parsed.barcode ? { value: parsed.barcode, format: 'CODE128' } : null);
    if (found) {
      patch.barcodeValue = found.value;
      patch.barcodeFormat = found.format;
      filled.push('barcode');
    }
  }
  if (!draft.categoryTouched && categories.includes(parsed.category)) patch.category = parsed.category;

  if (filled.length) return { ...patch, scan: { state: 'done', filled, message: `${filled.map(field => LABELS[field]).join(', ')} 자동 입력. 저장하기 전에 확인해 주세요.` } };
  return {
    ...patch,
    scan: {
      state: 'failed',
      filled,
      message: preparing
        ? '글자 인식 기능을 내려받는 중이에요. 인터넷에 연결된 상태에서 잠시 후 다시 읽어 주세요.'
        : '사진에서 정보를 찾지 못했어요. 직접 입력해 주세요.'
    }
  };
}

export async function recognize(dataUrl: string): Promise<Recognition | null> {
  if (!isAndroid) return null;
  try {
    return await analyzeImage(dataUrl);
  } catch (error) {
    const code = (error as { code?: string } | null)?.code;
    return { text: '', barcode: null, preparing: code === 'OCR_MODEL_DOWNLOADING' };
  }
}
