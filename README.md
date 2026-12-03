# 상식 비틀기 매거진 (san-magazine)

Google Drive의 **상식 비틀기 매거진** 폴더에 매일 아침 발행되는 HTML 매거진을 **GitHub Pages 단일 웹 매거진**으로 자동 누적하고, **PC와 모바일 모두 쾌적한 가독성**으로 읽을 수 있도록 구성한 프로젝트입니다.

- **저장소**: `https://github.com/sankim87/san-magazine`
- **매거진 사이트 주소 (배포 후)**: `https://sankim87.github.io/san-magazine/`

---

## 주요 기능

- **매일 자동 누적 아카이브**: Google Apps Script가 매일 오전 **08:15 / 09:00 (KST)**에 드라이브 폴더와 `상식 비틀기 매거진 DB` 시트를 읽어 새 호수를 자동 반영합니다.
- **PC · 모바일 양방향 최적화**:
  - PC에서 65px 이상으로 과도하게 커지던 제목·본문과 무제한 가로폭을 에디토리얼 컬럼(`740px / 920px / 1120px`)과 균형 잡힌 폰트 크기로 자동 보정합니다.
  - 상단 툴바에서 **`가-` / `가+` 글자 크기**, **PC 본문 폭(`좁게`/`보통`/`넓게`)**, **`원본` 스타일 비교 토글**을 바로 조작할 수 있습니다.
- **매거진 포털 경험**: 최신 호 히어로 커버, 기존 상식 vs 비틀기 아이디어 비교, 분야별 필터, 키워드 검색, 읽음 표시·북마크(브라우저 로컬 저장).

---

## 5분 초기 세팅 가이드

### 1단계. 로컬 프로젝트를 GitHub에 푸시하기

프로젝트 폴더(`C:\Users\사용자\.gemini\antigravity\scratch\san-magazine`)에서 터미널을 열고 아래 명령을 실행하세요.

```bash
git push -u origin main
```

---

### 2단계. GitHub Pages 켜기

1. 브라우저에서 `https://github.com/sankim87/san-magazine/settings/pages` 로 이동합니다.
2. **Build and deployment → Source**를 `Deploy from a branch`로 선택합니다.
3. **Branch**를 `main` / `/(root)`로 선택하고 **Save**를 누릅니다.
4. 약 1~2분 뒤 `https://sankim87.github.io/san-magazine/` 로 접속할 수 있습니다.

---

### 3단계. GitHub Fine-grained 토큰 발급

Google Apps Script가 이 저장소에 새 매거진 파일을 자동으로 올릴 수 있도록 전용 토큰 1개를 만듭니다.

1. GitHub 우측 상단 프로필 → **Settings** → 좌측 하단 **Developer settings** → **Personal access tokens** → **Fine-grained tokens** → **Generate new token**
2. 다음 항목만 설정합니다:
   - **Token name**: `san-magazine-sync`
   - **Expiration**: 원하는 기간(예: `1 year` 또는 `No expiration`)
   - **Repository access**: `Only select repositories` → **`sankim87/san-magazine`** 선택
   - **Permissions → Repository permissions → Contents**: **`Read and write`** 선택
3. **Generate token** 클릭 후 발급된 토큰(`github_pat_...`)을 복사해 둡니다.

---

### 4단계. Google Apps Script 연결 및 기존 호수 가져오기

1. [Google Apps Script](https://script.google.com)에 접속해 **새 프로젝트**를 만듭니다 (이름 예: `상식 비틀기 자동 발행`).
2. 기본 `Code.gs` 내용을 모두 지우고, 이 저장소의 [`apps-script/sync.gs`](./apps-script/sync.gs) 전체 코드를 복사·붙여넣기 한 뒤 저장(`Ctrl+S`)합니다.
3. 좌측 메뉴 **프로젝트 설정(톱니바퀴)** → 맨 아래 **스크립트 속성** → **스크립트 속성 추가**:
   - **속성**: `GITHUB_TOKEN`
   - **값**: 3단계에서 복사한 토큰
   - **스크립트 속성 저장** 클릭
4. 다시 좌측 메뉴 **편집기(</>)**로 돌아와 상단 함수 드롭다운에서:
   - **`testConnection`** 선택 → **실행** 클릭 → 구글 계정 권한 승인 진행 (`고급 → 안전하지 않음(으)로 이동`은 본인 스크립트이므로 정상) → 로그에 폴더/시트/저장소 연결 성공 확인
   - **`syncMagazines`** 선택 → **실행** 클릭 → 기존 `001`~`004`호가 `issues/`와 `data/issues.json`에 즉시 업로드됨
   - **`setupDailyTriggers`** 선택 → **실행** 클릭 → 매일 오전 8시 15분 / 9시 자동 동기화 등록 완료!

---

## 모바일에서 앱처럼 보기 (홈 화면에 추가)

- **iPhone (Safari)**: `https://sankim87.github.io/san-magazine/` 접속 → 하단 **공유** 버튼 → **홈 화면에 추가**
- **Android (Chrome)**: 사이트 접속 → 우측 상단 **⋮ 메뉴** → **홈 화면에 추가** (또는 **앱 설치**)

---

## 폰트 크기 / 레이아웃 커스터마이징

PC 또는 모바일 폰트 크기를 미세 조정하고 싶다면 [`assets/reader-override.css`](./assets/reader-override.css)를 수정하면 모든 호수(`001`호~최신 호)에 즉시 일괄 적용됩니다.
