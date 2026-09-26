<div align="center">
  <img src="./android/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png" width="112" alt="기프티콘 관리 앱 아이콘" />
  <h1>기프티콘 관리</h1>
  <p><strong>받은 기프티콘은 사진 한 장으로 등록하고, 만료 전에 딱 맞춰 알림을 받으세요.</strong></p>
  <p>바코드 자동 인식, 금액권 잔액 관리, 홈 화면 위젯, 백업까지 갖춘 Android 기프티콘 지갑입니다.</p>
  <p>
    <a href="#요구-사항"><img src="https://img.shields.io/badge/Android-API%2024%2B-3DDC84?logo=android&amp;logoColor=white" alt="Android API 24+" /></a>
    <a href="https://capacitorjs.com/"><img src="https://img.shields.io/badge/Capacitor-8-119EFF?logo=capacitor&amp;logoColor=white" alt="Capacitor 8" /></a>
    <a href="https://preactjs.com/"><img src="https://img.shields.io/badge/Preact-10-673AB8?logo=preact&amp;logoColor=white" alt="Preact 10" /></a>
    <a href="./package.json"><img src="https://img.shields.io/badge/version-2.0.0-FF5B3A" alt="Version 2.0.0" /></a>
  </p>
</div>

---

## 핵심 기능

### 등록
| 기능 | 설명 |
| --- | --- |
| 자동 인식 | 기기 안의 ML Kit로 상품명, 브랜드, 유효기간, 금액, **바코드**를 읽어 채웁니다. 사진은 외부로 전송되지 않습니다. |
| 여러 장 한 번에 | 갤러리에서 최대 30장을 골라 한꺼번에 분석하고, 결과를 목록에서 확인한 뒤 저장합니다. |
| 공유로 저장 | 카카오톡 등에서 이미지를 공유하고 `기프티콘 관리`를 선택하면 바로 등록 화면이 열립니다. |
| 중복 감지 | 같은 바코드가 이미 등록되어 있으면 저장 전에 알려줍니다. |
| 빠른 입력 | 브랜드 자동 완성, 브랜드별 카테고리 추천, `+1개월 · +3개월 · +1년` 유효기간 버튼을 제공합니다. |

### 사용
| 기능 | 설명 |
| --- | --- |
| 매장에서 사용 | 화면 밝기를 최대로 올리고 꺼지지 않게 유지한 채, 인식한 바코드·QR을 선명하게 다시 그려 보여줍니다. |
| 금액권 잔액 | 사용한 금액을 기록하면 잔액과 사용 내역이 자동으로 관리되고, 잔액이 0이 되면 사용 완료로 이동합니다. |
| 근처 매장 · 공유 | 브랜드로 지도 검색을 열거나 기프티콘 이미지를 다른 사람에게 공유합니다. |
| 여러 개 선택 | 목록에서 길게 눌러 여러 항목을 한 번에 사용 완료하거나 삭제합니다. |
| 되돌리기 · 휴지통 | 사용 완료와 삭제는 바로 되돌릴 수 있고, 삭제한 항목은 30일 동안 휴지통에 보관됩니다. |

### 관리
| 기능 | 설명 |
| --- | --- |
| 스마트 알림 | 두 달 전 ~ 당일 중 원하는 시점에만 알림을 보내고, 같은 시각의 알림은 하나로 묶습니다. 탭하면 해당 기프티콘이 열립니다. |
| 주간 요약 | 매주 선택한 요일에 그 주에 만료될 기프티콘을 한 번에 알려줍니다. |
| 홈 화면 위젯 · 바로가기 | 곧 만료될 기프티콘 3개를 위젯으로 보여주고, 아이콘을 길게 눌러 `추가` · `임박`으로 바로 이동합니다. |
| 캘린더 · 리포트 | 월별 만료 일정, 절약한 금액, 사용률, 카테고리·브랜드 통계를 보여줍니다. |
| 백업 · 내보내기 | 사진을 포함한 JSON 백업을 원하는 폴더에 저장하거나 공유하고, 합치기/바꾸기로 복원합니다. 목록은 엑셀용 CSV로 내보냅니다. |
| 앱 잠금 | 4자리 PIN과 생체 인증으로 앱을 잠급니다. |
| 테마 | 시스템·라이트·다크 모드와 다섯 가지 강조 색상을 지원합니다. |

## 알림 정책

- 기본값은 **한 달 전, 일주일 전, 3일 전, 하루 전, 당일**이며 설정한 시각에 한 번씩만 보냅니다.
- 같은 시각에 알릴 기프티콘이 여러 개면 하나의 요약 알림으로 묶습니다.
- 앱을 열 때와 날짜가 바뀐 뒤 돌아올 때 예약을 다시 계산하며, 기기를 재부팅해도 예약이 유지됩니다.
- 정확한 알람 권한이 꺼져 있으면 설정 화면에서 바로 켤 수 있도록 안내합니다.

