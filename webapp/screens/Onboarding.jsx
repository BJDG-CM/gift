import { useState } from 'preact/hooks';
import { Icon } from '../ui/icons.jsx';
import { Sheet } from '../ui/overlay.jsx';
import { updateSettings } from '../data/store.js';
import { requestPermission } from '../native/notifications.js';
import { isNative, tap } from '../native/platform.js';
import { rescheduleNow } from '../services.js';

const PAGES = [
  {
    art: 'scan',
    title: '사진 한 장이면\n등록 끝',
    text: '상품명, 유효기간, 바코드까지\n기기 안에서 자동으로 읽어요.'
  },
  {
    art: 'bell',
    title: '만료 전에\n딱 맞춰 알려드려요',
    text: '한 달 전, 일주일 전, 당일까지\n원하는 때에만 조용히 알려드려요.'
  },
  {
    art: 'flash',
    title: '매장에서는\n바코드만 크게',
    text: '화면이 가장 밝아지고 선명한 바코드를\n바로 보여드려요.'
  }
];

function OnboardArt({ kind }) {
  return (
    <div class={`onboard-art art-${kind}`} aria-hidden="true">
      <div class="oa-card c1" />
      <div class="oa-card c2" />
      <div class="oa-card main">
        <span class="oa-mono">S</span>
        <span class="oa-line l1" />
        <span class="oa-line l2" />
        <span class="oa-code">{Array.from({ length: 22 }, (_, index) => <i key={index} style={{ width: `${[2, 1, 3, 1, 2, 4, 1, 2][index % 8]}px` }} />)}</span>
      </div>
      <span class="oa-badge"><Icon name={kind} size={26} stroke={2.1} /></span>
    </div>
  );
}

export function Onboarding() {
  const [page, setPage] = useState(0);
  const last = page === PAGES.length - 1;

  const finish = async () => {
    if (isNative) {
      await requestPermission().catch(() => {});
      try { localStorage.setItem('gk_notif_asked', '1'); } catch { /* ignore */ }
    }
    await updateSettings({ onboarded: true, whatsNewSeen: '2.0' });
    rescheduleNow();
  };

  const current = PAGES[page];
  return (
    <div class="onboarding">
      <button class="text-btn muted onboard-skip" onClick={finish}>건너뛰기</button>
      <div class="onboard-stage" key={page}>
        <OnboardArt kind={current.art} />
        <h1>{current.title}</h1>
        <p>{current.text}</p>
      </div>
      <div class="onboard-foot">
        <div class="onboard-dots">
          {PAGES.map((_, index) => <i key={index} class={index === page ? 'on' : ''} />)}
        </div>
        <button class="btn btn-primary btn-block" onClick={() => { tap(); if (last) finish(); else setPage(page + 1); }}>
          {last ? (isNative ? '알림 켜고 시작하기' : '시작하기') : '다음'}
        </button>
      </div>
    </div>
  );
}

export function WhatsNewSheet({ close }) {
  const features = [
    ['sparkle', '바코드까지 자동 인식', '사진에서 바코드를 읽어 선명하게 다시 그려 보여줘요.'],
    ['images', '여러 장 한 번에 등록', '갤러리에서 여러 장을 고르거나 카카오톡에서 바로 공유하세요.'],
    ['bell', '더 똑똑해진 알림', '원하는 시점에만, 같은 시간 알림은 하나로 묶어서 보내요.'],
    ['coins', '금액권 잔액 관리', '사용한 금액을 기록하면 잔액이 자동으로 계산돼요.'],
    ['download', '백업과 내보내기', '사진까지 포함한 백업 파일과 엑셀(CSV) 내보내기를 지원해요.'],
    ['grid', '위젯 · 캘린더 · 리포트', '홈 화면 위젯, 만료 캘린더, 절약 리포트가 추가됐어요.']
  ];
  return (
    <Sheet
      title="새로워진 기프티콘 관리"
      subtitle="기존 기프티콘은 모두 그대로 옮겨 두었어요."
      close={close}
      footer={<button class="btn btn-primary" onClick={() => close()}>좋아요</button>}
    >
      <ul class="guide-list">
        {features.map(([icon, title, text]) => (
          <li key={title}><span class="row-icon accent"><Icon name={icon} size={19} /></span><div><b>{title}</b><p>{text}</p></div></li>
        ))}
      </ul>
    </Sheet>
  );
}
