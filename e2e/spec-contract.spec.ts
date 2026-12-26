import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import {
  BRUSH_SIZES,
  CANVAS_SIZE,
  CATEGORIES,
  LOCKABLE_BRUSH_TOOLS,
  MAX_UNDO_STEPS,
  PALETTE_36,
  STICKER_LIST,
  TOOL_LIST,
} from '../src/constants/palette';
import type { TemplateItem } from '../src/types/coloring';

const ROOT_DIR = path.resolve(process.cwd());

test.describe('spec.md 불변 계약 검증', () => {
  test('spec.md가 존재하고 수정 금지 원칙을 명시한다', () => {
    const specPath = path.join(ROOT_DIR, 'spec.md');
    expect(fs.existsSync(specPath)).toBe(true);
    const specText = fs.readFileSync(specPath, 'utf-8');
    expect(specText).toContain('Single Source of Truth');
    expect(specText).toContain('절대로 수정하지 않습니다');
  });

  test('팔레트 36색, 도구 8종, 스티커 8종, 캔버스/Undo 상수가 spec.md 계약과 일치한다', () => {
    expect(CANVAS_SIZE).toBe(1024);
    expect(MAX_UNDO_STEPS).toBe(20);
    expect(PALETTE_36).toHaveLength(36);
    expect(TOOL_LIST).toHaveLength(8);
    expect(STICKER_LIST).toHaveLength(8);
    expect(BRUSH_SIZES).toHaveLength(3);
    expect(LOCKABLE_BRUSH_TOOLS).toHaveLength(5);
    expect(CATEGORIES.map((c) => c.id)).toEqual(['all', 'classic', 'nature', 'fantasy', 'animal']);
  });

  test('public/templates/templates.json이 20개 도안(4개 카테고리×5개)과 실제 이미지 파일을 유지한다', () => {
    const templatesPath = path.join(ROOT_DIR, 'public/templates/templates.json');
    const templates = JSON.parse(fs.readFileSync(templatesPath, 'utf-8')) as TemplateItem[];

    expect(templates).toHaveLength(20);
    const counts: Record<string, number> = {};
    for (const item of templates) {
      counts[item.category] = (counts[item.category] ?? 0) + 1;
      const relImage = item.image.replace(/^\.\//, '');
      const fullImagePath = path.join(ROOT_DIR, 'public', relImage);
      expect(fs.existsSync(fullImagePath), `Missing template image: ${relImage}`).toBe(true);
    }
    expect(counts).toEqual({ classic: 5, nature: 5, fantasy: 5, animal: 5 });
  });
});
