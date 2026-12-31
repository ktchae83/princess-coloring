# `princess-coloring` 시스템 기준 명세서 (`spec.md`)

> **[최우선 기준 문서 / 수정 금지 원칙]**
> - 이 파일(`spec.md`)은 `princess-coloring` 프로젝트의 **가장 중요한 기준 명세(Single Source of Truth)**입니다.
> - 향후 이 프로젝트를 수정·확장·리팩터링할 때는 **반드시 이 문서를 먼저 참조**하여 기존 아키텍처, 도안/팔레트/도구 계약, 자동 저장 정책, CI/CD 품질 게이트를 준수해야 합니다.
> - **사용자의 명시적인 수정 요청이 없는 한, 이 파일(`spec.md`)은 절대로 수정하지 않습니다.**

---

## 1. 프로젝트 개요 및 기술 스택

- **프로젝트명:** `princess-coloring` (프린세스 컬러링 — 유아·어린이용 웹 색칠놀이 및 마법 애니메이션 갤러리 앱)
- **핵심 용도:**
  - 48종 공주·자연·판타지·동물친구·요정 도안을 36색 팔레트와 8종 도구로 자유롭게 색칠
  - 선 안쪽만 칠하기(영역 잠금), 20단계 뒤로 가기(Undo), IndexedDB 우선 자동 저장·복원 지원
  - 완성 후 "움직여라 마법 효과" 애니메이션 재생 및 "내 작품 전시관(갤러리)" 저장·감상·이미지 내보내기 제공
- **기술 스택:**
  - React 19, TypeScript 7, Vite 8, Oxlint (`npm run lint`)
  - E2E·계약 테스트: `@playwright/test` (`npm run typecheck:e2e`, `npm run test:e2e`)
- **브라우저 호환 및 배포 타깃 (`vite.config.ts`):**
  - `base: './'` (GitHub Pages 서브패스 및 경로 이식성 유지)
  - `build.target: ['es2020', 'chrome87', 'edge88', 'firefox78', 'safari14']` (구형 아이패드/태블릿 호환 유지)
- **저장소 및 배포:** `git@github.com:ktchae83/princess-coloring.git` (`main` 푸시 시 GitHub Actions로 `spec-guard` → 린트 → E2E 타입체크 → Playwright E2E → 빌드 → GitHub Pages 자동 배포; `pull_request`에서는 배포 없이 전체 검증 게이트만 실행)

---

## 2. 디렉터리 및 모듈 구조

```text
princess-coloring/
├── spec.md                              # [최우선 기준 명세] 임의 수정 금지
├── README.md                            # 프로젝트 안내 및 실행·검증 가이드
├── GEMINI.md                            # 로컬 운영·배포 가이드 (Git 제외)
├── .oxlintrc.json                       # Oxlint 설정
├── package.json / vite.config.ts        # 패키지 및 빌드 설정 (base: './', safari14 타깃)
├── tsconfig.json / tsconfig.app.json / tsconfig.node.json / tsconfig.e2e.json
├── playwright.config.ts                 # Playwright E2E 테스트 설정
├── .githooks/commit-msg                 # 로컬 spec.md 무단 수정 차단 훅
├── scripts/spec-guard.sh                # CI spec.md 무단 수정 차단 스크립트
├── .github/workflows/deploy.yml         # CI/CD (spec-guard → oxlint → typecheck:e2e → E2E → build → Pages)
├── public/templates/
│   ├── templates.json                   # 48개 도안 메타데이터 (기존 4개 카테고리 × 10개 + 요정 8개)
│   └── *.png                            # 도안 선화 이미지
├── src/
│   ├── main.tsx / index.css             # 엔트리포인트 및 전역 스타일
│   ├── App.tsx                          # 메인 상태, 도안 전환, 전역 줌 방어, 자동 저장, 모달 오케스트레이션
│   ├── constants/palette.ts             # CANVAS_SIZE(1024), MAX_UNDO_STEPS(20), PALETTE_36, TOOL_LIST(8), STICKER_LIST(8)
│   ├── types/coloring.ts                # 도메인 타입 (CategoryType, EffectType, ToolType, TemplateItem, SavedDrawing)
│   ├── hooks/
│   │   └── useDialogEscape.ts           # 모달 공통 Escape 키 닫기 훅
│   ├── components/
│   │   ├── TopBar.tsx                   # 상단 네비게이션 (이전/다음 도안, 도안 고르기, 갤러리, 음소거)
│   │   ├── ColoringCanvas.tsx           # 1024×1024 캔버스, 선 안쪽 잠금, 페인트통, 스티커, Undo 스택, 핀치 줌·팬
│   │   ├── ToolPanel.tsx                # 36색 6×6 팔레트, 8종 도구, 굵기 3단계, 스티커 4×2 그리드
│   │   ├── TemplateModal.tsx            # 도안 선택 모달 (카테고리 필터, Escape 닫기)
│   │   ├── GalleryModal.tsx             # 내 작품 전시관 (완성 작품 감상, 사진 저장, 이어서 칠하기, JSON 백업/복원, Escape 닫기)
│   │   ├── ResetConfirmModal.tsx        # 그림 초기화 확인 alertdialog (Escape 닫기)
│   │   ├── MagicOverlay.tsx             # 마법 효과 오버레이
│   │   └── PuppetCanvas.tsx             # 움직이는 파츠 애니메이션 캔버스
│   └── utils/                           # drawingEngine, floodFill, storage, backup, exportImage, sound, speech, templatePreloader
└── e2e/
    ├── coloring.spec.ts                 # 핵심 사용자 시나리오 E2E 테스트 (11개 케이스)
    └── spec-contract.spec.ts            # spec.md 불변 계약 교차 검증 테스트
```

