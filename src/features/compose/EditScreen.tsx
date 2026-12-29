import { useEffect, useRef, useState } from 'preact/hooks';
import { back } from '../../app/router';
import { getImageBlob, prepareImage } from '../../data/images';
import { updateItem } from '../../data/store';
import { isAndroid, success } from '../../platform/native';
import { useGift, useImageUrl } from '../../ui/gift';
import { confirmDialog, toast } from '../../ui/overlay';
import { Page, useBackHandler } from '../../ui/page';
import { SCANNING, draftFromGift, draftToFields, emptyDraft, isComplete, validateDraft } from './draft';
import { GiftForm } from './GiftForm';
import { scanInto } from './session';

export function EditScreen({ id }: { id: string }) {
  const item = useGift(id);
  const [draft, setDraft] = useState(() => (item ? draftFromGift(item) : emptyDraft()));
  const [original] = useState(() => JSON.stringify(draftToFields(draft)));
  const [showErrors, setShowErrors] = useState(false);
  const [saving, setSaving] = useState(false);
  const latest = useRef(draft);
  latest.current = draft;
  const storedPhoto = useImageUrl(item?.imageId ?? null);
  const photo = draft.image?.thumb ?? (draft.removeImage ? null : storedPhoto);
  const dirty = draft.image !== null || draft.removeImage || JSON.stringify(draftToFields(draft)) !== original;

  useEffect(() => { if (!item) back(); }, []);

  const cancel = async () => {
    if (dirty && !(await confirmDialog({ title: '변경 내용을 버릴까요?', confirmLabel: '버리기', cancelLabel: '계속 편집', danger: true }))) return;
    back();
  };
  useBackHandler(() => void cancel(), dirty);

  const scan = async (source: Blob, replace: boolean) => {
    try {
      const image = await prepareImage(source);
      setDraft(current => ({ ...current, ...(replace ? { image: { blob: image.blob, thumb: image.thumb }, removeImage: false } : {}), scan: SCANNING }));
      // Reads the draft as it is when the scan ends, including later typing.
      const scanned = await scanInto(image, () => latest.current);
      if (scanned) setDraft(scanned);
    } catch (error) {
      console.error(error);
      toast('사진을 열지 못했어요', { icon: 'alert' });
    }
  };
  const rescan = async () => {
    const blob = draft.image?.blob ?? await getImageBlob(item?.imageId ?? null);
    if (blob) await scan(blob, false);
  };

  const save = async () => {
    if (!isComplete(draft)) { setShowErrors(true); return; }
    setSaving(true);
    try {
      await updateItem(id, draftToFields(draft), draft.image ?? (draft.removeImage ? null : undefined));
      success();
      back();
    } catch (error) {
      console.error(error);
      setSaving(false);
      toast('저장하지 못했어요. 저장 공간을 확인해 주세요.', { icon: 'alert' });
    }
  };

  return (
    <Page
      title="편집"
      leading={<button class="bar-btn" onClick={cancel}>취소</button>}
      actions={<button class="bar-btn strong" disabled={!dirty || saving || draft.scan.state === 'scanning'} onClick={save}>저장</button>}
    >
      <GiftForm draft={draft} onChange={setDraft} errors={showErrors ? validateDraft(draft) : {}} photo={photo} onPhoto={blob => void scan(blob, true)} onRescan={isAndroid ? () => void rescan() : undefined} editing />
    </Page>
  );
}
