import { CANVAS_SIZE } from '../constants/palette';

/**
 * 하단 색칠 캔버스와 상단 흑백 라인아트 이미지를 multiply 합성하여 PNG 파일로 저장/공유합니다.
 * - PC/안드로이드 크롬/삼성 브라우저: 즉시 PNG 다운로드
 * - iOS Safari 등 Web Share(파일 공유) 지원 환경: 사진 앱 저장이 가능한 공유 시트 지원
 */
export async function exportMergedPng(
  drawingCanvas: HTMLCanvasElement,
  outlineImage: HTMLImageElement | null,
  templateTitle: string
): Promise<string> {
  const mergedCanvas = document.createElement('canvas');
  mergedCanvas.width = CANVAS_SIZE;
  mergedCanvas.height = CANVAS_SIZE;

  const ctx = mergedCanvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
  ctx.drawImage(drawingCanvas, 0, 0, CANVAS_SIZE, CANVAS_SIZE);

  if (outlineImage && outlineImage.complete) {
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(outlineImage, 0, 0, CANVAS_SIZE, CANVAS_SIZE);
    ctx.restore();
  }

  const dataUrl = mergedCanvas.toDataURL('image/png');
  const safeTitle = templateTitle.replace(/\s+/g, '_');
  const fileName = `공주컬러링_${safeTitle}.png`;

  // 모바일 Safari 등에서 사진 앱에 바로 저장할 수 있도록 Web Share API 우선 시도
  const isTouchMobile =
    typeof navigator !== 'undefined' &&
    /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);

  if (isTouchMobile && typeof navigator.share === 'function') {
    try {
      const blob = await new Promise<Blob | null>((resolve) =>
        mergedCanvas.toBlob((b) => resolve(b), 'image/png')
      );
      if (blob) {
        const file = new File([blob], fileName, { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: `공주님 컬러링북 - ${templateTitle}`,
          });
          return dataUrl;
        }
      }
    } catch {
      // 사용자가 공유 시트를 취소했거나 미지원인 경우 기본 다운로드로 폴백
    }
  }

  const link = document.createElement('a');
  link.download = fileName;
  link.href = dataUrl;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  return dataUrl;
}

function loadImageElement(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * 저장된 색칠 dataUrl과 외곽선 도안 경로를 합쳐 PNG 파일로 내보냅니다.
 * 내 작품 전시관(갤러리) 상세 화면에서 바로 사진 저장할 때 사용합니다.
 */
export async function exportSavedDrawingPng(
  dataUrl: string,
  outlineSrc: string,
  templateTitle: string
): Promise<string> {
  const [coloredImg, outlineImg] = await Promise.all([
    loadImageElement(dataUrl),
    loadImageElement(outlineSrc),
  ]);

  const drawCanvas = document.createElement('canvas');
  drawCanvas.width = CANVAS_SIZE;
  drawCanvas.height = CANVAS_SIZE;
  const ctx = drawCanvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
  if (coloredImg) {
    ctx.drawImage(coloredImg, 0, 0, CANVAS_SIZE, CANVAS_SIZE);
  }

  return exportMergedPng(drawCanvas, outlineImg, templateTitle);
}