---

## 3. 핵심 도메인 불변 계약

### 3.1 도안 및 카테고리 (`public/templates/templates.json`, `src/constants/palette.ts`)
- `public/templates/templates.json`은 총 **48개 도안**을 유지한다.
- 카테고리는 `all`(전체) + 5개 세부 카테고리(`classic`, `nature`, `fantasy`, `animal`, `fairy`)로 구성되며, 카테고리별 도안 수는 `classic`: 10개, `nature`: 10개, `fantasy`: 10개, `animal`: 10개, `fairy`: 8개다.
- `templates.json` 로드 실패 시 `FALLBACK_TEMPLATES`(4개)로 안전하게 폴백한다.

### 3.2 캔버스, 팔레트, 도구 및 스티커 (`src/constants/palette.ts`)
- 논리 캔버스 크기: `CANVAS_SIZE = 1024`
- 최대 Undo 단계: `MAX_UNDO_STEPS = 20`
- 단일 뷰 팔레트: `PALETTE_36` **36색 (6×6 그리드, 페이지네이션 없음)**
- 도구 목록: `TOOL_LIST` **8종** (`brush`, `crayon`, `spray`, `glitter`, `rainbow`, `bucket`, `sticker`, `eraser`)
- 선 안쪽 잠금(`isRegionLockOn`) 기본값은 `true`이며, `LOCKABLE_BRUSH_TOOLS` 5종(`brush`, `crayon`, `spray`, `glitter`, `rainbow`)에 적용된다.
- 스티커 목록: `STICKER_LIST` **8종** (4×2 그리드)
- 붓 굵기: `BRUSH_SIZES` **3단계** (`thin`, `medium`, `thick`)
- 페이지 전체 확대 차단 및 캔버스 내부 전용 핀치 줌·팬:
  - 전역(`src/App.tsx`, `src/index.css`)에서 `gesturestart`/`gesturechange`/`gestureend`, 2손가락 `touchmove`, `ctrl+wheel` 브라우저 확대를 차단하고 `html, body, #root`에 `touch-action: none`을 적용한다 (스크롤이 필요한 모달 목록·모바일 도구 패널은 `touch-action: pan-y` 유지).
  - 색칠 영역(`ColoringCanvas.tsx`) 내부에서만 두 손가락 핀치 줌(`MIN_ZOOM = 1`, `MAX_ZOOM = 3.5`) 및 드래그 이동(팬)을 지원하며, 핀치 시작 시 첫 손가락으로 찍힌 진행 중 획을 자동 취소한다.
  - 확대 상태에서는 `"원래 크기로"` 원터치 복구 버튼을 표시하며, 도안 전환 및 마법 애니메이션 재생 시 자동으로 100%로 복원한다.

### 3.3 자동 저장, 모달 접근성, 초기화 및 마법 갤러리
- 대용량 그림 작업 내용은 동일 오리진(`localStorage` 5MB 쿼터) 보호를 위해 IndexedDB(`DB_NAME = 'princess-coloring-db'`, `STORE_NAME = 'drawings'`)에 우선 저장하고, `localStorage`에는 경량 활성 인덱스(`LS_INDEX_KEY = 'princess-coloring:v2:index'`)만 유지한다. 기존 `localStorage` 대용량 키(`LS_PREFIX = 'princess-coloring:v2:drawing:'`)는 로드 시 IndexedDB로 자동 이관·삭제하며, IndexedDB 불가 환경에서는 `localStorage` 경량 압축(WebP/JPEG) 저장으로 폴백한다.
- 모든 모달(`TemplateModal`, `GalleryModal`, `ResetConfirmModal`)은 `useDialogEscape` 훅을 통해 `Escape` 키 닫기를 지원한다.
- 초기화 버튼은 즉시 삭제하지 않고 반드시 확인 모달(`role="alertdialog"`, `그림 초기화 확인`)을 거쳐 취소/확인을 분기한다.
- "움직여라 마법 효과" 실행 시 해당 도안이 완성 작품으로 마킹되어 "내 작품 전시관"에 표시되며, 목록 보기와 "이어서 칠하기"를 지원한다.
- 내 작품 전시관에서는 자동 저장을 유지한 채 전체 작품을 JSON 백업 파일(`BACKUP_APP_ID = 'princess-coloring'`, `BACKUP_SCHEMA_VERSION = 1`)로 내보내고, 불러오기 시 도안별 최신 `updatedAt` 기준으로 병합 복원한다.
- 내 작품 전시관 상세 보기에서도 색칠 레이어와 외곽선 도안을 합성한 PNG 사진 저장을 지원한다.

---

## 4. 품질 게이트 및 배포 절차

1. **명세 변경 가드:** `.githooks/commit-msg` 및 `scripts/spec-guard.sh`로 승인 표식(`[spec-approved]`) 없는 `spec.md` 수정 차단
2. **린트:** `npm run lint` (`oxlint`) 통과
3. **E2E 타입 검사:** `npm run typecheck:e2e` (`tsc -p tsconfig.e2e.json`) 통과
4. **E2E 및 스펙 계약 테스트:** `npm run test:e2e` (`playwright test`) 전체 통과
5. **타입 체크 및 프로덕션 빌드:** `npm run build` (`tsc -b && vite build`) 통과
6. **배포:** `main` 브랜치 푸시 시 `.github/workflows/deploy.yml`이 위 품질 게이트 통과 후 빌드하여 GitHub Pages로 배포한다 (`pull_request`에서는 배포 제외하고 전체 검증 게이트 실행, 실패 시 `playwright-report` 아티팩트 업로드).
