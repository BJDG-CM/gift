import { useEffect, useState } from 'preact/hooks';
import { findDuplicate } from '../../core/model';
import { prepareImage, type PreparedImage } from '../../data/images';
import { applyRecognition, recognize } from '../../data/recognize';
import { getState } from '../../data/store';
import { toast } from '../../ui/overlay';
import { IDLE, SCANNING, cleanBarcode, emptyDraft, type Draft } from './draft';

/** Gifts being added. Lives outside the screen so that sharing can feed it. */
export interface Session {
  drafts: Draft[];
  /** Photos still being read. */
  pending: number;
  total: number;
  /** The draft that is open in the form, or null for the list. */
  editing: string | null;
}

let session: Session | null = null;
let run = 0;
const listeners = new Set<(session: Session | null) => void>();

function set(next: Session | null): void {
  session = next;
  for (const listener of listeners) listener(session);
}

export function useSession(): Session | null {
  const [value, setValue] = useState(session);
  useEffect(() => {
    listeners.add(setValue);
    setValue(session);
    return () => { listeners.delete(setValue); };
  }, []);
  return value;
}

export function endSession(): void {
  run += 1;
  set(null);
}

export function editDraft(key: string | null): void {
  if (session) set({ ...session, editing: key });
}

export function updateDraft(key: string, change: (draft: Draft) => Draft): void {
  if (session) set({ ...session, drafts: session.drafts.map(draft => (draft.key === key ? change(draft) : draft)) });
}

export function removeDraft(key: string): void {
  if (session) set({ ...session, drafts: session.drafts.filter(draft => draft.key !== key) });
}

export function startManual(): void {
  const draft = emptyDraft();
  set({ drafts: [draft], pending: 0, total: 1, editing: draft.key });
}

/** Name of a gift that already has this barcode. */
export function duplicateName(draft: Draft, others: Draft[] = []): string | null {
  const value = cleanBarcode(draft.barcodeValue);
  if (!value) return null;
  const saved = findDuplicate(getState().items, { barcode: { value } });
  if (saved) return saved.name;
  return others.some(other => other.key !== draft.key && cleanBarcode(other.barcodeValue) === value) ? '함께 추가하는 항목' : null;
}

/** Reads a prepared photo into a draft; `read` returns its latest version. */
export async function scanInto(image: PreparedImage, read: () => Draft | null): Promise<Draft | null> {
  const recognition = await recognize(image.dataUrl);
  const draft = read();
  if (!draft) return null;
  if (!recognition) return { ...draft, scan: IDLE };
  return { ...draft, ...applyRecognition(draft, recognition, getState().settings.categories) };
}

/** Adds photos to the current session, or starts one. */
export async function importImages(sources: (Blob | string)[]): Promise<void> {
  if (!sources.length) return;
  run = session ? run : run + 1;
  const mine = run;
  const before = session ?? { drafts: [], pending: 0, total: 0, editing: null };
  set({ ...before, editing: null, pending: before.pending + sources.length, total: before.total + sources.length });
  let failed = 0;
  for (const source of sources) {
    let draft: Draft | null = null;
    try {
      const image = await prepareImage(source);
      const blank: Draft = { ...emptyDraft(), image: { blob: image.blob, thumb: image.thumb }, scan: SCANNING };
      draft = await scanInto(image, () => blank);
    } catch (error) {
      console.error('Failed to read image', error);
      failed += 1;
    }
    if (run !== mine || !session) return;
    if (draft) draft.duplicateOf = duplicateName(draft, session.drafts);
    set({ ...session, pending: session.pending - 1, drafts: draft ? [...session.drafts, draft] : session.drafts });
  }
  if (failed) toast(`사진 ${failed}장을 열지 못했어요`, { icon: 'alert' });
  finishReading();
}

/** Shows the list, or the form right away when there is only one gift. */
function finishReading(): void {
  if (!session || session.pending) return;
  if (!session.drafts.length) endSession();
  else if (session.drafts.length === 1) set({ ...session, total: 1, editing: session.drafts[0]!.key });
}
