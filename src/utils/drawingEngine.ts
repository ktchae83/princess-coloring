import { ToolType } from '../types/coloring';

export interface StrokePoint {
  x: number;
  y: number;
}

export interface StrokeState {
  rainbowHue: number;
  glitterDistance: number;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerRadius: number,
  innerRadius: number,
  fillStyle: string,
  rotation = 0
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rotation);
  ctx.beginPath();
  const points = 4;
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerRadius : innerRadius;
    const angle = (i * Math.PI) / points;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = fillStyle;
  ctx.fill();
  ctx.restore();
}

export function drawStrokeSegment(
  ctx: CanvasRenderingContext2D,
  from: StrokePoint,
  to: StrokePoint,
  tool: ToolType,
  colorHex: string,
  size: number,
  state: StrokeState
) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dist = Math.hypot(dx, dy);

  ctx.save();

  if (tool === 'brush' || tool === 'eraser') {
    const strokeColor = tool === 'eraser' ? '#FFFFFF' : colorHex;
    ctx.strokeStyle = strokeColor;
    ctx.fillStyle = strokeColor;
    ctx.lineWidth = size;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (dist < 0.5) {
      ctx.beginPath();
      ctx.arc(to.x, to.y, size / 2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  if (tool === 'crayon') {
    // 도톨도톨한 크레파스 질감: 경로를 따라 다수의 미세 왁스 입자를 스탬핑
    const { r, g, b } = hexToRgb(colorHex);
    const steps = Math.max(1, Math.ceil(dist / 2.5));
    const radius = size / 2;
    const grainCount = Math.max(14, Math.floor(size * 0.95));

    for (let s = 0; s <= steps; s++) {
      const t = steps === 0 ? 0 : s / steps;
      const cx = from.x + dx * t;
      const cy = from.y + dy * t;

      for (let i = 0; i < grainCount; i++) {
        const angle = Math.random() * Math.PI * 2;
        const rad = Math.sqrt(Math.random()) * radius;
        const gx = cx + Math.cos(angle) * rad;
        const gy = cy + Math.sin(angle) * rad;
        const dotR = Math.max(1.2, (Math.random() * 0.14 + 0.05) * size);
        const alpha = 0.25 + Math.random() * 0.45;

        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(gx, gy, dotR, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
    return;
  }

  if (tool === 'spray') {
    // 에어브러시 / 스프레이 입자 분사
    const { r, g, b } = hexToRgb(colorHex);
    const steps = Math.max(1, Math.ceil(dist / 4));
    const sprayRadius = size * 0.95;
    const particlesPerStep = Math.max(18, Math.floor(size * 1.1));

    for (let s = 0; s <= steps; s++) {
      const t = steps === 0 ? 0 : s / steps;
      const cx = from.x + dx * t;
      const cy = from.y + dy * t;

      for (let i = 0; i < particlesPerStep; i++) {
        const angle = Math.random() * Math.PI * 2;
        // 중심부가 조금 더 진한 분포
        const rad = Math.pow(Math.random(), 0.75) * sprayRadius;
        const px = cx + Math.cos(angle) * rad;
        const py = cy + Math.sin(angle) * rad;
        const dotRadius = 1.0 + Math.random() * 2.2;
        const alpha = (1 - rad / sprayRadius) * 0.55 + 0.12;

        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(px, py, dotRadius, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
    return;
  }

  if (tool === 'glitter') {
    // 은은한 베이스 글로우 + 반짝이는 별/글리터 스탬프
    const { r, g, b } = hexToRgb(colorHex);
    ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.35)`;
    ctx.lineWidth = size * 0.85;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();

    const steps = Math.max(1, Math.ceil(dist / 6));
    for (let s = 0; s <= steps; s++) {
      const t = steps === 0 ? 0 : s / steps;
      const cx = from.x + dx * t;
      const cy = from.y + dy * t;

      // 주변 반짝이 알갱이
      for (let i = 0; i < 3; i++) {
        const angle = Math.random() * Math.PI * 2;
        const offset = Math.random() * size * 0.65;
        const gx = cx + Math.cos(angle) * offset;
        const gy = cy + Math.sin(angle) * offset;
        const dotR = 1.5 + Math.random() * (size * 0.12);
        ctx.fillStyle = Math.random() > 0.45 ? '#FFFBEB' : colorHex;
        ctx.beginPath();
        ctx.arc(gx, gy, dotR, 0, Math.PI * 2);
        ctx.fill();
      }

      // 일정 간격마다 4각 반짝이 별 스탬프
      state.glitterDistance += dist / steps;
      if (state.glitterDistance >= Math.max(12, size * 0.45) || dist < 1) {
        state.glitterDistance = 0;
        const jitterX = (Math.random() - 0.5) * size * 0.5;
        const jitterY = (Math.random() - 0.5) * size * 0.5;
        const starOuter = Math.max(7, size * (0.32 + Math.random() * 0.22));
        const starInner = starOuter * 0.32;
        const rot = (Math.random() - 0.5) * 0.6;

        drawFourPointStar(ctx, cx + jitterX, cy + jitterY, starOuter, starInner, colorHex, rot);
        drawFourPointStar(
          ctx,
          cx + jitterX,
          cy + jitterY,
          starOuter * 0.55,
          starInner * 0.55,
          '#FFFFFF',
          rot
        );
      }
    }
    ctx.restore();
    return;
  }

  if (tool === 'rainbow') {
    // 드래그 거리에 따라 무지개 색상이 연속 순환
    const steps = Math.max(1, Math.ceil(dist / 3));
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = size;

    let prevX = from.x;
    let prevY = from.y;
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const curX = from.x + dx * t;
      const curY = from.y + dy * t;
      state.rainbowHue = (state.rainbowHue + Math.max(1.2, dist / steps) * 0.75) % 360;
      const rainbowColor = `hsl(${Math.round(state.rainbowHue)}, 92%, 62%)`;

      ctx.strokeStyle = rainbowColor;
      ctx.fillStyle = rainbowColor;
      if (dist < 0.5) {
        ctx.beginPath();
        ctx.arc(curX, curY, size / 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(prevX, prevY);
        ctx.lineTo(curX, curY);
        ctx.stroke();
      }
      prevX = curX;
      prevY = curY;
    }
    ctx.restore();
  }
}

/**
 * 컬러 스티커(도장)를 캔버스 좌표에 선명하고 입체감 있게 찍습니다.
 */
export function drawStickerStamp(
  ctx: CanvasRenderingContext2D,
  point: StrokePoint,
  emoji: string,
  sizeKey: 'thin' | 'medium' | 'thick'
): void {
  const fontPx = sizeKey === 'thin' ? 76 : sizeKey === 'medium' ? 108 : 144;
  const tilt = ((Math.random() - 0.5) * 18 * Math.PI) / 180;

  ctx.save();
  ctx.translate(point.x, point.y);
  ctx.rotate(tilt);
  ctx.font = `${fontPx}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // 스티커 느낌이 나도록 부드러운 흰색 테두리 광채 효과
  ctx.shadowColor = 'rgba(255, 255, 255, 0.95)';
  ctx.shadowBlur = 10;
  ctx.fillText(emoji, 0, 0);
  ctx.shadowBlur = 0;
  ctx.fillText(emoji, 0, 0);
  ctx.restore();
}
