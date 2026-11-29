import React, { useEffect, useRef } from 'react';
import { CANVAS_SIZE } from '../constants/palette';
import { AnimatedPart } from '../types/coloring';

interface PuppetCanvasProps {
  isPlaying: boolean;
  drawingCanvas: HTMLCanvasElement | null;
  outlineImage: HTMLImageElement | null;
  parts?: AnimatedPart[];
}

interface PreparedPart {
  config: AnimatedPart;
  canvas: HTMLCanvasElement;
  pivotX: number;
  pivotY: number;
}

function buildClippedPath(
  ctx: CanvasRenderingContext2D,
  polygon: [number, number][],
  size: number
) {
  ctx.beginPath();
  polygon.forEach(([nx, ny], idx) => {
    const x = nx * size;
    const y = ny * size;
    if (idx === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
}

export const PuppetCanvas: React.FC<PuppetCanvasProps> = ({
  isPlaying,
  drawingCanvas,
  outlineImage,
  parts,
}) => {
  const animCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!isPlaying || !drawingCanvas || !parts || parts.length === 0) {
      return;
    }

    const animCanvas = animCanvasRef.current;
    if (!animCanvas) return;
    const animCtx = animCanvas.getContext('2d');
    if (!animCtx) return;

    // 1. 현재 색칠된 캔버스 + 상단 흑백 외곽선을 합친 1024x1024 스냅샷 생성
    const snapshot = document.createElement('canvas');
    snapshot.width = CANVAS_SIZE;
    snapshot.height = CANVAS_SIZE;
    const snapCtx = snapshot.getContext('2d');
    if (!snapCtx) return;

    snapCtx.fillStyle = '#FFFFFF';
    snapCtx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    snapCtx.drawImage(drawingCanvas, 0, 0, CANVAS_SIZE, CANVAS_SIZE);
    if (outlineImage && outlineImage.complete) {
      snapCtx.save();
      snapCtx.globalCompositeOperation = 'multiply';
      snapCtx.drawImage(outlineImage, 0, 0, CANVAS_SIZE, CANVAS_SIZE);
      snapCtx.restore();
    }

    // 2. 고정 배경/몸통 레이어 생성 (움직일 팔다리/꼬리 자리만 순백으로 비움)
    const baseCanvas = document.createElement('canvas');
    baseCanvas.width = CANVAS_SIZE;
    baseCanvas.height = CANVAS_SIZE;
    const baseCtx = baseCanvas.getContext('2d');
    if (!baseCtx) return;

    baseCtx.drawImage(snapshot, 0, 0);
    baseCtx.save();
    baseCtx.fillStyle = '#FFFFFF';
    for (const part of parts) {
      buildClippedPath(baseCtx, part.polygon, CANVAS_SIZE);
      baseCtx.fill();
    }
    baseCtx.restore();

    // 3. 각 관절 부위별 스프라이트 캔버스 추출 (배경 흰색은 투명 처리하여 겹쳐도 자연스럽게)
    const preparedParts: PreparedPart[] = parts.map((part) => {
      const partCanvas = document.createElement('canvas');
      partCanvas.width = CANVAS_SIZE;
      partCanvas.height = CANVAS_SIZE;
      const pCtx = partCanvas.getContext('2d');

      if (pCtx) {
        pCtx.save();
        buildClippedPath(pCtx, part.polygon, CANVAS_SIZE);
        pCtx.clip();
        pCtx.drawImage(snapshot, 0, 0);
        pCtx.restore();

        // 순백(#FFFFFF) 주변 배경 픽셀을 투명화하여 회전 시 흰 네모가 다른 부위를 가리지 않게 함
        const imgData = pCtx.getImageData(0, 0, CANVAS_SIZE, CANVAS_SIZE);
        const d = imgData.data;
        for (let i = 0; i < d.length; i += 4) {
          if (d[i] > 246 && d[i + 1] > 246 && d[i + 2] > 246) {
            d[i + 3] = 0;
          }
        }
        pCtx.putImageData(imgData, 0, 0);
      }

      return {
        config: part,
        canvas: partCanvas,
        pivotX: part.pivot[0] * CANVAS_SIZE,
        pivotY: part.pivot[1] * CANVAS_SIZE,
      };
    });

    // 4. 관절 애니메이션 루프
    let rafId = 0;
    const startTime = performance.now();

    const renderFrame = (now: number) => {
      const elapsedSec = (now - startTime) / 1000;

      animCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      animCtx.drawImage(baseCanvas, 0, 0);

      for (const item of preparedParts) {
        const { config, canvas, pivotX, pivotY } = item;
        const phase = config.phase ?? 0;
        const waveVal = Math.sin(elapsedSec * config.speed + phase);

        let angleRad = ((config.amplitudeDeg * Math.PI) / 180) * waveVal;
        let offsetY = 0;

        if (config.motion === 'kick') {
          // 다리를 톡톡 차거나 들어올리는 동작
          angleRad = ((config.amplitudeDeg * Math.PI) / 180) * Math.max(0, waveVal);
          offsetY = -(config.bobY ?? 0) * Math.max(0, waveVal);
        } else if (config.motion === 'bob') {
          offsetY = (config.bobY ?? 6) * Math.sin(elapsedSec * config.speed + phase);
        } else if (config.bobY) {
          offsetY = config.bobY * Math.abs(Math.sin(elapsedSec * (config.speed * 0.5)));
        }

        animCtx.save();
        animCtx.translate(pivotX, pivotY + offsetY);
        animCtx.rotate(angleRad);
        animCtx.translate(-pivotX, -pivotY);
        animCtx.drawImage(canvas, 0, 0);
        animCtx.restore();
      }

      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [isPlaying, drawingCanvas, outlineImage, parts]);

  if (!isPlaying || !parts || parts.length === 0) return null;

  return (
    <canvas
      ref={animCanvasRef}
      width={CANVAS_SIZE}
      height={CANVAS_SIZE}
      className="puppet-animation-layer"
    />
  );
};
