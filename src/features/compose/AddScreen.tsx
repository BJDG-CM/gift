import { useEffect, useState } from 'preact/hooks';
import { offerNotifications } from '../../app/reminders';
import { back } from '../../app/router';
import { formatDate } from '../../core/dates';
import { prepareImage } from '../../data/images';
import { addItems } from '../../data/store';
import { isAndroid, pickImages, success, takePhoto } from '../../platform/native';
import { Group, Progress, Row, Spinner } from '../../ui/controls';
import { Icon } from '../../ui/icons';
import { confirmDialog, toast } from '../../ui/overlay';
import { Page, useBackHandler } from '../../ui/page';
import { SCANNING, draftToFields, isComplete, validateDraft, type Draft } from './draft';
import { GiftForm } from './GiftForm';
import { duplicateName, editDraft, endSession, importImages, removeDraft, scanInto, startManual, updateDraft, useSession } from './session';

async function pick(source: () => Promise<Blob[]>): Promise<void> {
  try {
    await importImages(await source());
  } catch (error) {
    console.error(error);
    toast('사진을 가져오지 못했어요', { icon: 'alert' });
  }
}

export function AddScreen({ start }: { start?: string }) {
  const session = useSession();
  const [showErrors, setShowErrors] = useState(false);
  const [saving, setSaving] = useState(false);
  const drafts = session?.drafts ?? [];
  const editing = drafts.find(draft => draft.key === session?.editing) ?? null;
  const single = drafts.length === 1 && session?.total === 1;

  useEffect(() => {
    if (start === 'manual' && !session) startManual();
    return endSession;
  }, []);

  const cancel = async () => {
    const started = drafts.some(draft => draft.image || draft.name || draft.expiry || draft.barcodeValue);
    if (started && !(await confirmDialog({ title: '추가를 그만할까요?', message: '입력한 내용은 저장되지 않아요.', confirmLabel: '그만하기', cancelLabel: '계속하기', danger: true }))) return;
    back();
  };
  const closeForm = () => { setShowErrors(false); editDraft(null); };
  useBackHandler(() => void (editing && !single ? closeForm() : cancel()), session !== null);

  const save = async (list: Draft[]) => {
    setSaving(true);
    try {
      const created = await addItems(list.map(draft => ({ fields: { ...draftToFields(draft), source: draft.scan.filled.length ? 'ocr' : 'manual' }, image: draft.image })));
      success();
      back();
      toast(created.length === 1 ? '기프티콘을 추가했어요' : `기프티콘 ${created.length}개를 추가했어요`);
      setTimeout(() => void offerNotifications(), 700);
    } catch (error) {
      console.error(error);
      setSaving(false);
      toast('저장하지 못했어요. 저장 공간을 확인해 주세요.', { icon: 'alert' });
    }
  };

  const cancelButton = <button class="bar-btn" onClick={cancel}>취소</button>;

  /* ---------- form ---------- */
  if (editing) {
    const { key } = editing;
    const latest = () => editing && { ...editing };
    const scan = async (photo: Blob) => {
      try {
        const image = await prepareImage(photo);
        updateDraft(key, draft => ({ ...draft, image: { blob: image.blob, thumb: image.thumb }, removeImage: false, scan: SCANNING }));
        const scanned = await scanInto(image, latest);
        if (!scanned) return;
        // Only fields that are still empty take the scanned value.
        updateDraft(key, draft => {
          const merged = { ...draft, scan: scanned.scan };
          for (const field of ['name', 'brand', 'expiry', 'price', 'barcodeValue'] as const) if (!draft[field]) merged[field] = scanned[field];
          if (!draft.barcodeValue) merged.barcodeFormat = scanned.barcodeFormat;
          if (!draft.price) merged.kind = scanned.kind;
          if (!draft.categoryTouched) merged.category = scanned.category;
          return { ...merged, duplicateOf: duplicateName(merged, drafts) };
        });
      } catch (error) {
        console.error(error);
        toast('사진을 열지 못했어요', { icon: 'alert' });
      }
    };
    const done = () => {
      if (!isComplete(editing)) { setShowErrors(true); return; }
      if (single) void save([editing]);
      else closeForm();
    };
    return (
      <Page
        title={single ? '새 기프티콘' : '확인'}
        leading={single ? cancelButton : <button class="bar-btn" onClick={closeForm}>목록</button>}
        actions={<button class="bar-btn strong" disabled={saving || editing.scan.state === 'scanning'} onClick={done}>{single ? '추가' : '완료'}</button>}
      >
        <GiftForm
          key={key}
          draft={editing}
          onChange={change => updateDraft(key, draft => { const next = change(draft); return next.barcodeValue === draft.barcodeValue ? next : { ...next, duplicateOf: duplicateName(next, drafts) }; })}
          errors={showErrors ? validateDraft(editing) : {}}
          photo={editing.image?.thumb ?? null}
          onPhoto={photo => void scan(photo)}
          onRescan={isAndroid && editing.image ? () => void scan(editing.image!.blob) : undefined}
        />
      </Page>
    );
  }

  /* ---------- reading ---------- */
  if (session?.pending) {
    const done = session.total - session.pending;
    return (
      <Page title="새 기프티콘" leading={<button class="bar-btn" onClick={() => back()}>취소</button>}>
        <div class="reading">
          <Spinner size={34} />
          <h2>사진을 읽는 중</h2>
          <p class="num">{session.total}장 중 {done + 1}번째</p>
          <Progress value={done / session.total} />
          <div class="reading-thumbs">{drafts.map(draft => <img key={draft.key} src={draft.image?.thumb} alt="" />)}</div>
        </div>
      </Page>
    );
  }

  /* ---------- review ---------- */
  if (drafts.length) {
    const complete = drafts.filter(isComplete);
    const missing = drafts.length - complete.length;
    const saveAll = async () => {
      if (missing && !(await confirmDialog({ title: `${complete.length}개만 추가할까요?`, message: `정보가 부족한 ${missing}개는 추가되지 않아요.`, confirmLabel: '추가' }))) return;
      await save(complete);
    };
    return (
      <Page title={`${drafts.length}개`} large leading={cancelButton} actions={<button class="bar-btn strong" disabled={saving || !complete.length} onClick={saveAll}>{complete.length}개 추가</button>}>
        <Group note={missing ? `${missing}개는 정보를 더 채워야 추가할 수 있어요.` : '눌러서 내용을 확인하고 고칠 수 있어요.'}>
          {drafts.map(draft => (
            <div key={draft.key} class="row gift review">
              <button class="row-main review-open" onClick={() => editDraft(draft.key)}>
                {draft.image && <span class="mono" style={{ width: '46px', height: '46px' }}><img src={draft.image.thumb} alt="" /></span>}
                <span class="row-main">
                  <span class="gift-name" style={{ display: 'block' }}>{draft.name || '이름 없음'}</span>
                  <span class={`gift-sub ${isComplete(draft) && !draft.duplicateOf ? '' : 'orange'}`} style={{ display: 'block' }}>
                    {!isComplete(draft) ? '정보를 채워 주세요' : draft.duplicateOf ? '이미 있는 바코드' : `${draft.brand || draft.category} · ${formatDate(draft.expiry)}까지`}
                  </span>
                </span>
              </button>
              <button class="icon-btn row-delete" aria-label={`${draft.name || '항목'} 빼기`} onClick={() => removeDraft(draft.key)}><Icon name="close" size={18} /></button>
            </div>
          ))}
        </Group>
        <Group><Row icon="plus" title="사진 더 추가" kind="action" onClick={() => void pick(pickImages)} /></Group>
      </Page>
    );
  }

  /* ---------- choose ---------- */
  return (
    <Page title="새 기프티콘" large leading={<button class="bar-btn" onClick={() => back()}>취소</button>}>
      <Group note={isAndroid ? '이름, 유효기간, 바코드를 이 기기 안에서 읽어요. 사진은 밖으로 전송되지 않아요.' : '사진 자동 인식은 Android 앱에서 쓸 수 있어요.'}>
        <Row icon="images" tone="blue" title="사진 선택" sub="여러 장을 한 번에 고를 수 있어요" onClick={() => void pick(pickImages)} />
        <Row icon="camera" title="사진 찍기" sub="종이 쿠폰이나 다른 화면을 찍어요" onClick={() => void pick(takePhoto)} />
        <Row icon="pencil" tone="orange" title="직접 입력" onClick={startManual} />
      </Group>
      <Group label="카카오톡에서 바로 추가">
        <Row icon="share" tone="green" title="이미지 공유" sub="기프티콘 이미지에서 공유를 누르고 ‘기프티콘 관리’를 선택하세요." />
      </Group>
    </Page>
  );
}
