import { useMemo, useState } from 'preact/hooks';
import { Screen, TopBar, Spinner, useScrolled } from '../ui/kit.jsx';
import { back } from '../ui/router.js';
import { confirmDialog, toast, useBackHandler } from '../ui/overlay.jsx';
import { GiftForm, draftToItem, emptyDraft, validateDraft } from './GiftForm.jsx';
import { runAnalysis } from '../data/analyze.js';
import { blobToDataUrl, getImageBlob, prepareImage } from '../data/images.js';
import { getItem, updateItem, useStore } from '../data/store.js';
import { pickImages, success, takePhoto } from '../native/platform.js';
import { useImageUrl } from '../ui/gift.jsx';

function draftFromItem(item, categories) {
  return {
    ...emptyDraft(categories),
    name: item.name,
    brand: item.brand,
    expiry: item.expiry,
    category: item.category,
    categoryTouched: true,
    kind: item.kind,
    price: item.price != null ? String(item.price) : '',
    balance: item.balance != null ? String(item.balance) : '',
    barcodeValue: item.barcode?.value || '',
    barcodeFormat: item.barcode?.format || 'CODE128',
    from: item.from,
    memo: item.memo,
    imageId: item.imageId,
    thumb: item.thumb
  };
}

export function EditScreen({ id }) {
  const settings = useStore(state => state.settings);
  const items = useStore(state => state.items);
  const item = items.find(entry => entry.id === id);
  const [draft, setDraft] = useState(() => (item ? draftFromItem(item, settings.categories) : null));
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [scrollRef, scrolled] = useScrolled();
  const storedUrl = useImageUrl(draft?.image || draft?.removeImage ? null : item?.imageId);
  const knownBrands = useMemo(() => [...new Set(items.map(entry => entry.brand).filter(Boolean))], [items]);

  const initial = useMemo(() => (item ? JSON.stringify(draftToItem(draftFromItem(item, settings.categories))) : ''), [id]);
  const dirty = draft && (JSON.stringify(draftToItem(draft)) !== initial || draft.image || draft.removeImage);

  const leave = async () => {
    if (dirty) {
      const ok = await confirmDialog({ title: '수정을 그만할까요?', message: '변경한 내용은 저장되지 않아요.', confirmLabel: '나가기', cancelLabel: '계속 수정', danger: true });
      if (!ok) return;
    }
    back();
  };
  useBackHandler(() => { leave(); return true; }, Boolean(dirty));

  if (!item || !draft) {
    back();
    return null;
  }

  const change = next => {
    setDraft(next);
    if (Object.keys(errors).length) setErrors(validateDraft(next));
  };

  const pickImage = async kind => {
    const blobs = kind === 'camera' ? await takePhoto() : await pickImages({ multiple: false });
    if (!blobs.length) return;
    const prepared = await prepareImage(blobs[0]);
    const withImage = { ...draft, image: { blob: prepared.blob, thumb: prepared.thumb }, thumb: prepared.thumb, removeImage: false, ocr: { state: 'scanning', message: '새 사진에서 비어 있는 정보를 찾고 있어요…', filled: [] } };
    setDraft(withImage);
    setDraft(await runAnalysis(withImage, prepared.dataUrl, settings.categories));
  };

  const rescan = async () => {
    const blob = draft.image?.blob || await getImageBlob(item.imageId);
    if (!blob) return;
    setDraft({ ...draft, ocr: { state: 'scanning', message: '사진에서 비어 있는 정보를 찾고 있어요…', filled: [] } });
    setDraft(await runAnalysis(draft, await blobToDataUrl(blob), settings.categories));
  };

  const save = async () => {
    const found = validateDraft(draft);
    setErrors(found);
    if (Object.keys(found).length) {
      toast(Object.values(found)[0], { icon: 'alert' });
      return;
    }
    setSaving(true);
    try {
      const patch = draftToItem(draft);
      const current = getItem(id);
      if (patch.kind === 'amount' && current.kind !== 'amount' && !String(draft.balance).trim()) patch.balance = patch.price;
      if (patch.kind !== 'amount') patch.balance = null;
      delete patch.source;
      await updateItem(id, patch, { image: draft.image, removeImage: draft.removeImage && !draft.image });
      success();
      back();
      toast('변경 사항을 저장했어요');
    } catch (error) {
      console.error(error);
      toast('저장하지 못했어요', { icon: 'alert' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen class="edit">
      <TopBar title="정보 수정" onBack={leave} scrolled={scrolled} backIcon="close" />
      <div class="scroll" ref={scrollRef}>
        <div class="form-wrap">
          <GiftForm
            draft={draft}
            onChange={change}
            categories={settings.categories}
            knownBrands={knownBrands}
            errors={errors}
            onPickImage={pickImage}
            onRescan={draft.image || item.imageId ? rescan : null}
            previewUrl={draft.image ? null : draft.removeImage ? null : storedUrl}
            isEdit
          />
        </div>
        <div class="scroll-end" style={{ height: 'calc(var(--safe-bottom) + 100px)' }} />
      </div>
      <div class="bottom-bar floating">
        <button class="btn btn-primary" disabled={saving || !dirty || draft.ocr.state === 'scanning'} onClick={save}>
          {saving ? <Spinner size={18} /> : '저장하기'}
        </button>
      </div>
    </Screen>
  );
}
