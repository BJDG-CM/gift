import { back, navigate } from '../../app/router';
import { encodeBarcode, formatBarcodeValue } from '../../core/barcode';
import { formatDate, formatTimestamp } from '../../core/dates';
import type { Gift } from '../../core/model';
import { getImageDataUrl } from '../../data/images';
import { removeUsage, setStatus, softDelete, toggleFavorite } from '../../data/store';
import { copyText, openMapSearch, shareImage, shareText, success, tap } from '../../platform/native';
import { Empty, Group, InfoRow, Progress, Row } from '../../ui/controls';
import { BarcodeView, brandVars, daysText, useGift, useImageUrl, useSize, won } from '../../ui/gift';
import { Icon } from '../../ui/icons';
import { confirmDialog, openMenu, toast, undoToast } from '../../ui/overlay';
import { BackButton, Page } from '../../ui/page';
import { openAmountSheet } from './AmountSheet';

async function share(item: Gift): Promise<void> {
  const text = `${[item.brand, item.name].filter(Boolean).join(' ')} (${formatDate(item.expiry)}까지)`;
  try {
    const dataUrl = await getImageDataUrl(item.imageId);
    if (dataUrl) await shareImage({ dataUrl, fileName: `${item.brand.replace(/[^\w가-힣]/g, '') || 'gifticon'}_${item.expiry}.jpg`, text });
    else await shareText(item.barcode ? `${text}\n${item.barcode.value}` : text);
  } catch (error) {
    console.error(error);
    toast('공유하지 못했어요', { icon: 'alert' });
  }
}

export function DetailScreen({ id }: { id: string }) {
  const item = useGift(id);
  const imageUrl = useImageUrl(item?.imageId ?? null);
  const [codeBox, codeSize] = useSize<HTMLButtonElement>();

  if (!item) {
    return (
      <Page title="" leading={<BackButton />}>
        <Empty icon="ticket" title="기프티콘이 없어요"><p>삭제했거나 휴지통에 있는 항목이에요.</p></Empty>
      </Page>
    );
  }

  const active = item.status === 'active';
  const redrawable = encodeBarcode(item.barcode) !== null;
  const canPresent = redrawable || Boolean(item.imageId);
  const edit = () => navigate(`item/${id}/edit`);
  const present = () => navigate(`present/${id}`);

  const markUsed = async () => {
    const undo = await setStatus([id], 'used');
    success();
    back();
    undoToast('사용 완료로 옮겼어요', undo);
  };
  const reactivate = async () => {
    if (item.status === 'expired') {
      if (await confirmDialog({ title: '유효기간이 지났어요', message: '기간을 연장했다면 새 날짜로 바꿔 주세요.', confirmLabel: '날짜 수정' })) edit();
      return;
    }
    await setStatus([id], 'active');
    toast('다시 사용할 수 있어요');
  };
  const remove = async () => {
    const undo = await softDelete([id]);
    back();
    undoToast('삭제했어요', undo);
  };
  const copy = async () => { if (await copyText(item.barcode!.value)) toast('번호를 복사했어요', { icon: 'copy' }); };

  const openMore = (event: MouseEvent) => openMenu(event.currentTarget, [
    { label: '편집', icon: 'pencil', onSelect: edit },
    { label: '공유', icon: 'share', onSelect: () => void share(item) },
    item.barcode && { label: '번호 복사', icon: 'copy', onSelect: () => void copy() },
    active && { label: '매장 찾기', icon: 'mapPin', onSelect: () => openMapSearch(item.brand || item.name) },
    null,
    { label: '삭제', icon: 'trash', danger: true, onSelect: () => void remove() }
  ]);

  return (
    <Page
      title={item.brand || item.category}
      leading={<BackButton />}
      actions={<>
        <button class="icon-btn" aria-label="즐겨찾기" aria-pressed={item.favorite} onClick={() => { tap(); void toggleFavorite(id); }}><Icon name="star" filled={item.favorite} /></button>
        <button class="icon-btn" aria-label="더 보기" onClick={openMore}><Icon name="more" /></button>
      </>}
    >
      <section class="section" style={{ marginTop: '8px', marginBottom: '16px' }}>
        <div class={`pass ${active ? '' : 'done'}`} style={brandVars(item)}>
          <div class="pass-head"><span>{item.brand || item.category}</span><span class="num">{daysText(item)}</span></div>
          <h1 class="pass-title">{item.name}</h1>
          <div class="pass-fields num">
            <div><span>유효기간</span><b>{formatDate(item.expiry)}</b></div>
            {item.kind === 'amount'
              ? <div><span>잔액</span><b>{won(item.balance ?? 0)}</b></div>
              : item.from && <div><span>보낸 사람</span><b>{item.from}</b></div>}
          </div>
          <button class={`pass-code num ${canPresent ? '' : 'none'}`} ref={codeBox} onClick={canPresent ? present : edit} aria-label={canPresent ? '크게 보기' : '바코드 추가'}>
            {redrawable ? (
              <>
                {codeSize.width > 0 && <BarcodeView barcode={item.barcode!} width={codeSize.width - 16} height={item.barcode!.format === 'QR' ? 170 : 84} />}
                {item.barcode!.format !== 'QR' && <span>{formatBarcodeValue(item.barcode!.value)}</span>}
              </>
            ) : imageUrl ? <img src={imageUrl} alt="기프티콘 사진" /> : <><Icon name="barcode" size={28} />바코드나 사진 추가</>}
          </button>
        </div>
      </section>

      <div class="actions">
        {active ? (
          <>
            {canPresent && <button class="btn primary" onClick={present}>매장에서 사용</button>}
            {item.kind === 'amount'
              ? <button class="btn" onClick={() => openAmountSheet(item)}>금액 기록</button>
              : <button class="btn" onClick={markUsed}>사용 완료</button>}
          </>
        ) : <button class="btn" onClick={reactivate}>다시 사용 가능으로</button>}
      </div>

      {item.kind === 'amount' && item.price && (
        <Group label="잔액">
          <div class="row balance">
            <span class="row-main">
              <b class="num">{won(item.balance ?? 0)}</b>
              <span class="row-sub num"> / {won(item.price)}</span>
              <Progress value={(item.balance ?? 0) / item.price} />
            </span>
          </div>
          {item.usage.map(entry => (
            <Row
              key={entry.id}
              title={entry.note || '사용'}
              sub={formatTimestamp(entry.at)}
              value={`−${won(entry.amount)}`}
              kind="action"
              trailing={<button class="icon-btn row-delete" aria-label={`${won(entry.amount)} 기록 삭제`} onClick={async () => {
                if (await confirmDialog({ title: '기록을 삭제할까요?', message: `${won(entry.amount)}이 잔액으로 돌아와요.`, confirmLabel: '삭제', danger: true })) await removeUsage(id, entry.id);
              }}><Icon name="close" size={17} /></button>}
            />
          ))}
        </Group>
      )}

      <Group label="정보">
        <InfoRow label="유효기간">{formatDate(item.expiry, 'long')}</InfoRow>
        {item.kind === 'item' && item.price ? <InfoRow label="가격">{won(item.price)}</InfoRow> : null}
        <InfoRow label="카테고리">{item.category}</InfoRow>
        {item.from && <InfoRow label="보낸 사람">{item.from}</InfoRow>}
        {item.memo && <InfoRow label="메모">{item.memo}</InfoRow>}
        <InfoRow label="추가한 날">{formatTimestamp(item.createdAt)}</InfoRow>
        {item.usedAt && <InfoRow label="사용한 날">{formatTimestamp(item.usedAt)}</InfoRow>}
      </Group>
    </Page>
  );
}
