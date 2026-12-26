import { expect, Page, test } from '@playwright/test';

async function waitForTemplateReady(page: Page) {
  await expect(page.locator('.canvas-loading-overlay')).toBeHidden({ timeout: 10_000 });
}

async function countNonWhitePixels(page: Page): Promise<number> {
  return page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('.drawing-canvas-layer');
    if (!canvas) throw new Error('Drawing canvas not found');
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context not available');
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let count = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] < 250 || data[i + 1] < 250 || data[i + 2] < 250) {
        count++;
      }
    }
    return count;
  });
}

async function paintStrokeOnCanvas(page: Page) {
  const canvas = page.locator('.drawing-canvas-layer');
  const box = await canvas.boundingBox();
  if (!box) throw new Error('Canvas bounding box not found');

  const startX = box.x + box.width * 0.15;
  const startY = box.y + box.height * 0.15;
  const endX = box.x + box.width * 0.25;
  const endY = box.y + box.height * 0.2;

  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(endX, endY, { steps: 6 });
  await page.mouse.up();
}

test.describe('프린세스 컬러링 E2E', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await waitForTemplateReady(page);
  });

  test('초기 로드 시 20개 도안, 36색 팔레트, 8종 도구가 정상 표시된다', async ({ page }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    await expect(page.locator('.template-index-badge')).toHaveText('1 / 20');
    await expect(page.locator('.palette-grid-6x6 .color-swatch-btn')).toHaveCount(36);
    await expect(page.locator('.tools-grid .tool-btn')).toHaveCount(8);
    await expect(page.getByRole('button', { name: '뒤로 가기' })).toBeDisabled();
    expect(pageErrors).toEqual([]);
  });

  test('이전/다음 버튼 및 도안 선택 모달(카테고리 필터)로 도안을 전환할 수 있다', async ({ page }) => {
    await page.getByRole('button', { name: '다음 도안' }).click();
    await expect(page.locator('.template-index-badge')).toHaveText('2 / 20');

    await page.getByRole('button', { name: '이전 도안' }).click();
    await expect(page.locator('.template-index-badge')).toHaveText('1 / 20');

    await page.getByRole('button', { name: '도안 고르기' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('.template-card')).toHaveCount(20);

    await dialog.getByRole('tab', { name: /동물친구/ }).click();
    await expect(dialog.locator('.template-card')).toHaveCount(5);

    const firstFilteredCard = dialog.locator('.template-card').first();
    const selectedTitle = await firstFilteredCard.locator('.template-card-title').innerText();
    await firstFilteredCard.click();

    await expect(dialog).toBeHidden();
    await expect(page.locator('.template-title-text')).toHaveText(selectedTitle);
  });

  test('캔버스 색칠, 뒤로 가기(Undo), 페인트통 채우기 및 새로고침 후 자동 저장 복원이 동작한다', async ({
    page,
  }) => {
    expect(await countNonWhitePixels(page)).toBe(0);

    // 붓으로 칠하기
    await page.getByRole('button', { name: '굵게' }).click();
    await paintStrokeOnCanvas(page);

    const afterBrushPixels = await countNonWhitePixels(page);
    expect(afterBrushPixels).toBeGreaterThan(0);

    const undoBtn = page.getByRole('button', { name: '뒤로 가기' });
    await expect(undoBtn).toBeEnabled();
    await expect(undoBtn.locator('.undo-count-pill')).toHaveText('1');

    // 뒤로 가기 실행 시 캔버스 복원
    await undoBtn.click();
    expect(await countNonWhitePixels(page)).toBe(0);
    await expect(undoBtn).toBeDisabled();

    // 페인트통으로 영역 채우기
    await page.getByRole('button', { name: '페인트통' }).click();
    await page.getByRole('button', { name: '핫 핑크' }).click();

    const canvas = page.locator('.drawing-canvas-layer');
    const box = await canvas.boundingBox();
    if (!box) throw new Error('Canvas bounding box not found');
    await page.mouse.click(box.x + box.width * 0.08, box.y + box.height * 0.08);

    const afterBucketPixels = await countNonWhitePixels(page);
    expect(afterBucketPixels).toBeGreaterThan(100);
    await expect(undoBtn.locator('.undo-count-pill')).toHaveText('1');

    // 새로고침 후 localStorage 자동 저장 복원 확인
    await page.reload();
    await waitForTemplateReady(page);
    await expect.poll(() => countNonWhitePixels(page), { timeout: 5_000 }).toBeGreaterThan(100);
  });

  test('스티커 모드 전환 및 선 안쪽 잠금 토글이 정상 동작한다', async ({ page }) => {
    const lockBtn = page.getByRole('button', { name: '선 안쪽만 칠하기' });
    await expect(lockBtn).toHaveAttribute('aria-pressed', 'true');

    await lockBtn.click();
    await expect(lockBtn).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByRole('status')).toContainText('자유롭게');

    await page.getByRole('button', { name: '스티커' }).click();
    await expect(page.locator('.sticker-grid-4x2')).toBeVisible();
    await expect(page.locator('.palette-grid-6x6')).toHaveCount(0);

    await page.getByRole('button', { name: '하트 스티커' }).click();
    const canvas = page.locator('.drawing-canvas-layer');
    const box = await canvas.boundingBox();
    if (!box) throw new Error('Canvas bounding box not found');
    await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.5);

    expect(await countNonWhitePixels(page)).toBeGreaterThan(0);
  });

  test('초기화 확인 모달에서 취소와 초기화 실행이 정상 동작한다', async ({ page }) => {
    await page.getByRole('button', { name: '굵게' }).click();
    await paintStrokeOnCanvas(page);
    expect(await countNonWhitePixels(page)).toBeGreaterThan(0);

    // 초기화 취소
    await page.getByRole('button', { name: '초기화' }).click();
    const resetDialog = page.getByRole('alertdialog', { name: '그림 초기화 확인' });
    await expect(resetDialog).toBeVisible();
    await resetDialog.getByRole('button', { name: '취소 (지우지 않기)' }).click();
    await expect(resetDialog).toBeHidden();
    expect(await countNonWhitePixels(page)).toBeGreaterThan(0);

    // 초기화 실행
    await page.getByRole('button', { name: '초기화' }).click();
    await expect(resetDialog).toBeVisible();
    await resetDialog.getByRole('button', { name: '확인 (지우기)' }).click();
    await expect(resetDialog).toBeHidden();
    await expect(page.getByRole('status')).toContainText('깨끗하게 지웠어요');
    expect(await countNonWhitePixels(page)).toBe(0);
  });

  test('움직여라 마법 효과 실행 후 내 작품 갤러리에서 완성 작품을 확인할 수 있다', async ({ page }) => {
    await page.getByRole('button', { name: '굵게' }).click();
    await paintStrokeOnCanvas(page);

    await page.getByRole('button', { name: '움직여라 마법 효과' }).click();
    await expect(page.locator('.completed-star-badge')).toBeVisible();
    await expect(page.locator('.gallery-count-pill')).toHaveText('1');

    await page.getByRole('button', { name: '내 작품 갤러리' }).click();
    const galleryDialog = page.getByRole('dialog', { name: '내 작품 전시관' });
    await expect(galleryDialog).toBeVisible();
    await expect(galleryDialog.locator('h2')).toContainText('내 작품 전시관 (1)');

    const galleryCard = galleryDialog.locator('.gallery-card');
    await expect(galleryCard).toHaveCount(1);
    await expect(galleryCard).toContainText('완성!');

    await galleryCard.click();
    await expect(galleryDialog.getByRole('button', { name: /목록으로/ })).toBeVisible();
    await expect(galleryDialog.getByRole('button', { name: /이어서 칠하기/ })).toBeVisible();
  });
});
