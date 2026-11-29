import { CANVAS_SIZE } from '../constants/palette';

/**
 * 하단 색칠 캔버스와 상단 흑백 라인아트 이미지를 multiply 합성하여 PNG 파일로 다운로드합니다.
 */
export function exportMergedPng(
  drawingCanvas: HTMLCanvasElement,
  outlineImage: HTMLImageElement | null,
  templateTitle: string
): string {
  const mergedCanvas = document.createElement('canvas');
  mergedCanvas.width = CANVAS_SIZE;
  mergedCanvas.height = CANVAS_SIZE;

  const ctx = mergedCanvas.getContext('2d');
  if (!ctx) return '';

  // 1. 순백 배경
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

  // 2. 아이가 칠한 색칠 레이어
  ctx.drawImage(drawingCanvas, 0, 0, CANVAS_SIZE, CANVAS_SIZE);

  // 3. 상단 흑백 라인아트 레이어 (multiply 블렌딩으로 검은 외곽선만 선명하게 합성)
  if (outlineImage && outlineImage.complete) {
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(outlineImage, 0, 0, CANVAS_SIZE, CANVAS_SIZE);
    ctx.restore();
  }

  const dataUrl = mergedCanvas.toDataURL('image/png');
  const safeTitle = templateTitle.replace(/\s+/g, '_');
  const link = document.createElement('a');
  link.download = `공주컬러링_${safeTitle}.png`;
  link.href = dataUrl;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  return dataUrl;
}
