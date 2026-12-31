import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import {
  BRUSH_SIZES,
  CANVAS_SIZE,
  CATEGORIES,
  EFFECT_LABELS,
  LOCKABLE_BRUSH_TOOLS,
  MAX_UNDO_STEPS,
  PALETTE_36,
  STICKER_LIST,
  TOOL_LIST,
} from '../src/constants/palette';
import type { TemplateItem } from '../src/types/coloring';
import { BACKUP_APP_ID, BACKUP_SCHEMA_VERSION } from '../src/utils/backup';

// 모든 기대값은 spec.md 본문에서 파싱하므로, spec.md와 구현 중 어느 쪽이 어긋나도 실패한다.
const ROOT_DIR = path.resolve(process.cwd());
const readText = (rel: string) => fs.readFileSync(path.join(ROOT_DIR, rel), 'utf-8');
const SPEC = readText('spec.md');

function specLine(marker: string): string {
  const line = SPEC.split('\n').find((l) => l.includes(marker));
  if (!line) throw new Error(`spec.md에서 계약 항목을 찾지 못했습니다: ${marker}`);
  return line;
}

function mustMatch(text: string, pattern: RegExp, label: string): RegExpMatchArray {
  const match = text.match(pattern);
  if (!match) throw new Error(`spec.md에서 계약 항목을 찾지 못했습니다: ${label}`);
  return match;
}

function backtickItems(text: string): string[] {
  return [...text.matchAll(/`([^`]+)`/g)].map((m) => m[1]);
}

function parenItems(line: string): string[] {
  const inner = mustMatch(line, /\(((?:`[^`]+`(?:,\s*)?)+)\)/, line)[1];
  return backtickItems(inner);
}

