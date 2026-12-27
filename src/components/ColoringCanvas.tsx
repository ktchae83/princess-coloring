import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import {
  BRUSH_SIZES,
  CANVAS_SIZE,
  LOCKABLE_BRUSH_TOOLS,
  MAX_UNDO_STEPS,
} from '../constants/palette';
import { BrushSizeKey, TemplateItem, ToolType } from '../types/coloring';
import {
  drawStickerStamp,
  drawStrokeSegment,
  StrokePoint,
  StrokeState,
} from '../utils/drawingEngine';
import { exportMergedPng } from '../utils/exportImage';
import { buildOutlineRegionMaskCanvas, performFloodFill } from '../utils/floodFill';
import { playSoundEffect } from '../utils/sound';
import { MagicOverlay } from './MagicOverlay';
import { PuppetCanvas } from './PuppetCanvas';

export interface ColoringCanvasHandle {
  undo: () => void;
  resetCanvas: () => void;
  exportImage: () => Promise<string>;
  getDataUrl: () => string;
}

interface ColoringCanvasProps {
  template: TemplateItem;
  activeTool: ToolType;
  activeColor: string;
  activeSizeKey: BrushSizeKey;
  activeStickerEmoji: string;
  isRegionLockOn: boolean;
  initialDataUrl?: string;
  isMagicPlaying: boolean;
  onHistoryChange: (undoCount: number) => void;
  onAutoSave: (dataUrl: string) => void;
}

function createOffscreenCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = CANVAS_SIZE;
  c.height = CANVAS_SIZE;
  return c;
}

