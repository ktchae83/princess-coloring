import { TemplateItem } from '../types/coloring';

const THUMB_SIZE = 256;
const thumbCache = new Map<string, string>();
const loadedImages = new Map<string, HTMLImageElement>();

/**
 * 12종 도안 이미지를 초기 로드 시 백그라운드에서 미리 디코딩하고
 * 경량 256x256 미리보기 DataURL을 생성해 모달 오픈 시 빈칸 지연 없이 즉시 표시합니다.
 */
export function preloadTemplates(
  templates: TemplateItem[],
  onThumbReady?: (templateId: string, thumbUrl: string) => void
): void {
  templates.forEach((tpl) => {
    if (thumbCache.has(tpl.id)) {
      onThumbReady?.(tpl.id, thumbCache.get(tpl.id)!);
      return;
    }

    if (loadedImages.has(tpl.id)) return;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    loadedImages.set(tpl.id, img);

    const buildThumb = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = THUMB_SIZE;
        canvas.height = THUMB_SIZE;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, THUMB_SIZE, THUMB_SIZE);
        ctx.drawImage(img, 0, 0, THUMB_SIZE, THUMB_SIZE);

        const dataUrl = canvas.toDataURL('image/png');
        thumbCache.set(tpl.id, dataUrl);
        onThumbReady?.(tpl.id, dataUrl);
      } catch {
        // 캔버스 추출 실패 시 원본 이미지 URL 유지
      }
    };

    img.onload = () => {
      if (typeof img.decode === 'function') {
        img.decode().then(buildThumb).catch(buildThumb);
      } else {
        buildThumb();
      }
    };

    img.src = tpl.image;
  });
}

export function getCachedThumb(templateId: string): string | undefined {
  return thumbCache.get(templateId);
}
