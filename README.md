# 프린세스 컬러링 (`princess-coloring`)

유아·어린이용 웹 색칠놀이 및 마법 애니메이션 갤러리 앱입니다.  
프로젝트의 아키텍처·도메인 불변 계약·품질 게이트는 [`spec.md`](./spec.md)를 단일 기준 명세(SSOT)로 따릅니다.

## 주요 기능
- **48종 도안 & 36색 단일 뷰 팔레트:** 클래식·자연·판타지·동물친구·요정 5개 카테고리 48개 도안과 6×6 36색 원형 팔레트, 8종 도구(붓·크레용·뿌리기·반짝이·무지개·페인트통·스티커·지우개)를 제공합니다.
- **선 안쪽 잠금 & 캔버스 전용 핀치 줌·팬:** 외곽선 내부에만 칠해지는 마법 붓, 20단계 뒤로 가기(Undo), 캔버스 내부 전용 1~3.5배 확대·이동 및 페이지 전체 확대 차단·축소 탈출구를 지원합니다.
- **마법 애니메이션 & 내 작품 전시관:** 완성 작품 관절 애니메이션·마법 효과, PNG 사진 저장, IndexedDB 우선 자동 저장(오리진 `localStorage` 쿼터 보호), 전체 작품 JSON 백업·복원을 제공합니다.

## 로컬 실행
```bash
npm install
npm run dev
```

## 검증 및 빌드
```bash
npm run lint
npm run typecheck:e2e
npm run test:e2e
npm run build
```

## 배포
`main` 브랜치에 푸시하면 `.github/workflows/deploy.yml`이 `spec-guard` → 린트 → E2E 타입체크 → Playwright E2E → 빌드를 모두 통과한 뒤 GitHub Pages로 자동 배포합니다.