test.describe('spec.md 불변 계약 검증', () => {
  test('spec.md가 존재하고 수정 금지 원칙을 명시한다', () => {
    expect(SPEC).toContain('Single Source of Truth');
    expect(SPEC).toContain('절대로 수정하지 않습니다');
  });

  test('캔버스 크기·Undo 단계·팔레트 색 수가 spec.md 3.2절과 일치한다', () => {
    const [, canvasSize] = mustMatch(SPEC, /`CANVAS_SIZE = (\d+)`/, 'CANVAS_SIZE');
    const [, undoSteps] = mustMatch(SPEC, /`MAX_UNDO_STEPS = (\d+)`/, 'MAX_UNDO_STEPS');
    const [, paletteCount] = mustMatch(SPEC, /`PALETTE_36` \*\*(\d+)색/, 'PALETTE_36');

    expect(CANVAS_SIZE).toBe(Number(canvasSize));
    expect(MAX_UNDO_STEPS).toBe(Number(undoSteps));
    expect(PALETTE_36).toHaveLength(Number(paletteCount));
    expect(new Set(PALETTE_36.map((c) => c.hex.toUpperCase())).size).toBe(PALETTE_36.length);
    expect(new Set(PALETTE_36.map((c) => c.name.trim()).filter(Boolean)).size).toBe(PALETTE_36.length);
  });

  test('도구·선 안쪽 잠금·스티커·붓 굵기 구성이 spec.md 3.2절과 일치한다', () => {
    const toolLine = specLine('`TOOL_LIST`');
    const toolCount = Number(mustMatch(toolLine, /\*\*(\d+)종\*\*/, 'TOOL_LIST 개수')[1]);
    expect(TOOL_LIST).toHaveLength(toolCount);
    expect(TOOL_LIST.map((t) => t.id)).toEqual(parenItems(toolLine));

    const lockLine = specLine('`LOCKABLE_BRUSH_TOOLS`');
    const lockCount = Number(mustMatch(lockLine, /`LOCKABLE_BRUSH_TOOLS` (\d+)종/, '잠금 도구 개수')[1]);
    const lockTools = backtickItems(lockLine.split('`LOCKABLE_BRUSH_TOOLS`')[1]);
    expect(LOCKABLE_BRUSH_TOOLS).toHaveLength(lockCount);
    expect(LOCKABLE_BRUSH_TOOLS).toEqual(lockTools);

    const [, lockDefault] = mustMatch(lockLine, /기본값은 `(true|false)`/, '선 안쪽 잠금 기본값');
    expect(readText('src/App.tsx')).toContain(
      `const [isRegionLockOn, setIsRegionLockOn] = useState<boolean>(${lockDefault});`
    );

    const stickerLine = specLine('`STICKER_LIST`');
    expect(STICKER_LIST).toHaveLength(Number(mustMatch(stickerLine, /\*\*(\d+)종\*\*/, 'STICKER_LIST')[1]));
    expect(new Set(STICKER_LIST.map((s) => s.id)).size).toBe(STICKER_LIST.length);

    const brushLine = specLine('`BRUSH_SIZES`');
    expect(BRUSH_SIZES).toHaveLength(Number(mustMatch(brushLine, /\*\*(\d+)단계\*\*/, 'BRUSH_SIZES')[1]));
    expect(BRUSH_SIZES.map((b) => b.key)).toEqual(parenItems(brushLine));
  });

  test('카테고리 구성과 templates.json 도안 수·카테고리별 분포·이미지 파일이 spec.md 3.1절과 일치한다', () => {
    const categoryLine = specLine('세부 카테고리(');
    const [, allId] = mustMatch(categoryLine, /`([a-z]+)`\(전체\)/, '전체 카테고리');
    const subCategories = parenItems(categoryLine.split('세부 카테고리')[1]);
    expect(CATEGORIES.map((c) => c.id)).toEqual([allId, ...subCategories]);

    const expectedCounts: Record<string, number> = {};
    for (const match of categoryLine.matchAll(/`([a-z]+)`:\s*(\d+)개/g)) {
      expectedCounts[match[1]] = Number(match[2]);
    }
    expect(Object.keys(expectedCounts)).toEqual(subCategories);

    const totalTemplates = Number(mustMatch(SPEC, /총 \*\*(\d+)개 도안\*\*/, '총 도안 수')[1]);
    const templates = JSON.parse(readText('public/templates/templates.json')) as TemplateItem[];
    expect(templates).toHaveLength(totalTemplates);
    expect(new Set(templates.map((t) => t.id)).size).toBe(templates.length);

    const counts: Record<string, number> = {};
    const validEffects = new Set(Object.keys(EFFECT_LABELS));
    const registeredFiles = new Set<string>();
    for (const item of templates) {
      counts[item.category] = (counts[item.category] ?? 0) + 1;
      expect(validEffects.has(item.effect), `알 수 없는 마법 효과: ${item.id} -> ${item.effect}`).toBe(
        true
      );
      const relImage = item.image.replace(/^\.\//, '');
      expect(fs.existsSync(path.join(ROOT_DIR, 'public', relImage)), `도안 이미지 누락: ${relImage}`).toBe(
        true
      );
      registeredFiles.add(path.basename(relImage));
    }
    expect(counts).toEqual(expectedCounts);

    const diskPngs = fs
      .readdirSync(path.join(ROOT_DIR, 'public', 'templates'))
      .filter((f) => f.endsWith('.png'))
      .sort();
    expect(diskPngs).toEqual([...registeredFiles].sort());
  });

  test('templates.json 로드 실패 시 대체 도안 개수가 spec.md와 일치한다', () => {
    const [, fallbackCount] = mustMatch(SPEC, /`FALLBACK_TEMPLATES`\((\d+)개\)/, 'FALLBACK_TEMPLATES');
    const appSource = readText('src/App.tsx');
    const fallbackBlock = mustMatch(
      appSource,
      /const FALLBACK_TEMPLATES: TemplateItem\[\] = \[([\s\S]*?)\n\];/,
      'App.tsx FALLBACK_TEMPLATES'
    )[1];
    expect([...fallbackBlock.matchAll(/\bid: '/g)]).toHaveLength(Number(fallbackCount));
  });

  test('JSON 백업 스키마 계약이 spec.md 3.3절과 일치한다', () => {
    const [, appId] = mustMatch(SPEC, /`BACKUP_APP_ID = '([^']+)'`/, 'BACKUP_APP_ID');
    const [, schemaVersion] = mustMatch(
      SPEC,
      /`BACKUP_SCHEMA_VERSION = (\d+)`/,
      'BACKUP_SCHEMA_VERSION'
    );

    expect(BACKUP_APP_ID).toBe(appId);
    expect(BACKUP_SCHEMA_VERSION).toBe(Number(schemaVersion));
  });

  test('페이지 전체 확대 차단 및 캔버스 내부 전용 핀치 줌 계약이 spec.md 3.2절과 일치한다', () => {
    const [, minZoom] = mustMatch(SPEC, /`MIN_ZOOM = (\d+(?:\.\d+)?)`/, 'MIN_ZOOM');
    const [, maxZoom] = mustMatch(SPEC, /`MAX_ZOOM = (\d+(?:\.\d+)?)`/, 'MAX_ZOOM');

    const canvasSource = readText('src/components/ColoringCanvas.tsx');
    expect(canvasSource).toContain(`const MIN_ZOOM = ${minZoom};`);
    expect(canvasSource).toContain(`const MAX_ZOOM = ${maxZoom};`);
    expect(canvasSource).toContain('aria-label="원래 크기로"');

    const appSource = readText('src/App.tsx');
    expect(appSource).toContain("addEventListener('gesturestart'");
    expect(appSource).toContain("addEventListener('gesturechange'");
    expect(appSource).toContain("addEventListener('gestureend'");
    expect(appSource).toContain("addEventListener('touchmove'");
    expect(appSource).toContain("addEventListener('wheel'");

    const cssSource = readText('src/index.css');
    expect(cssSource).toMatch(/html,\s*body,\s*#root\s*\{[^}]*touch-action:\s*none;/);
    expect(cssSource).toContain('touch-action: pan-y;');
  });

  test('기술 스택(React·TS·Vite·Oxlint)과 브라우저 빌드 타깃이 spec.md 1절과 일치한다', () => {
    const pkg = JSON.parse(readText('package.json')) as {
      dependencies: Record<string, string>;
      devDependencies: Record<string, string>;
      scripts: Record<string, string>;
    };
    const [, reactMajor, tsMajor, viteMajor] = mustMatch(
      SPEC,
      /React (\d+), TypeScript (\d+), Vite (\d+), Oxlint/,
      '기술 스택 버전'
    );
    const majorOf = (range: string | undefined, name: string): string => {
      if (!range) throw new Error(`package.json에서 ${name} 의존성을 찾지 못했습니다.`);
      const m = range.match(/(\d+)/);
      if (!m) throw new Error(`${name} 버전 파싱 실패: ${range}`);
      return m[1];
    };

    expect(majorOf(pkg.dependencies.react, 'react')).toBe(reactMajor);
    expect(majorOf(pkg.devDependencies.typescript, 'typescript')).toBe(tsMajor);
    expect(majorOf(pkg.devDependencies.vite, 'vite')).toBe(viteMajor);
    expect(pkg.devDependencies.oxlint, 'oxlint devDependency 누락').toBeTruthy();
    expect(pkg.scripts.lint).toContain('oxlint');

    const [, expectedTargets] = mustMatch(SPEC, /`build\.target: \[([^\]]+)\]`/, '브라우저 타깃');
    const viteConfig = readText('vite.config.ts');
    const [, actualTargets] = mustMatch(viteConfig, /target: \[([^\]]+)\]/, 'vite.config.ts target');
    const normalize = (s: string) => s.split(',').map((t) => t.trim().replace(/'/g, ''));
    expect(normalize(actualTargets)).toEqual(normalize(expectedTargets));
  });

  test('IndexedDB 우선 저장·localStorage 경량 인덱스·모달 Escape 계약이 spec.md 3.3절과 일치한다', () => {
    const storageSource = readText('src/utils/storage.ts');
    const [, dbName] = mustMatch(SPEC, /`DB_NAME = '([^']+)'`/, 'IndexedDB DB_NAME');
    const [, storeName] = mustMatch(SPEC, /`STORE_NAME = '([^']+)'`/, 'IndexedDB STORE_NAME');
    const [, indexKey] = mustMatch(SPEC, /`LS_INDEX_KEY = '([^']+)'`/, 'localStorage 인덱스 키');
    const [, lsPrefix] = mustMatch(SPEC, /`LS_PREFIX = '([^']+)'`/, 'localStorage 레거시 접두사');

    expect(storageSource).toContain(`const DB_NAME = '${dbName}';`);
    expect(storageSource).toContain(`const STORE_NAME = '${storeName}';`);
    expect(storageSource).toContain(`const LS_INDEX_KEY = '${indexKey}';`);
    expect(storageSource).toContain(`const LS_PREFIX = '${lsPrefix}';`);
    expect(storageSource).toContain('const savedToDb = await putDrawingInDB(drawing);');

    const modalLine = specLine('`useDialogEscape`');
    const modalNames = parenItems(modalLine);
    expect(modalNames.length).toBeGreaterThanOrEqual(3);
    for (const modalName of modalNames) {
      const rel = `src/components/${modalName}.tsx`;
      const source = readText(rel);
      expect(source, `${rel} useDialogEscape 호출 누락`).toContain('useDialogEscape(');
    }
  });

  test('Vite base 경로·초기화 확인 alertdialog·CI 품질 게이트·디렉터리 트리 및 E2E 케이스 수가 spec.md와 일치한다', () => {
    const [, expectedBase] = mustMatch(SPEC, /`base: '([^']+)'`/, 'Vite base 경로');
    expect(readText('vite.config.ts')).toContain(`base: '${expectedBase}'`);

    const resetLine = specLine('role="alertdialog"');
    const [, resetRole] = mustMatch(resetLine, /`role="([^"]+)"`/, '초기화 모달 role');
    const [, resetLabel] = mustMatch(resetLine, /`role="[^"]+"`, `([^`]+)`/, '초기화 모달 라벨');
    const resetModalSource = readText('src/components/ResetConfirmModal.tsx');
    expect(resetModalSource).toContain(`role="${resetRole}"`);
    expect(resetModalSource).toContain(`aria-label="${resetLabel}"`);

    const pkg = JSON.parse(readText('package.json')) as { scripts: Record<string, string> };
    const deployWorkflow = readText('.github/workflows/deploy.yml');
    const requiredGates = [
      mustMatch(SPEC, /`(scripts\/spec-guard\.sh)`/, 'spec-guard 스크립트')[1],
      mustMatch(SPEC, /`(npm run lint)`/, '린트 게이트')[1],
      mustMatch(SPEC, /`(npm run typecheck:e2e)`/, 'E2E 타입 검사')[1],
      mustMatch(SPEC, /`(npm run test:e2e)`/, 'E2E 테스트')[1],
      mustMatch(SPEC, /`(npm run build)`/, '프로덕션 빌드')[1],
    ];
    for (const gate of requiredGates) {
      expect(deployWorkflow, `CI 워크플로에 누락된 게이트: ${gate}`).toContain(gate);
    }
    expect(deployWorkflow).toContain('pull_request:');
    for (const scriptName of ['lint', 'typecheck:e2e', 'test:e2e', 'build']) {
      expect(pkg.scripts[scriptName], `package.json 누락 스크립트: ${scriptName}`).toBeTruthy();
    }

    // 디렉터리 트리(src/components, src/hooks, src/utils)와 실제 파일 양방향 검증
    const treeBlock = mustMatch(SPEC, /```text\n([\s\S]*?)```/, '디렉터리 트리')[1];
    const listFiles = (relDir: string, ext: string) =>
      fs
        .readdirSync(path.join(ROOT_DIR, relDir))
        .filter((f) => f.endsWith(ext))
        .sort();

    for (const file of listFiles('src/components', '.tsx')) {
      expect(treeBlock, `spec.md 디렉터리 트리에 누락된 컴포넌트: ${file}`).toContain(file);
    }
    for (const file of listFiles('src/hooks', '.ts')) {
      expect(treeBlock, `spec.md 디렉터리 트리에 누락된 훅: ${file}`).toContain(file);
    }
    for (const file of listFiles('src/utils', '.ts')) {
      const stem = file.replace(/\.ts$/, '');
      expect(treeBlock, `spec.md 디렉터리 트리에 누락된 유틸: ${stem}`).toContain(stem);
    }

    // E2E 케이스 수 스냅샷 일치 확인
    const [, expectedE2eCount] = mustMatch(
      SPEC,
      /coloring\.spec\.ts\s+#[^\n]*\((\d+)개 케이스\)/,
      'E2E 케이스 수'
    );
    const e2eSource = readText('e2e/coloring.spec.ts');
    const actualE2eCount = [...e2eSource.matchAll(/^\s{2}test\(/gm)].length;
    expect(actualE2eCount).toBe(Number(expectedE2eCount));
  });
});
