import { prepareImage } from './images.js';
import { analyzeImage, isAndroid } from '../native/platform.js';
import { parseGiftText } from '../lib/gift-text-parser.mjs';
import { findDuplicate } from '../lib/model.mjs';
import { emptyDraft } from '../screens/GiftForm.jsx';

/** Fills empty draft fields from OCR output and reports what changed. */
export function applyAnalysis(draft, { text, barcode }, categories) {
  const parsed = parseGiftText(text);
  const next = { ...draft };
  const filled = [];
  if (!next.name.trim() && parsed.name) { next.name = parsed.name; filled.push('name'); }
  if (!next.brand.trim() && parsed.brand) { next.brand = parsed.brand; filled.push('brand'); }
  if (!next.expiry && parsed.expiry) { next.expiry = parsed.expiry; filled.push('expiry'); }
  if (!next.categoryTouched && parsed.category && categories.includes(parsed.category) && parsed.category !== '기타') {
    next.category = parsed.category;
    filled.push('category');
  }
  if (parsed.kind === 'amount' && next.kind === 'item' && !next.price) { next.kind = 'amount'; }
  if (!next.price && parsed.price) { next.price = String(parsed.price); filled.push('price'); }
  if (!next.barcodeValue) {
    if (barcode?.value) {
      next.barcodeValue = barcode.value;
      next.barcodeFormat = barcode.format || 'CODE128';
      filled.push('barcode');
    } else if (parsed.barcode) {
      next.barcodeValue = parsed.barcode;
      next.barcodeFormat = 'CODE128';
      filled.push('barcode');
    }
  }
  const labels = { name: '상품명', brand: '브랜드', expiry: '유효기간', barcode: '바코드', price: '금액', category: '카테고리' };
  const keyFields = filled.filter(field => field !== 'category');
  next.ocr = keyFields.length
    ? { state: 'success', message: `${keyFields.map(field => labels[field]).join(', ')}을(를) 자동으로 채웠어요. 저장 전에 확인해 주세요.`, filled }
    : { state: 'empty', message: '자동으로 채울 정보를 찾지 못했어요. 직접 입력해 주세요.', filled };
  return next;
}

export async function runAnalysis(draft, dataUrl, categories) {
  if (!isAndroid) {
    return { ...draft, ocr: { state: 'unavailable', message: '사진 자동 인식은 Android 앱에서 사용할 수 있어요.', filled: [] } };
  }
  try {
    const result = await analyzeImage(dataUrl);
    const next = applyAnalysis(draft, result, categories);
    if (result.textError === 'OCR_MODEL_DOWNLOADING' && !result.barcode) {
      next.ocr = { state: 'error', message: '글자 인식 모델을 준비 중이에요. 인터넷에 연결된 상태에서 잠시 후 다시 읽어 주세요.', filled: [] };
    }
    return next;
  } catch (error) {
    const preparing = error?.code === 'OCR_MODEL_DOWNLOADING' || String(error?.message).includes('준비 중');
    return {
      ...draft,
      ocr: {
        state: 'error',
        message: preparing
          ? '글자 인식 모델을 준비 중이에요. 인터넷에 연결된 상태에서 잠시 후 다시 읽어 주세요.'
          : '사진을 자동으로 읽지 못했어요. 직접 입력하거나 더 선명한 사진으로 다시 시도해 주세요.',
        filled: []
      }
    };
  }
}

/** Turns a picked image (Blob or data URL) into a pre-filled draft. */
export async function draftFromImage(source, { categories, items, batch = [] }) {
  const prepared = await prepareImage(source);
  let draft = emptyDraft(categories);
  draft.image = { blob: prepared.blob, thumb: prepared.thumb };
  draft.thumb = prepared.thumb;
  draft = await runAnalysis(draft, prepared.dataUrl, categories);
  const candidate = { barcode: draft.barcodeValue ? { value: draft.barcodeValue } : null };
  draft.duplicateOf = findDuplicate(items, candidate)
    || (candidate.barcode && batch.find(other => other.barcodeValue && other.barcodeValue.replace(/\s/g, '') === draft.barcodeValue.replace(/\s/g, '')) ? { name: '이번에 함께 추가한 항목' } : null);
  return draft;
}
