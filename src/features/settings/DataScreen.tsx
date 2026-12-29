import { useEffect, useState } from 'preact/hooks';
import { navigate } from '../../app/router';
import { BackupError, buildBackup, parseBackup, toCsv, type ParsedBackup } from '../../core/backup';
import { todayYmd } from '../../core/dates';
import { storageUsage } from '../../data/images';
import { collectImages, getState, importBackup, resetAll, useStore, type ImportMode } from '../../data/store';
import { exportTextFile, success, type ExportMode } from '../../platform/native';
import { Group, InfoRow, Progress, Row, Spinner } from '../../ui/controls';
import { Sheet, alertDialog, confirmDialog, openOverlay, toast } from '../../ui/overlay';
import { BackButton, Page } from '../../ui/page';

function formatBytes(bytes: number | null): string {
  if (bytes === null) return '알 수 없음';
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))}KB` : `${(bytes / 1024 / 1024).toFixed(1)}MB`;
}

function pickFile(): Promise<File | null> {
  return new Promise(resolve => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json,text/plain,application/octet-stream';
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.oncancel = () => resolve(null);
    input.click();
  });
}

function RestoreSheet({ backup, close }: { backup: ParsedBackup; close: () => void }) {
  const [progress, setProgress] = useState<number | null>(null);
  const restore = async (mode: ImportMode) => {
    if (mode === 'replace' && !(await confirmDialog({ title: '모두 바꿀까요?', message: `지금 있는 기프티콘 ${getState().items.length}개와 설정이 백업 내용으로 바뀌어요.`, confirmLabel: '바꾸기', danger: true }))) return;
    setProgress(0);
    try {
      const result = await importBackup(backup, mode, setProgress);
      success();
      close();
      toast(mode === 'replace' ? `${result.total}개를 복원했어요` : `${result.added}개 추가, ${result.updated}개 갱신`);
    } catch (error) {
      console.error(error);
      setProgress(null);
      await alertDialog('복원하지 못했어요', '기존 기프티콘은 그대로예요. 저장 공간을 확인하고 다시 시도해 주세요.');
    }
  };
  return (
    <Sheet
      title="백업 복원"
      subtitle={backup.exportedAt ? `${new Date(backup.exportedAt).toLocaleString('ko-KR', { dateStyle: 'long', timeStyle: 'short' })} 백업` : '이전 버전 백업'}
      close={() => { if (progress === null) close(); }}
      footer={progress === null ? <>
        <button class="btn" onClick={() => void restore('replace')}>모두 바꾸기</button>
        <button class="btn primary" onClick={() => void restore('merge')}>합치기</button>
      </> : <Progress value={progress} />}
    >
      <div class="group">
        <InfoRow label="기프티콘">{backup.items.length}개</InfoRow>
        <InfoRow label="사진">{Object.keys(backup.images).length}장</InfoRow>
      </div>
      <p class="section-note">합치기는 지금 있는 기프티콘을 그대로 두고 백업에만 있는 것을 더해요. 같은 기프티콘은 최근에 고친 쪽을 남겨요.</p>
    </Sheet>
  );
}

export function DataScreen() {
  const items = useStore(state => state.items);
  const [busy, setBusy] = useState('');
  const [usage, setUsage] = useState<number | null>(null);
  useEffect(() => { void storageUsage().then(setUsage); }, [items]);
  const stamp = todayYmd().replaceAll('-', '');

  const run = async (name: string, task: () => Promise<boolean>, done: string, failed: string) => {
    if (busy) return;
    setBusy(name);
    try {
      if (await task()) { success(); toast(done); }
    } catch (error) {
      console.error(error);
      toast(failed, { icon: 'alert' });
    } finally {
      setBusy('');
    }
  };
  const exportBackup = (mode: ExportMode) => run(`backup-${mode}`, async () => exportTextFile({
    fileName: `기프티콘_백업_${stamp}.json`,
    text: JSON.stringify(buildBackup({ items, settings: getState().settings, images: await collectImages(), appVersion: __APP_VERSION__ })),
    mimeType: 'application/json',
    mode
  }), '백업을 만들었어요', '백업을 만들지 못했어요');
  const exportCsv = () => run('csv', () => exportTextFile({ fileName: `기프티콘_목록_${stamp}.csv`, text: toCsv(items), mimeType: 'text/csv', mode: 'save' }), '목록을 저장했어요', '목록을 저장하지 못했어요');

  const openBackup = async () => {
    const file = await pickFile();
    if (!file) return;
    try {
      const backup = parseBackup(await file.text());
      openOverlay(close => <RestoreSheet backup={backup} close={close} />);
    } catch (error) {
      await alertDialog('복원할 수 없는 파일이에요', error instanceof BackupError ? error.message : '파일을 읽지 못했어요.');
    }
  };
  const reset = async () => {
    if (!(await confirmDialog({ title: '모든 데이터를 지울까요?', message: `기프티콘 ${items.length}개와 사진, 설정이 지워지고 되돌릴 수 없어요.`, confirmLabel: '계속', danger: true }))) return;
    if (!(await confirmDialog({ title: '정말 지울까요?', message: '백업이 없다면 복구할 방법이 없어요.', confirmLabel: '모두 지우기', danger: true }))) return;
    await resetAll();
    navigate('');
    toast('모두 지웠어요', { icon: 'trash' });
  };
  const spinner = (name: string) => busy === name && <Spinner />;

  return (
    <Page title="백업 및 데이터" large leading={<BackButton />}>
      <Group label="백업" note="백업 파일에는 사진과 바코드가 암호화되지 않은 채 들어 있어요. 믿을 수 있는 곳에만 보관하세요.">
        <Row title="파일로 저장" kind="action" trailing={spinner('backup-save')} onClick={() => void exportBackup('save')} />
        <Row title="다른 앱으로 보내기" kind="action" trailing={spinner('backup-share')} onClick={() => void exportBackup('share')} />
        <Row title="백업 복원" kind="action" onClick={() => void openBackup()} />
      </Group>
      <Group label="내보내기" note="엑셀이나 구글 시트에서 열 수 있어요."><Row title="목록을 CSV로 저장" kind="action" trailing={spinner('csv')} onClick={() => void exportCsv()} /></Group>
      <Group><Row title="사용 중인 공간" value={formatBytes(usage)} /></Group>
      <Group><Row title="모든 데이터 지우기" kind="danger" onClick={() => void reset()} /></Group>
    </Page>
  );
}
