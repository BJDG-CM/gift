import { Group, Row } from '../../ui/controls';
import { BackButton, Page } from '../../ui/page';

// Keep in step with docs/PRIVACY.md.
export function PrivacyScreen() {
  return (
    <Page title="개인정보 보호" large leading={<BackButton />}>
      <Group note="이 앱에는 계정, 서버, 광고, 사용 기록 수집이 없어요.">
        <Row icon="database" tone="blue" title="이 기기에만 저장" sub="기프티콘과 사진은 앱 저장 공간에만 있고, Google 클라우드 자동 백업에서도 제외돼요. 새 기기로는 직접 만든 백업 파일로 옮겨요." />
        <Row icon="scan" tone="orange" title="기기 안에서 인식" sub="글자와 바코드는 Google ML Kit가 기기 안에서 읽어요. 사진은 전송되지 않아요. 인식 기능을 내려받을 때와 성능 통계를 보낼 때 Google에 연결될 수 있어요." />
        <Row icon="mapPin" tone="green" title="매장 찾기" sub="누를 때만 네이버 지도를 열고 브랜드 이름을 검색해요." />
      </Group>
      <Group label="권한">
        <Row title="알림" sub="만료가 다가오면 알려요." />
        <Row title="알람" sub="정한 시간에 맞춰 알림을 보내요." />
        <Row title="생체 인증" sub="앱 잠금에서 켰을 때만 써요. 생체 정보는 앱에 전달되지 않아요." />
      </Group>
    </Page>
  );
}
