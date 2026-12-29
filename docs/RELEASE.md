# 배포

## 1. 서명 키 (처음 한 번)

```bash
keytool -genkeypair -v -keystore release.jks -alias gift -keyalg RSA -keysize 4096 -validity 10000
```

키와 비밀번호는 저장소 밖의 안전한 곳에 두 벌 이상 보관하세요. 잃어버리면 이미 설치된 앱을 업데이트할 수 없습니다.

> **2.x 사용자 주의**: 2.x APK는 디버그 키로 서명됐습니다. 새 키로 서명한 3.0은 그 위에 설치되지 않습니다. 기존 사용자는 2.x에서 백업 파일을 저장하고, 앱을 삭제한 뒤 3.0을 설치해 복원해야 합니다.

## 2. 키 연결

내 컴퓨터에서 빌드할 때는 `android/keystore.properties`를 만듭니다. Git에는 올라가지 않습니다.

```properties
RELEASE_STORE_FILE=/절대/경로/release.jks
RELEASE_STORE_PASSWORD=...
RELEASE_KEY_ALIAS=gift
RELEASE_KEY_PASSWORD=...
```

GitHub Actions에서 빌드할 때는 저장소 Secrets에 `RELEASE_KEYSTORE_BASE64`(`base64 -w0 release.jks`의 결과), `RELEASE_STORE_PASSWORD`, `RELEASE_KEY_ALIAS`, `RELEASE_KEY_PASSWORD`를 등록합니다.

키가 없으면 release 빌드도 디버그 키로 서명하고 경고를 표시합니다. 이 파일은 배포하지 마세요.

## 3. 새 버전

1. `package.json`의 `version`과 `android/app/build.gradle`의 `versionCode`를 올립니다. 앱에 보이는 버전은 `package.json`을 따릅니다.
2. `CHANGELOG.md`를 정리합니다.
3. `npm run check`와 `npm run e2e`를 실행합니다.
4. `v3.0.0` 형식의 태그를 올립니다. Actions가 서명한 APK와 AAB로 릴리스 초안을 만듭니다.

## 4. 실제 기기에서 확인할 것

자동 테스트는 웹 화면만 다룹니다. 다음은 기기에서 직접 확인하세요.

- 2.x 위에 업데이트했을 때 기프티콘, 사진, PIN이 그대로인지(같은 키로 서명한 빌드)
- 사진 선택, 촬영, 카카오톡 공유로 등록하고 자동 인식되는지
- 매장 리더기로 바코드가 읽히는지
- 알림이 오고, 누르면 해당 기프티콘이 열리는지
- 위젯 추가, 크기 조절, 앱 잠금 시 내용 가림
- 생체 인증, 최근 앱 화면 가림
- 백업 저장과 복원