export const ColoringCanvas = forwardRef<ColoringCanvasHandle, ColoringCanvasProps>(
  (
    {
      template,
      activeTool,
      activeColor,
      activeSizeKey,
      activeStickerEmoji,
      isRegionLockOn,
      initialDataUrl,
      isMagicPlaying,
      onHistoryChange,
      onAutoSave,
    },
    ref
  ) => {
    const drawingCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const outlineImgRef = useRef<HTMLImageElement | null>(null);
    const outlineDataRef = useRef<ImageData | null>(null);

    // 선 안쪽 잠금(마법 붓)용 재사용 오프스크린 버퍼
    const strokeBaseCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const strokeLayerCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const clippedStrokeCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const activeRegionMaskRef = useRef<HTMLCanvasElement | null>(null);

    const undoStackRef = useRef<ImageData[]>([]);
    const isDrawingRef = useRef(false);
    const lastPointRef = useRef<StrokePoint | null>(null);
    const activeTemplateIdRef = useRef<string>('');
    const hasHydratedSavedRef = useRef<boolean>(false);
    const strokeStateRef = useRef<StrokeState>({
      rainbowHue: 0,
      glitterDistance: 0,
    });

    const [isTemplateLoaded, setIsTemplateLoaded] = useState(false);

    const brushRadius =
      BRUSH_SIZES.find((b) => b.key === activeSizeKey)?.radius ?? 11;

    const fillWhiteBackground = useCallback((ctx: CanvasRenderingContext2D) => {
      ctx.save();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      ctx.restore();
    }, []);

    const pushUndoSnapshot = useCallback(() => {
      const canvas = drawingCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const snapshot = ctx.getImageData(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      undoStackRef.current.push(snapshot);
      if (undoStackRef.current.length > MAX_UNDO_STEPS) {
        undoStackRef.current.shift();
      }
      onHistoryChange(undoStackRef.current.length);
    }, [onHistoryChange]);

    const encodeCanvasForStorage = useCallback((canvas: HTMLCanvasElement): string => {
      const webp = canvas.toDataURL('image/webp', 0.88);
      if (webp.startsWith('data:image/webp')) {
        return webp;
      }
      return canvas.toDataURL('image/png');
    }, []);

    const triggerSave = useCallback(() => {
      const canvas = drawingCanvasRef.current;
      if (!canvas) return;
      hasHydratedSavedRef.current = true;
      onAutoSave(encodeCanvasForStorage(canvas));
    }, [encodeCanvasForStorage, onAutoSave]);

    const compositeMaskedStroke = useCallback(
      (
        mainCtx: CanvasRenderingContext2D,
        from?: StrokePoint,
        to?: StrokePoint,
        margin = CANVAS_SIZE
      ) => {
        const baseCanvas = strokeBaseCanvasRef.current;
        const strokeLayer = strokeLayerCanvasRef.current;
        const clippedCanvas = clippedStrokeCanvasRef.current;
        const maskCanvas = activeRegionMaskRef.current;
        if (!baseCanvas || !strokeLayer || !clippedCanvas || !maskCanvas) return;

        const clipCtx = clippedCanvas.getContext('2d');
        if (!clipCtx) return;

        let x = 0;
        let y = 0;
        let w = CANVAS_SIZE;
        let h = CANVAS_SIZE;

        if (from && to) {
          const left = Math.max(0, Math.floor(Math.min(from.x, to.x) - margin));
          const top = Math.max(0, Math.floor(Math.min(from.y, to.y) - margin));
          const right = Math.min(CANVAS_SIZE, Math.ceil(Math.max(from.x, to.x) + margin));
          const bottom = Math.min(CANVAS_SIZE, Math.ceil(Math.max(from.y, to.y) + margin));
          x = left;
          y = top;
          w = right - left;
          h = bottom - top;
          if (w <= 0 || h <= 0) return;
        }

        // 1. 이번 획의 변경 영역(Dirty Rect)만 현재 닫힌 영역(maskCanvas) 내부 픽셀로 추출
        clipCtx.clearRect(x, y, w, h);
        clipCtx.globalCompositeOperation = 'source-over';
        clipCtx.drawImage(strokeLayer, x, y, w, h, x, y, w, h);
        clipCtx.globalCompositeOperation = 'destination-in';
        clipCtx.drawImage(maskCanvas, x, y, w, h, x, y, w, h);
        clipCtx.globalCompositeOperation = 'source-over';

        // 2. 기존 캔버스 + 클리핑된 획을 변경 영역에만 합성
        mainCtx.clearRect(x, y, w, h);
        mainCtx.drawImage(baseCanvas, x, y, w, h, x, y, w, h);
        mainCtx.drawImage(clippedCanvas, x, y, w, h, x, y, w, h);
      },
      []
    );

    const getStrokeDirtyMargin = useCallback(
      (tool: ToolType, radius: number): number => {
        const diameter = radius * 2;
        if (tool === 'spray') return Math.ceil(diameter * 1.05 + 8);
        if (tool === 'glitter') return Math.ceil(diameter * 1.15 + 28);
        if (tool === 'crayon') return Math.ceil(diameter * 0.75 + 6);
        return Math.ceil(radius + 6);
      },
      []
    );

    // 도안 전환 시 캔버스 및 Undo 스택 초기화
    useEffect(() => {
      const canvas = drawingCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;

      if (activeTemplateIdRef.current !== template.id) {
        activeTemplateIdRef.current = template.id;
        hasHydratedSavedRef.current = false;
        undoStackRef.current = [];
        activeRegionMaskRef.current = null;
        onHistoryChange(0);
        fillWhiteBackground(ctx);
      }

      if (initialDataUrl && !hasHydratedSavedRef.current) {
        hasHydratedSavedRef.current = true;
        const savedImg = new Image();
        savedImg.onload = () => {
          if (activeTemplateIdRef.current !== template.id) return;
          fillWhiteBackground(ctx);
          ctx.drawImage(savedImg, 0, 0, CANVAS_SIZE, CANVAS_SIZE);
        };
        savedImg.src = initialDataUrl;
      }
    }, [template.id, initialDataUrl, fillWhiteBackground, onHistoryChange]);

    const extractOutlineData = useCallback((img: HTMLImageElement) => {
      if (!img.complete || img.naturalWidth === 0) return;
      try {
        const offCanvas = createOffscreenCanvas();
        const offCtx = offCanvas.getContext('2d', { willReadFrequently: true });
        if (!offCtx) return;

        offCtx.fillStyle = '#FFFFFF';
        offCtx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
        offCtx.drawImage(img, 0, 0, CANVAS_SIZE, CANVAS_SIZE);
        outlineDataRef.current = offCtx.getImageData(0, 0, CANVAS_SIZE, CANVAS_SIZE);
        outlineImgRef.current = img;
        setIsTemplateLoaded(true);
      } catch (err) {
        console.warn('외곽선 경계 데이터 추출 오류:', err);
      }
    }, []);

    // 상단 흑백 도안 전환 시 상태 초기화 및 이미 캐시 완료된 DOM 이미지 즉시 추출
    useEffect(() => {
      setIsTemplateLoaded(false);
      outlineDataRef.current = null;
      activeRegionMaskRef.current = null;

      const domImg = outlineImgRef.current;
      if (domImg && domImg.complete && domImg.naturalWidth > 0) {
        extractOutlineData(domImg);
      }
    }, [template.image, extractOutlineData]);

    useImperativeHandle(
      ref,
      () => ({
        undo: () => {
          const canvas = drawingCanvasRef.current;
          if (!canvas || undoStackRef.current.length === 0) return;
          const ctx = canvas.getContext('2d');
          if (!ctx) return;

          const prev = undoStackRef.current.pop()!;
          ctx.putImageData(prev, 0, 0);
          onHistoryChange(undoStackRef.current.length);
          triggerSave();
        },
        resetCanvas: () => {
          const canvas = drawingCanvasRef.current;
          if (!canvas) return;
          const ctx = canvas.getContext('2d');
          if (!ctx) return;

          pushUndoSnapshot();
          fillWhiteBackground(ctx);
        },
        exportImage: async () => {
          const canvas = drawingCanvasRef.current;
          if (!canvas) return '';
          return await exportMergedPng(canvas, outlineImgRef.current, template.title);
        },
        getDataUrl: () => {
          const canvas = drawingCanvasRef.current;
          return canvas ? encodeCanvasForStorage(canvas) : '';
        },
      }),
      [
        encodeCanvasForStorage,
        fillWhiteBackground,
        onHistoryChange,
        pushUndoSnapshot,
        template.title,
        triggerSave,
      ]
    );

    const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>): StrokePoint => {
      const canvas = drawingCanvasRef.current!;
      const rect = canvas.getBoundingClientRect();
      const scaleX = CANVAS_SIZE / rect.width;
      const scaleY = CANVAS_SIZE / rect.height;
      return {
        x: (e.clientX - rect.left) * scaleX,
        y: (e.clientY - rect.top) * scaleY,
      };
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
      e.preventDefault();
      const canvas = drawingCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;

      const pt = getCanvasPoint(e);

      // 1. 페인트통(영역 채우기)
      if (activeTool === 'bucket') {
        if (!outlineDataRef.current && outlineImgRef.current) {
          extractOutlineData(outlineImgRef.current);
        }
        if (!outlineDataRef.current) return;

        pushUndoSnapshot();
        const filled = performFloodFill(
          ctx,
          outlineDataRef.current,
          pt.x,
          pt.y,
          activeColor
        );
        if (filled) {
          playSoundEffect('fill');
          triggerSave();
        } else {
          undoStackRef.current.pop();
          onHistoryChange(undoStackRef.current.length);
        }
        return;
      }

      // 2. 스티커(도장) 찍기
      if (activeTool === 'sticker') {
        pushUndoSnapshot();
        drawStickerStamp(ctx, pt, activeStickerEmoji, activeSizeKey);
        playSoundEffect('pop');
        triggerSave();
        return;
      }

      // 3. 브러시류 / 지우개 드로잉 시작
      canvas.setPointerCapture(e.pointerId);
      pushUndoSnapshot();
      isDrawingRef.current = true;
      lastPointRef.current = pt;

      // 선 안쪽 잠금(마법 붓) 활성화 여부 판별
      const shouldLockRegion =
        isRegionLockOn && LOCKABLE_BRUSH_TOOLS.includes(activeTool);

      if (shouldLockRegion && !outlineDataRef.current && outlineImgRef.current) {
        extractOutlineData(outlineImgRef.current);
      }

      if (shouldLockRegion && outlineDataRef.current) {
        const maskCanvas = buildOutlineRegionMaskCanvas(
          outlineDataRef.current,
          pt.x,
          pt.y
        );
        activeRegionMaskRef.current = maskCanvas;

        if (maskCanvas) {
          if (!strokeBaseCanvasRef.current) {
            strokeBaseCanvasRef.current = createOffscreenCanvas();
          }
          if (!strokeLayerCanvasRef.current) {
            strokeLayerCanvasRef.current = createOffscreenCanvas();
          }
          if (!clippedStrokeCanvasRef.current) {
            clippedStrokeCanvasRef.current = createOffscreenCanvas();
          }

          const baseCtx = strokeBaseCanvasRef.current.getContext('2d');
          const layerCtx = strokeLayerCanvasRef.current.getContext('2d');
          if (baseCtx && layerCtx) {
            baseCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
            baseCtx.drawImage(canvas, 0, 0);
            layerCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

            drawStrokeSegment(
              layerCtx,
              pt,
              pt,
              activeTool,
              activeColor,
              brushRadius * 2,
              strokeStateRef.current
            );
            compositeMaskedStroke(
              ctx,
              pt,
              pt,
              getStrokeDirtyMargin(activeTool, brushRadius)
            );
            return;
          }
        }
      } else {
        activeRegionMaskRef.current = null;
      }

      drawStrokeSegment(
        ctx,
        pt,
        pt,
        activeTool,
        activeColor,
        brushRadius * 2,
        strokeStateRef.current
      );
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!isDrawingRef.current || !lastPointRef.current) return;
      e.preventDefault();
      const canvas = drawingCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const currentPt = getCanvasPoint(e);

      if (activeRegionMaskRef.current && strokeLayerCanvasRef.current) {
        const layerCtx = strokeLayerCanvasRef.current.getContext('2d');
        if (layerCtx) {
          drawStrokeSegment(
            layerCtx,
            lastPointRef.current,
            currentPt,
            activeTool,
            activeColor,
            brushRadius * 2,
            strokeStateRef.current
          );
          compositeMaskedStroke(
            ctx,
            lastPointRef.current,
            currentPt,
            getStrokeDirtyMargin(activeTool, brushRadius)
          );
          lastPointRef.current = currentPt;
          return;
        }
      }

      drawStrokeSegment(
        ctx,
        lastPointRef.current,
        currentPt,
        activeTool,
        activeColor,
        brushRadius * 2,
        strokeStateRef.current
      );
      lastPointRef.current = currentPt;
    };

    const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!isDrawingRef.current) return;
      e.preventDefault();
      isDrawingRef.current = false;
      lastPointRef.current = null;
      activeRegionMaskRef.current = null;
      triggerSave();
    };

    return (
      <main className="canvas-stage">
        <div className={`canvas-frame ${isMagicPlaying ? 'magic-alive' : ''}`}>
          {/* 하단 레이어: 아이가 색칠하는 드로잉 캔버스 */}
          <canvas
            ref={drawingCanvasRef}
            width={CANVAS_SIZE}
            height={CANVAS_SIZE}
            className="drawing-canvas-layer"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUpOrCancel}
            onPointerCancel={handlePointerUpOrCancel}
          />

          {/* 상단 레이어: 흑백 외곽선 도안 PNG (mix-blend-mode: multiply) */}
          <img
            key={template.image}
            ref={outlineImgRef}
            src={template.image}
            alt={template.title}
            className="outline-image-layer"
            draggable={false}
            onLoad={(e) => extractOutlineData(e.currentTarget)}
          />

          {/* 관절 애니메이션 레이어: 그림 전체가 아닌 팔·다리·꼬리 부위만 움직임 */}
          <PuppetCanvas
            isPlaying={isMagicPlaying}
            drawingCanvas={drawingCanvasRef.current}
            outlineImage={outlineImgRef.current}
            parts={template.parts}
          />

          {!isTemplateLoaded && (
            <div className="canvas-loading-overlay">
              <span>👑 공주님 도안 불러오는 중...</span>
            </div>
          )}

          {/* 최상단 레이어: '움직여라!' 축하 파티클 애니메이션 */}
          <MagicOverlay
            effect={template.effect}
            isPlaying={isMagicPlaying}
            templateTitle={template.title}
          />
        </div>
      </main>
    );
  }
);
