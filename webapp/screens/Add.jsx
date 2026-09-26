import { useEffect, useMemo, useState } from 'preact/hooks';
import { Screen, TopBar, Spinner, useScrolled } from '../ui/kit.jsx';
import { Icon } from '../ui/icons.jsx';
import { DdayPill } from '../ui/gift.jsx';
import { back } from '../ui/router.js';
import { confirmDialog, toast, useBackHandler } from '../ui/overlay.jsx';
import { GiftForm, draftToItem, emptyDraft, validateDraft } from './GiftForm.jsx';
import { draftFromImage, runAnalysis } from '../data/analyze.js';
import { blobToDataUrl, prepareImage } from '../data/images.js';
import { addItems, getState, useStore } from '../data/store.js';
import { formatDate } from '../lib/dates.mjs';
import { findDuplicate } from '../lib/model.mjs';
import { isAndroid, pickImages, success, takePhoto, tap } from '../native/platform.js';
import { askNotificationsOnce } from '../services.js';

/* ---------------- import session (survives navigation) ---------------- */

let session = null;
const sessionListeners = new Set();

function setSession(next) {
  session = next;
  for (const listener of sessionListeners) listener(session);
}

function useSession() {
  const [value, setValue] = useState(session);
  useEffect(() => {
    sessionListeners.add(setValue);
    setValue(session);
    return () => sessionListeners.delete(setValue);
  }, []);
  return value;
}

export function hasImportSession() {
  return session !== null;
}

/** Starts analysing images (Blobs or data URLs) and moves to review when done. */
export async function startImport(sources, { append = false } = {}) {
  if (!sources.length) return;
  const { settings, items } = getState();
  const existing = append && session?.drafts ? session.drafts : [];
  setSession({ stage: 'processing', drafts: existing, total: sources.length, done: 0, thumbs: [] });
  const drafts = [...existing];
  for (const source of sources) {
    try {
      const draft = await draftFromImage(source, { categories: settings.categories, items, batch: drafts });
      drafts.push(draft);
      setSession({ ...session, drafts: [...drafts], done: session.done + 1, thumbs: [...session.thumbs, draft.thumb] });
    } catch (error) {
      console.error('Failed to read image', error);
      setSession({ ...session, done: session.done + 1, failed: (session.failed || 0) + 1 });
    }
  }
  if (!drafts.length) {
    setSession(null);
    toast('사진을 불러오지 못했어요. 다른 사진으로 시도해 주세요.', { icon: 'alert' });
    return;
  }
  setSession({ stage: drafts.length === 1 ? 'form' : 'review', drafts, index: 0, single: drafts.length === 1 });
}

function startManual() {
  setSession({ stage: 'form', drafts: [emptyDraft(getState().settings.categories)], index: 0, single: true });
}

async function pickAndImport(kind, options) {
  try {
    const blobs = kind === 'camera' ? await takePhoto() : await pickImages({ multiple: true });
    if (blobs.length) await startImport(blobs, options);
    return blobs.length > 0;
  } catch (error) {
    console.error(error);
    toast('사진을 가져오지 못했어요', { icon: 'alert' });
    return false;
  }
}

/* ---------------- screen ---------------- */

