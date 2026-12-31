import fs from 'node:fs';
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

  test('초기 로드 시 48개 도안, 36색 팔레트, 8종 도구가 정상 표시된다', async ({ page }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    await expect(page.locator('.template-index-badge')).toHaveText('1 / 48');
    await expect(page.locator('.palette-grid-6x6 .color-swatch-btn')).toHaveCount(36);
    await expect(page.locator('.tools-grid .tool-btn')).toHaveCount(8);
    await expect(page.getByRole('button', { name: '뒤로 가기' })).toBeDisabled();
    expect(pageErrors).toEqual([]);
  });

  test('이전/다음 버튼 및 도안 선택 모달(카테고리 필터)로 도안을 전환할 수 있다', async ({ page }) => {
    await page.getByRole('button', { name: '다음 도안' }).click();
    await expect(page.locator('.template-index-badge')).toHaveText('2 / 48');

    await page.getByRole('button', { name: '이전 도안' }).click();
    await expect(page.locator('.template-index-badge')).toHaveText('1 / 48');

    await page.getByRole('button', { name: '도안 고르기' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('.template-card')).toHaveCount(48);

    await dialog.getByRole('tab', { name: /동물친구/ }).click();
    await expect(dialog.locator('.template-card')).toHaveCount(10);

    await dialog.getByRole('tab', { name: /요정/ }).click();
    await expect(dialog.locator('.template-card')).toHaveCount(8);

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
    await expect(galleryDialog.getByRole('button', { name: /사진 저장/ })).toBeVisible();
    await expect(galleryDialog.getByRole('button', { name: /이어서 칠하기/ })).toBeVisible();
  });

  test('내 작품 갤러리에서 JSON 백업 파일을 저장하고 초기화된 브라우저에서 복원할 수 있다', async ({
    page,
  }) => {
    await page.getByRole('button', { name: '굵게' }).click();
    await paintStrokeOnCanvas(page);
    await page.getByRole('button', { name: '움직여라 마법 효과' }).click();
    await expect(page.locator('.completed-star-badge')).toBeVisible();

    // 백업 JSON 파일 내보내기 검증
    await page.getByRole('button', { name: '내 작품 갤러리' }).click();
    const galleryDialog = page.getByRole('dialog', { name: '내 작품 전시관' });
    await expect(galleryDialog).toBeVisible();

    const downloadPromise = page.waitForEvent('download');
    await galleryDialog.getByRole('button', { name: '백업 파일 저장' }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^princess-coloring-backup-\d{8}\.json$/);

    const downloadPath = await download.path();
    expect(downloadPath).toBeTruthy();
    const backupText = fs.readFileSync(downloadPath!, 'utf-8');
    const parsed = JSON.parse(backupText) as {
      app: string;
      version: number;
      drawings: Array<{ templateId: string; completed: boolean; dataUrl: string }>;
    };
    expect(parsed.app).toBe('princess-coloring');
    expect(parsed.version).toBe(1);
    expect(parsed.drawings).toHaveLength(1);
    expect(parsed.drawings[0].completed).toBe(true);
    expect(parsed.drawings[0].dataUrl.startsWith('data:image/')).toBe(true);

    // localStorage 초기화 및 새로고침 시뮬레이션
    await page.evaluate(() => window.localStorage.clear());
    await page.reload();
    await waitForTemplateReady(page);
    expect(await countNonWhitePixels(page)).toBe(0);
    await expect(page.locator('.gallery-count-pill')).toHaveCount(0);

    // 빈 갤러리에서 백업 파일 불러오기
    await page.getByRole('button', { name: '내 작품 갤러리' }).click();
    await expect(galleryDialog).toBeVisible();
    await expect(galleryDialog.getByRole('button', { name: '백업 파일 저장' })).toBeDisabled();

    await galleryDialog
      .locator('input[type="file"][aria-label="백업 파일 선택"]')
      .setInputFiles(downloadPath!);

    await expect(page.getByRole('status')).toContainText('작품 1개를 복원했어요');
    await expect(galleryDialog.locator('.gallery-card')).toHaveCount(1);
    await expect(galleryDialog.locator('.gallery-card')).toContainText('완성!');

    // 잘못된 JSON 파일 업로드 시 오류 안내 및 기존 복원 작품 유지
    await galleryDialog
      .locator('input[type="file"][aria-label="백업 파일 선택"]')
      .setInputFiles({
        name: 'invalid.json',
        mimeType: 'application/json',
        buffer: Buffer.from('{"app":"other","version":1,"drawings":[]}'),
      });
    await expect(page.getByRole('status')).toContainText('프린세스 컬러링 백업 파일이 아니에요');
    await expect(galleryDialog.locator('.gallery-card')).toHaveCount(1);

    // 비래스터(SVG) dataUrl이 포함된 백업 파일은 안전하게 무시되고 기존 작품이 유지됨
    await galleryDialog
      .locator('input[type="file"][aria-label="백업 파일 선택"]')
      .setInputFiles({
        name: 'svg-payload.json',
        mimeType: 'application/json',
        buffer: Buffer.from(
          JSON.stringify({
            app: 'princess-coloring',
            version: 1,
            exportedAt: Date.now(),
            drawings: [
              {
                templateId: 'princess-unicorn',
                dataUrl: 'data:image/svg+xml;base64,PHN2Zy8+',
                updatedAt: Date.now() + 10_000,
                completed: true,
              },
            ],
          })
        ),
      });
    await expect(page.getByRole('status')).toContainText('복원할 작품이 없어요');
    await expect(galleryDialog.locator('.gallery-card')).toHaveCount(1);

    // 모달 닫은 후 캔버스에도 복원된 그림이 즉시 반영되었는지 확인
    await galleryDialog.getByRole('button', { name: '닫기' }).click();
    await expect.poll(() => countNonWhitePixels(page), { timeout: 5_000 }).toBeGreaterThan(0);
  });

  test('내 작품 갤러리 상세 보기에서 완성 작품을 PNG 사진으로 저장할 수 있다', async ({
    page,
  }) => {
    await page.getByRole('button', { name: '굵게' }).click();
    await paintStrokeOnCanvas(page);

    await page.getByRole('button', { name: '내 작품 갤러리' }).click();
    const galleryDialog = page.getByRole('dialog', { name: '내 작품 전시관' });
    await galleryDialog.locator('.gallery-card').first().click();

    const downloadPromise = page.waitForEvent('download');
    await galleryDialog.getByRole('button', { name: '작품 사진 저장' }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^공주컬러링_.+\.png$/);
    await expect(page.getByRole('status')).toContainText('사진으로 저장했어요');
  });

  test('색칠 영역 내부 두 손가락 핀치 확대/축소, 원래 크기로 복구 및 도안 전환 시 줌 초기화가 동작한다', async ({
    page,
  }) => {
    const frame = page.locator('.canvas-frame');
    const resetZoomBtn = page.getByRole('button', { name: '원래 크기로' });

    await expect(frame).toHaveAttribute('data-zoom-scale', '1.00');
    await expect(resetZoomBtn).toBeHidden();

    // 0. 캔버스 바깥에서 발생하는 브라우저 레벨 확대 제스처(ctrl+wheel)가 차단됨
    const pageWheelBlocked = await page.evaluate(() => {
      const wheelEvt = new WheelEvent('wheel', {
        bubbles: true,
        cancelable: true,
        ctrlKey: true,
        deltaY: -100,
      });
      window.dispatchEvent(wheelEvt);
      return wheelEvt.defaultPrevented;
    });
    expect(pageWheelBlocked).toBe(true);

    // 1. 두 손가락 핀치 아웃(확대) 시 캔버스 내부만 확대되고 의도치 않은 점이 남지 않음
    await page.evaluate(() => {
      const canvas = document.querySelector<HTMLCanvasElement>('.drawing-canvas-layer');
      if (!canvas) throw new Error('Drawing canvas not found');
      const rect = canvas.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;

      const dispatch = (type: string, pointerId: number, x: number, y: number) => {
        canvas.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            cancelable: true,
            pointerId,
            pointerType: 'touch',
            isPrimary: pointerId === 1,
            clientX: x,
            clientY: y,
          })
        );
      };

      dispatch('pointerdown', 1, cx - 30, cy);
      dispatch('pointerdown', 2, cx + 30, cy);
      dispatch('pointermove', 1, cx - 75, cy);
      dispatch('pointermove', 2, cx + 75, cy);
      dispatch('pointerup', 1, cx - 75, cy);
      dispatch('pointerup', 2, cx + 75, cy);
    });

    await expect(resetZoomBtn).toBeVisible();
    const zoomedScale = Number(await frame.getAttribute('data-zoom-scale'));
    expect(zoomedScale).toBeGreaterThan(2.0);
    expect(await countNonWhitePixels(page)).toBe(0);
    await expect(page.getByRole('button', { name: '뒤로 가기' })).toBeDisabled();

    // 2. 확대된 상태에서도 보이는 색칠 프레임 내부에서 1손가락 색칠이 정상 동작
    await page.getByRole('button', { name: '굵게' }).click();
    const frameBox = await frame.boundingBox();
    if (!frameBox) throw new Error('Canvas frame bounding box not found');
    await page.mouse.move(frameBox.x + frameBox.width * 0.45, frameBox.y + frameBox.height * 0.45);
    await page.mouse.down();
    await page.mouse.move(frameBox.x + frameBox.width * 0.55, frameBox.y + frameBox.height * 0.55, {
      steps: 6,
    });
    await page.mouse.up();
    expect(await countNonWhitePixels(page)).toBeGreaterThan(0);

    // 3. 색칠 영역에서 두 손가락 핀치 인(축소)으로 100%까지 축소 가능
    await page.evaluate(() => {
      const canvas = document.querySelector<HTMLCanvasElement>('.drawing-canvas-layer');
      const frameEl = document.querySelector<HTMLElement>('.canvas-frame');
      if (!canvas || !frameEl) throw new Error('Canvas or frame not found');
      const rect = frameEl.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;

      const dispatch = (type: string, pointerId: number, x: number, y: number) => {
        canvas.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            cancelable: true,
            pointerId,
            pointerType: 'touch',
            isPrimary: pointerId === 3,
            clientX: x,
            clientY: y,
          })
        );
      };

      dispatch('pointerdown', 3, cx - 100, cy);
      dispatch('pointerdown', 4, cx + 100, cy);
      dispatch('pointermove', 3, cx - 25, cy);
      dispatch('pointermove', 4, cx + 25, cy);
      dispatch('pointerup', 3, cx - 25, cy);
      dispatch('pointerup', 4, cx + 25, cy);
    });

    await expect(frame).toHaveAttribute('data-zoom-scale', '1.00');
    await expect(resetZoomBtn).toBeHidden();

    // 4. 다시 확대 후 '원래 크기로' 버튼으로 즉시 복구 및 도안 전환 시 초기화 확인
    await page.evaluate(() => {
      const frameEl = document.querySelector<HTMLElement>('.canvas-frame');
      if (!frameEl) throw new Error('Frame not found');
      const rect = frameEl.getBoundingClientRect();
      frameEl.dispatchEvent(
        new WheelEvent('wheel', {
          bubbles: true,
          cancelable: true,
          ctrlKey: true,
          deltaY: -80,
          clientX: rect.left + rect.width / 2,
          clientY: rect.top + rect.height / 2,
        })
      );
    });
    await expect(resetZoomBtn).toBeVisible();
    await resetZoomBtn.click();
    await expect(frame).toHaveAttribute('data-zoom-scale', '1.00');
    await expect(resetZoomBtn).toBeHidden();

    // 확대 상태에서 다음 도안 이동 시 자동 100% 복원
    await page.evaluate(() => {
      const frameEl = document.querySelector<HTMLElement>('.canvas-frame');
      if (!frameEl) throw new Error('Frame not found');
      const rect = frameEl.getBoundingClientRect();
      frameEl.dispatchEvent(
        new WheelEvent('wheel', {
          bubbles: true,
          cancelable: true,
          ctrlKey: true,
          deltaY: -80,
          clientX: rect.left + rect.width / 2,
          clientY: rect.top + rect.height / 2,
        })
      );
    });
    await expect(resetZoomBtn).toBeVisible();
    await page.getByRole('button', { name: '다음 도안' }).click();
    await expect(frame).toHaveAttribute('data-zoom-scale', '1.00');
    await expect(resetZoomBtn).toBeHidden();
  });

  test('브라우저 전체 확대(visualViewport > 1) 발생 시 축소 탈출구가 열리고 100% 복귀 후 다시 잠기며 고스트 포인터를 자동 복구한다', async ({
    page,
  }) => {
    // 1. 기본(100%) 상태: dblclick 차단 및 비상속 요소의 명시적 touch-action 확인
    const initialCheck = await page.evaluate(() => {
      const dblEvt = new MouseEvent('dblclick', { bubbles: true, cancelable: true });
      document.body.dispatchEvent(dblEvt);
      const topBtn = document.querySelector<HTMLElement>('.top-bar button');
      return {
        dblPrevented: dblEvt.defaultPrevented,
        topBtnTouchAction: topBtn ? window.getComputedStyle(topBtn).touchAction : '',
      };
    });
    expect(initialCheck.dblPrevented).toBe(true);
    expect(initialCheck.topBtnTouchAction).toBe('none');

    // 모달 오픈 시 고정 백드롭은 none, 스크롤 그리드 카드는 pan-y 유지 확인
    await page.getByRole('button', { name: '도안 고르기' }).click();
    const modalTouchActions = await page.evaluate(() => {
      const backdrop = document.querySelector<HTMLElement>('.modal-backdrop');
      const card = document.querySelector<HTMLElement>('.template-grid .template-card');
      return {
        backdrop: backdrop ? window.getComputedStyle(backdrop).touchAction : '',
        card: card ? window.getComputedStyle(card).touchAction : '',
      };
    });
    expect(modalTouchActions.backdrop).toBe('none');
    expect(modalTouchActions.card).toBe('pan-y');
    await page.getByRole('dialog').getByRole('button', { name: '닫기' }).click();

    // 2. 브라우저 뷰포트가 비정상 확대(scale = 1.6)된 상황 시뮬레이션 → 축소 제스처만 허용되는지 검증
    const zoomedEscapeResult = await page.evaluate(() => {
      const vv = window.visualViewport;
      if (!vv) throw new Error('visualViewport not supported');
      const originalDescriptor = Object.getOwnPropertyDescriptor(
        Object.getPrototypeOf(vv),
        'scale'
      );

      let mockedScale = 1.6;
      Object.defineProperty(vv, 'scale', {
        configurable: true,
        get: () => mockedScale,
      });

      try {
        vv.dispatchEvent(new Event('resize'));

        const zoomedAttr = document.documentElement.dataset.browserZoomed;
        const canvasEl = document.querySelector<HTMLElement>('.drawing-canvas-layer')!;
        const frameEl = document.querySelector<HTMLElement>('.canvas-frame')!;
        const canvasTouchActionWhileZoomed = window.getComputedStyle(canvasEl).touchAction;

        // 이미 확대된 상태에서 추가 확대(scale > 1, deltaY < 0, pinch-out)는 여전히 차단되어야 함
        const gestureZoomIn = Object.assign(
          new Event('gesturechange', { bubbles: true, cancelable: true }),
          { scale: 1.25 }
        );
        document.dispatchEvent(gestureZoomIn);

        const wheelZoomIn = new WheelEvent('wheel', {
          bubbles: true,
          cancelable: true,
          ctrlKey: true,
          deltaY: -80,
        });
        window.dispatchEvent(wheelZoomIn);

        // 축소 복귀 제스처(gesture scale <= 1, gestureend, wheel deltaY > 0, 두 손가락 pinch-in)는 허용되어야 함
        const gestureZoomOut = Object.assign(
          new Event('gesturechange', { bubbles: true, cancelable: true }),
          { scale: 0.75 }
        );
        document.dispatchEvent(gestureZoomOut);

        const gestureEnd = new Event('gestureend', { bubbles: true, cancelable: true });
        document.dispatchEvent(gestureEnd);

        const wheelZoomOutOnCanvas = new WheelEvent('wheel', {
          bubbles: true,
          cancelable: true,
          ctrlKey: true,
          deltaY: 80,
        });
        frameEl.dispatchEvent(wheelZoomOutOnCanvas);

        const makeTouch = (id: number, x: number, y: number) =>
          new Touch({ identifier: id, target: document.body, clientX: x, clientY: y });

        const touchStartZoomed = new TouchEvent('touchstart', {
          bubbles: true,
          cancelable: true,
          touches: [makeTouch(1, 200, 300), makeTouch(2, 400, 300)],
        });
        document.dispatchEvent(touchStartZoomed);

        const touchPinchOut = new TouchEvent('touchmove', {
          bubbles: true,
          cancelable: true,
          touches: [makeTouch(1, 150, 300), makeTouch(2, 450, 300)],
        });
        document.dispatchEvent(touchPinchOut);

        const touchPinchIn = new TouchEvent('touchmove', {
          bubbles: true,
          cancelable: true,
          touches: [makeTouch(1, 240, 300), makeTouch(2, 360, 300)],
        });
        document.dispatchEvent(touchPinchIn);

        // 100% 배율로 복귀 시 즉시 재잠금 확인
        mockedScale = 1.0;
        vv.dispatchEvent(new Event('resize'));

        const relockedAttr = document.documentElement.dataset.browserZoomed;
        const canvasTouchActionRelocked = window.getComputedStyle(canvasEl).touchAction;
        const wheelAfterRelock = new WheelEvent('wheel', {
          bubbles: true,
          cancelable: true,
          ctrlKey: true,
          deltaY: 80,
        });
        window.dispatchEvent(wheelAfterRelock);

        return {
          zoomedAttr,
          canvasTouchActionWhileZoomed,
          gestureZoomInPrevented: gestureZoomIn.defaultPrevented,
          wheelZoomInPrevented: wheelZoomIn.defaultPrevented,
          gestureZoomOutPrevented: gestureZoomOut.defaultPrevented,
          gestureEndPrevented: gestureEnd.defaultPrevented,
          wheelZoomOutOnCanvasPrevented: wheelZoomOutOnCanvas.defaultPrevented,
          touchStartZoomedPrevented: touchStartZoomed.defaultPrevented,
          touchPinchOutPrevented: touchPinchOut.defaultPrevented,
          touchPinchInPrevented: touchPinchIn.defaultPrevented,
          relockedAttr: relockedAttr ?? null,
          canvasTouchActionRelocked,
          wheelAfterRelockPrevented: wheelAfterRelock.defaultPrevented,
        };
      } finally {
        if (originalDescriptor) {
          Object.defineProperty(vv, 'scale', originalDescriptor);
        } else {
          delete (vv as unknown as Record<string, unknown>).scale;
        }
        vv.dispatchEvent(new Event('resize'));
      }
    });

    expect(zoomedEscapeResult).toEqual({
      zoomedAttr: 'true',
      canvasTouchActionWhileZoomed: 'manipulation',
      gestureZoomInPrevented: true,
      wheelZoomInPrevented: true,
      gestureZoomOutPrevented: false,
      gestureEndPrevented: false,
      wheelZoomOutOnCanvasPrevented: false,
      touchStartZoomedPrevented: false,
      touchPinchOutPrevented: true,
      touchPinchInPrevented: false,
      relockedAttr: null,
      canvasTouchActionRelocked: 'none',
      wheelAfterRelockPrevented: true,
    });

    // 3. 캔버스 포인터 종료 유실(고스트 포인터) 후 새 단일 터치 시 핀치로 오인하지 않고 정상 색칠
    await page.getByRole('button', { name: '굵게' }).click();
    await page.evaluate(() => {
      const canvas = document.querySelector<HTMLCanvasElement>('.drawing-canvas-layer');
      if (!canvas) throw new Error('Canvas not found');
      const rect = canvas.getBoundingClientRect();

      const dispatch = (
        type: string,
        pointerId: number,
        isPrimary: boolean,
        x: number,
        y: number
      ) => {
        canvas.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            cancelable: true,
            pointerId,
            pointerType: 'touch',
            isPrimary,
            clientX: x,
            clientY: y,
          })
        );
      };

      // pointerup이 유실된 첫 번째 터치 시뮬레이션
      dispatch('pointerdown', 91, true, rect.left + rect.width * 0.2, rect.top + rect.height * 0.2);

      // 이후 새로운 단일 손가락(isPrimary: true) 드래그 입력
      dispatch('pointerdown', 92, true, rect.left + rect.width * 0.3, rect.top + rect.height * 0.3);
      dispatch('pointermove', 92, true, rect.left + rect.width * 0.4, rect.top + rect.height * 0.35);
      dispatch('pointerup', 92, true, rect.left + rect.width * 0.4, rect.top + rect.height * 0.35);
    });

    await expect(page.locator('.canvas-frame')).toHaveAttribute('data-zoom-scale', '1.00');
    expect(await countNonWhitePixels(page)).toBeGreaterThan(0);
  });

  test('모든 모달이 Escape 키로 닫히며, 대용량 그림 데이터는 localStorage 쿼터를 점유하지 않고 IndexedDB에 저장된다', async ({
    page,
  }) => {
    // 1. 도안 모달 Escape 닫기
    await page.getByRole('button', { name: '도안 고르기' }).click();
    const templateDialog = page.getByRole('dialog');
    await expect(templateDialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(templateDialog).toBeHidden();

    // 2. 갤러리 모달 Escape 닫기
    await page.getByRole('button', { name: '내 작품 갤러리' }).click();
    const galleryDialog = page.getByRole('dialog', { name: '내 작품 전시관' });
    await expect(galleryDialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(galleryDialog).toBeHidden();

    // 3. 초기화 확인 모달 Escape 닫기
    await page.getByRole('button', { name: '초기화' }).click();
    const resetDialog = page.getByRole('alertdialog', { name: '그림 초기화 확인' });
    await expect(resetDialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(resetDialog).toBeHidden();

    // 4. 색칠 저장 시 localStorage에는 경량 인덱스만 남고 대용량 drawing:* 키는 저장되지 않음
    await page.getByRole('button', { name: '굵게' }).click();
    await paintStrokeOnCanvas(page);
    await expect.poll(() => countNonWhitePixels(page), { timeout: 5_000 }).toBeGreaterThan(0);

    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const keys: string[] = [];
            for (let i = 0; i < window.localStorage.length; i++) {
              const k = window.localStorage.key(i);
              if (k) keys.push(k);
            }
            return keys;
          }),
        { timeout: 5_000 }
      )
      .toContain('princess-coloring:v2:index');

    const heavyLsKeys = await page.evaluate(() => {
      const keys: string[] = [];
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i);
        if (k && k.startsWith('princess-coloring:v2:drawing:')) keys.push(k);
      }
      return keys;
    });
    expect(heavyLsKeys).toEqual([]);

    // 새로고침 후 IndexedDB에서 정상 복원되는지 확인
    await page.reload();
    await waitForTemplateReady(page);
    await expect.poll(() => countNonWhitePixels(page), { timeout: 5_000 }).toBeGreaterThan(0);
  });
});
