<div align="center">
  <img src="docs/images/icon.png" width="112" alt="기프티콘 관리 앱 아이콘">
  <h1>기프티콘 관리</h1>
  <p>받은 기프티콘을 만료 전에 쓰게 해 주는 Android 앱</p>
  <img src="docs/images/home.png" width="23%" alt="홈">
  <img src="docs/images/detail.png" width="23%" alt="기프티콘 상세">
  <img src="docs/images/calendar.png" width="23%" alt="캘린더">
  <img src="docs/images/home-dark.png" width="23%" alt="다크 모드 홈">
</div>

## 할 수 있는 일

- **사진으로 등록** — 이름, 브랜드, 유효기간, 금액, 바코드를 기기 안에서 읽습니다. 최대 30장을 한 번에 고르거나 카카오톡에서 공유해도 됩니다.
- **만료 전 알림** — 두 달 전부터 당일까지 원하는 시점과 시각에 알립니다. 같은 시각의 알림은 하나로 묶습니다.
- **매장에서 사용** — 화면을 가장 밝게 하고 바코드를 새로 그려 크게 보여 줍니다.
- **금액권 잔액** — 쓴 금액을 기록하면 잔액이 계산되고, 다 쓰면 보관함으로 옮겨집니다.
- **위젯, 캘린더, 리포트** — 곧 만료되는 것과 지금까지 쓴 것을 한눈에 봅니다.
- **앱 잠금** — PIN과 생체 인증. 최근 앱 화면과 위젯에서도 내용을 가립니다.
- **백업** — 사진까지 담은 파일로 저장하고, 합치거나 통째로 바꿔 복원합니다.

계정도 서버도 없습니다. 모든 정보는 기기에만 저장됩니다. [개인정보 처리방침](docs/PRIVACY.md)

## 설치

Android 7.0 이상에서 쓸 수 있습니다. [릴리스](https://github.com/BJDG-CM/gift/releases)에서 APK를 받으세요. 바뀐 점은 [변경 기록](CHANGELOG.md)에 있습니다.

2.x를 쓰고 있다면 업데이트하기 전에 **설정 → 백업**에서 백업 파일을 먼저 저장하세요. 앱을 삭제하면 기프티콘도 지워집니다.

## 개발

Node.js 22 이상, JDK 21, Android SDK 36이 필요합니다.

```bash
npm install
npm run dev
```

브라우저에서도 대부분의 화면이 동작합니다. 사진 인식, 알림, 위젯, 생체 인증은 Android에서만 됩니다.

| 명령 | 하는 일 |
| --- | --- |
| `npm run check` | 타입 검사, 단위 테스트, 웹 빌드 |
| `npm run e2e` | 배포용 빌드로 화면 흐름 테스트 (처음 한 번 `npx playwright install chromium`) |
| `npm run sync` | 웹 빌드를 Android 프로젝트에 복사 |
| `npm run icons` | `design/icon.mjs`에서 모든 아이콘 다시 생성 |

```bash
npm run sync && cd android && ./gradlew lintDebug testDebugUnitTest assembleDebug
```

서명과 배포는 [배포 문서](docs/RELEASE.md)를 따릅니다.

## 구조

```text
src/
  core/       순수 로직: 모델, 날짜, 글자 해석, 바코드, 알림 계획, 백업, 통계
  data/       IndexedDB 저장소와 사진
  platform/   Capacitor와 자체 Android 플러그인 연결
  ui/         공용 컴포넌트
  features/   화면 (home, item, compose, calendar, archive, settings, lock, onboarding)
  app/        진입점, 내비게이션, 잠금, 수명 주기
android/      Android 프로젝트, 플러그인(GiftOcr, GiftSystem), 위젯
design/       아이콘 원본과 생성 스크립트
e2e/          Playwright 테스트
```

`core`는 화면이나 저장소를 모르고, 화면은 `data/store.ts`를 거쳐서만 데이터를 바꿉니다. 저장은 한 번에 하나씩, 전부 되거나 전혀 안 되거나 둘 중 하나로 처리합니다.