export function AddScreen({ start }) {
  const current = useSession();
  const settings = useStore(state => state.settings);
  const items = useStore(state => state.items);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [scrollRef, scrolled] = useScrolled();

  const knownBrands = useMemo(() => [...new Set(items.map(item => item.brand).filter(Boolean))], [items]);

  useEffect(() => {
    if (session) return;
    if (start === 'manual') startManual();
    else if (start === 'gallery' || start === 'camera') pickAndImport(start);
  }, []);

  const stage = current?.stage || 'choose';
  const drafts = current?.drafts || [];

  const discard = async () => {
    const dirty = drafts.some(draft => draft.image || draft.name || draft.expiry);
    if (dirty && stage !== 'choose') {
      const ok = await confirmDialog({ title: '등록을 그만할까요?', message: '입력한 내용은 저장되지 않아요.', confirmLabel: '그만하기', cancelLabel: '계속 작성', danger: true });
      if (!ok) return;
    }
    setSession(null);
    back();
  };

  useBackHandler(() => {
    if (stage === 'form' && !current.single) {
      setSession({ ...current, stage: 'review' });
      return true;
    }
    if (stage === 'processing') return true;
    if (stage !== 'choose') { discard(); return true; }
    return false;
  }, true);

  const updateDraft = (index, next) => {
    const list = [...session.drafts];
    list[index] = next;
    setSession({ ...session, drafts: list });
    if (Object.keys(errors).length) setErrors(validateDraft(next));
  };

  const saveAll = async list => {
    setSaving(true);
    try {
      const created = await addItems(list.map(draft => ({ ...draftToItem(draft), image: draft.image })));
      success();
      setSession(null);
      back();
      toast(created.length === 1 ? `'${created[0].name}'을(를) 저장했어요` : `기프티콘 ${created.length}개를 저장했어요`, { icon: 'checkCircle' });
      setTimeout(() => askNotificationsOnce(), 600);
    } catch (error) {
      console.error(error);
      toast('저장하지 못했어요. 저장 공간을 확인해 주세요.', { icon: 'alert' });
    } finally {
      setSaving(false);
    }
  };

  /* ---------- choose ---------- */
  if (stage === 'choose') {
    return (
      <Screen class="add">
        <TopBar backIcon="close" title="" />
        <div class="scroll">
          <div class="page-head">
            <h1>기프티콘 추가</h1>
            <p>사진을 고르면 상품명, 유효기간, 바코드를 자동으로 읽어요.</p>
          </div>
          <div class="add-options stagger">
            <button class="add-option primary" onClick={() => pickAndImport('gallery')}>
              <span class="ao-icon"><Icon name="images" size={26} /></span>
              <span class="ao-text"><b>갤러리에서 가져오기</b><small>여러 장을 한 번에 선택할 수 있어요</small></span>
              <Icon name="chevron" size={20} class="ao-chev" />
            </button>
            <button class="add-option" onClick={() => pickAndImport('camera')}>
              <span class="ao-icon"><Icon name="camera" size={24} /></span>
              <span class="ao-text"><b>카메라로 촬영</b><small>종이 쿠폰이나 다른 화면을 찍어 등록해요</small></span>
              <Icon name="chevron" size={20} class="ao-chev" />
            </button>
            <button class="add-option" onClick={startManual}>
              <span class="ao-icon"><Icon name="pencil" size={23} /></span>
              <span class="ao-text"><b>직접 입력</b><small>사진 없이 정보만 기록해요</small></span>
              <Icon name="chevron" size={20} class="ao-chev" />
            </button>
          </div>
          <div class="tip-card">
            <div class="tip-title"><Icon name="sparkle" size={17} />이렇게도 추가할 수 있어요</div>
            <ol>
              <li>카카오톡에서 받은 기프티콘 이미지를 길게 눌러요</li>
              <li><b>공유</b>를 누르고 <b>기프티콘 관리</b>를 선택해요</li>
              <li>자동으로 읽은 내용을 확인하고 저장하면 끝!</li>
            </ol>
          </div>
          {!isAndroid && <p class="list-foot">자동 인식은 Android 앱에서 동작해요.</p>}
          <div class="scroll-end" />
        </div>
      </Screen>
    );
  }

  /* ---------- processing ---------- */
  if (stage === 'processing') {
    const progress = current.total ? current.done / current.total : 0;
    return (
      <Screen class="add processing">
        <div class="processing-body">
          <div class="scan-orb" aria-hidden="true">
            <span class="ring" /><span class="ring r2" />
            <Icon name="scan" size={40} />
          </div>
          <h2>사진을 읽고 있어요</h2>
          <p class="num">{Math.min(current.done + 1, current.total)} / {current.total}장 분석 중</p>
          <div class="bar processing-bar"><i style={{ width: `${Math.max(6, progress * 100)}%` }} /></div>
          <div class="processing-thumbs">
            {current.thumbs.map((thumb, index) => (
              <span key={index} class="pt"><img src={thumb} alt="" /><i><Icon name="check" size={12} stroke={3} /></i></span>
            ))}
            {current.done < current.total && <span class="pt pending"><Spinner size={18} /></span>}
          </div>
        </div>
      </Screen>
    );
  }

  /* ---------- review ---------- */
  if (stage === 'review') {
    const statuses = drafts.map(draft => ({ errors: validateDraft(draft), duplicate: draft.duplicateOf }));
    const validCount = statuses.filter(status => !Object.keys(status.errors).length).length;
    const save = async () => {
      const valid = drafts.filter((_, index) => !Object.keys(statuses[index].errors).length);
      if (!valid.length) {
        toast('필수 정보를 채운 항목이 없어요', { icon: 'alert' });
        return;
      }
      if (valid.length < drafts.length) {
        const ok = await confirmDialog({ title: `${valid.length}개만 저장할까요?`, message: `정보가 부족한 ${drafts.length - valid.length}개는 빼고 저장해요.`, confirmLabel: '저장' });
        if (!ok) return;
      }
      saveAll(valid);
    };
    return (
      <Screen class="add review">
        <TopBar title="가져온 기프티콘" onBack={discard} scrolled={scrolled} backIcon="close" />
        <div class="scroll" ref={scrollRef}>
          <div class="page-head compact">
            <h1>{drafts.length}개를 찾았어요</h1>
            <p>{validCount === drafts.length ? '모두 자동으로 채웠어요. 한 번씩 확인해 보세요.' : `${drafts.length - validCount}개는 정보를 확인해 주세요.`}</p>
          </div>
          <div class="review-list stagger">
            {drafts.map((draft, index) => {
              const status = statuses[index];
              const incomplete = Object.keys(status.errors).length > 0;
              const preview = { ...draftToItem(draft), status: 'active', thumb: draft.thumb };
              return (
                <div key={draft.key} class={`review-item ${incomplete ? 'incomplete' : ''}`}>
                  <button class="review-main" onClick={() => { tap(); setErrors({}); setSession({ ...current, stage: 'form', index }); }}>
                    <span class="review-thumb">{draft.thumb ? <img src={draft.thumb} alt="" /> : <Icon name="image" size={22} />}</span>
                    <span class="review-text">
                      <span class="review-brand">{draft.brand || '브랜드 미확인'}</span>
                      <b>{draft.name || '상품명을 입력해 주세요'}</b>
                      <span class="review-meta">
                        {draft.expiry ? `${formatDate(draft.expiry)}까지` : '유효기간 없음'}
                        {draft.barcodeValue ? ' · 바코드 ✓' : ''}
                      </span>
                    </span>
                    {incomplete ? <span class="badge amber">확인 필요</span> : status.duplicate ? <span class="badge red">중복</span> : <DdayPill item={preview} />}
                  </button>
                  <button class="icon-btn sm review-remove" aria-label="이 항목 빼기" onClick={() => {
                    const list = drafts.filter((_, other) => other !== index);
                    setSession(list.length ? { ...current, drafts: list } : null);
                    if (!list.length) back();
                  }}><Icon name="close" size={18} /></button>
                </div>
              );
            })}
          </div>
          <button class="link-row" onClick={() => pickAndImport('gallery', { append: true })}><Icon name="plus" size={17} />사진 더 가져오기</button>
          <div class="scroll-end" style={{ height: 'calc(var(--safe-bottom) + 100px)' }} />
        </div>
        <div class="bottom-bar floating">
          <button class="btn btn-primary" disabled={saving || !validCount} onClick={save}>
            {saving ? <Spinner size={18} /> : `${validCount}개 저장하기`}
          </button>
        </div>
      </Screen>
    );
  }

  /* ---------- form ---------- */
  const index = current.index || 0;
  const draft = drafts[index];
  const pickImage = async kind => {
    const blobs = kind === 'camera' ? await takePhoto() : await pickImages({ multiple: false });
    if (!blobs.length) return;
    const prepared = await prepareImage(blobs[0]);
    let next = { ...session.drafts[index], image: { blob: prepared.blob, thumb: prepared.thumb }, thumb: prepared.thumb, removeImage: false, ocr: { state: 'scanning', message: '사진에서 정보를 읽고 있어요…', filled: [] } };
    updateDraft(index, next);
    next = await runAnalysis(next, prepared.dataUrl, settings.categories);
    next.duplicateOf = findDuplicate(getState().items, { barcode: next.barcodeValue ? { value: next.barcodeValue } : null });
    updateDraft(index, next);
  };
  const rescan = async () => {
    const base = session.drafts[index];
    if (!base.image?.blob) return;
    updateDraft(index, { ...base, ocr: { state: 'scanning', message: '사진에서 정보를 다시 읽고 있어요…', filled: [] } });
    const cleared = { ...base, name: '', brand: '', expiry: '', price: '', barcodeValue: '', categoryTouched: false };
    const next = await runAnalysis(cleared, await blobToDataUrl(base.image.blob), settings.categories);
    updateDraft(index, next);
  };
  const confirmForm = () => {
    const found = validateDraft(draft);
    setErrors(found);
    if (Object.keys(found).length) {
      toast(Object.values(found)[0], { icon: 'alert' });
      scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (current.single) saveAll([draft]);
    else setSession({ ...current, stage: 'review' });
  };

  return (
    <Screen class="add form">
      <TopBar
        title={current.single ? '기프티콘 등록' : `${index + 1} / ${drafts.length}`}
        onBack={() => (current.single ? discard() : setSession({ ...current, stage: 'review' }))}
        backIcon={current.single ? 'close' : 'back'}
        scrolled={scrolled}
      />
      <div class="scroll" ref={scrollRef}>
        <div class="form-wrap">
          <GiftForm
            draft={draft}
            onChange={next => updateDraft(index, next)}
            categories={settings.categories}
            knownBrands={knownBrands}
            errors={errors}
            onPickImage={pickImage}
            onRescan={draft.image?.blob ? rescan : null}
          />
        </div>
        <div class="scroll-end" style={{ height: 'calc(var(--safe-bottom) + 100px)' }} />
      </div>
      <div class="bottom-bar floating">
        <button class="btn btn-primary" disabled={saving || draft.ocr.state === 'scanning'} onClick={confirmForm}>
          {saving ? <Spinner size={18} /> : current.single ? '저장하기' : '확인'}
        </button>
      </div>
    </Screen>
  );
}
