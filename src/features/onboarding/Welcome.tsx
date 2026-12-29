import type { ComponentChildren } from 'preact';
import { updateSettings } from '../../data/store';
import { Icon, type IconName } from '../../ui/icons';
import { Logo } from '../../ui/logo';
import { Sheet, openOverlay } from '../../ui/overlay';

/** Bump when there is something new to tell people who already use the app. */
export const WHATS_NEW = '3.0';

type Feature = [icon: IconName, title: string, text: string];

const WELCOME: Feature[] = [
  ['scan', '사진만 고르면 끝', '이름, 유효기간, 바코드를 자동으로 읽어요.'],
  ['bell', '만료 전에 알림', '한 달 전부터 당일까지, 원하는 때에 알려 드려요.'],
  ['lock', '이 기기에만 저장', '계정도 서버도 없어요. 사진은 밖으로 나가지 않아요.']
];

const NEWS: Feature[] = [
  ['ticket', '새로워진 디자인', '곧 만료되는 기프티콘이 지갑처럼 맨 위에 쌓여요.'],
  ['barcode', '더 잘 읽히는 바코드', '화면에 딱 맞춰 선명하게 그리고, 옆으로 돌려 크게 볼 수 있어요.'],
  ['lock', '더 안전한 잠금', '최근 앱 화면과 위젯에서도 내용을 가리고, PIN 시도 횟수를 제한해요.']
];

function Features({ list }: { list: Feature[] }) {
  return (
    <ul class="features">
      {list.map(([icon, title, text]) => <li key={title}><Icon name={icon} size={32} stroke={1.8} /><div><h3>{title}</h3><p>{text}</p></div></li>)}
    </ul>
  );
}

export function Welcome(): ComponentChildren {
  return (
    <main class="welcome">
      <div>
        <Logo size={84} />
        <h1>기프티콘 관리에<br />오신 것을 환영합니다</h1>
        <Features list={WELCOME} />
      </div>
      <button class="btn primary block" onClick={() => void updateSettings({ onboarded: true, whatsNewSeen: WHATS_NEW })}>시작하기</button>
    </main>
  );
}

export function openWhatsNew(): void {
  openOverlay(close => (
    <Sheet title="새로운 기능" close={close} footer={<button class="btn primary" onClick={close}>계속</button>}><Features list={NEWS} /></Sheet>
  ));
}