## 데이터와 업데이트

- 모든 데이터는 기기 안의 IndexedDB에 저장되며, 사진은 원본과 목록용 썸네일로 나누어 보관합니다.
- 1.x 버전에서 업데이트하면 기존 기프티콘과 사진, 알림 시각을 자동으로 옮깁니다. 이전 저장 데이터는 안전을 위해 그대로 남겨 두며, `모든 데이터 초기화` 때만 삭제됩니다.
- 옮긴 기프티콘의 사진에서 바코드를 한 번 더 찾아 선명한 바코드로 바꿔 줍니다.

## 권한 안내

| 권한 | 사용 목적 |
| --- | --- |
| 알림 | Android 13 이상에서 만료 알림을 표시합니다. |
| 정확한 알람 | 설정한 시각에 더 정확하게 알림을 전달합니다. |
| 카메라 | 기프티콘을 촬영해 등록할 때만 사용합니다. |
| 생체 인증 | 앱 잠금에서 생체 인증을 켠 경우에만 사용합니다. |

갤러리 선택은 Android 사진 선택기를 사용하므로 저장소 권한이 필요하지 않습니다.

## 기술 구성

- UI: Preact, JSX, 순수 CSS 디자인 토큰(라이트/다크), Pretendard
- 빌드: Vite 8
- 네이티브: Capacitor 8 (App, Camera, Filesystem, Haptics, Local Notifications, Share)
- 자체 Android 플러그인
  - `GiftOcr`: ML Kit 한국어 텍스트 인식 + 바코드 스캔
  - `GiftSystem`: 화면 밝기, 공유 이미지 수신, 파일 저장, 위젯 갱신, 생체 인증
- 저장소: IndexedDB
- 바코드 렌더링: JsBarcode, qrcode-generator

## 요구 사항

- Node.js와 npm
- Android Studio 또는 Android SDK
- Android 빌드용 JDK 21

## 시작하기

```bash
git clone https://github.com/BJDG-CM/gift.git
cd gift
npm install
npm run dev
```

개발 서버는 기본적으로 `http://localhost:5173`에서 실행됩니다. 자동 인식, 알림, 위젯 등 네이티브 기능은 Android 앱에서 동작합니다.

## 테스트 및 Android 빌드

```bash
# 알림 계획, 텍스트 파서, 데이터 마이그레이션·백업·통계 테스트
npm test

# 웹 번들 생성 및 Android 동기화
npm run build
npm run sync

# Android Lint와 Debug APK 빌드
cd android
./gradlew lintDebug assembleDebug
```

Windows에서는 `./gradlew` 대신 `gradlew.bat`을 사용할 수 있습니다. 빌드된 APK는 `android/app/build/outputs/apk/debug/app-debug.apk`에 생성됩니다.

기존 설치본을 데이터 손실 없이 업데이트하려면 같은 서명 키로 빌드한 APK를 `adb install -r`로 설치하세요. 앱을 삭제하면 기기 안의 데이터도 함께 삭제됩니다.

## 프로젝트 구조

```text
gift/
├─ webapp/
│  ├─ main.jsx            # 부트스트랩, 네이티브 이벤트, 알림·위젯 동기화
│  ├─ App.jsx             # 화면 라우팅과 잠금·온보딩
│  ├─ screens/            # 홈, 캘린더, 보관함, 설정, 등록·수정, 상세, 매장 사용, 리포트
│  ├─ ui/                 # 디자인 컴포넌트, 아이콘, 시트·토스트, 라우터
│  ├─ data/               # IndexedDB 저장소, 이미지 처리, 자동 인식 파이프라인
│  ├─ native/             # Capacitor 플러그인 연동과 알림 예약
│  ├─ lib/                # 순수 로직(날짜, 브랜드, 파서, 알림 계획, 백업, 통계)과 테스트
│  └─ styles/             # 디자인 토큰과 화면 스타일
├─ android/               # Capacitor Android 프로젝트와 자체 플러그인, 위젯
├─ capacitor.config.json
└─ vite.config.js
```

## 주요 명령어

| 명령어 | 설명 |
| --- | --- |
| `npm run dev` | Vite 개발 서버 실행 |
| `npm test` | 순수 로직 단위 테스트 실행 |
| `npm run build` | 배포용 웹 자산 생성 |
| `npm run sync` | 웹 자산과 플러그인을 Android 프로젝트에 동기화 |
| `npm run open:android` | Android Studio에서 프로젝트 열기 |

---

<div align="center">
  기프티콘을 잊지 않고 사용하는 가장 간단한 방법
</div>
