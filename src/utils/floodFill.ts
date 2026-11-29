/**
 * 상단 흑백 도안(외곽선 레이어)의 픽셀을 경계 벽으로 인식하는 Scanline Flood Fill
 * - 아이가 검은 외곽선 안쪽 어디를 터치해도 선을 넘지 않고 깔끔하게 영역을 채웁니다.
 * - 외곽선 안티에일리어싱 경계를 1픽셀 확장(dilation)하여 선과 색 사이의 흰 틈(halo)을 방지합니다.
 */

function hexToRgba(hex: string): [number, number, number, number] {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255, 255];
}

/**
 * 상단 도안 레이어에서 해당 픽셀이 '검은 외곽선(경계)'인지 판별
 */
function isOutlineWall(outlineData: Uint8ClampedArray, pixelIndex: number): boolean {
  const offset = pixelIndex * 4;
  const r = outlineData[offset];
  const g = outlineData[offset + 1];
  const b = outlineData[offset + 2];
  const a = outlineData[offset + 3];

  // 투명 픽셀이면 외곽선이 아님
  if (a < 64) return false;

  // 밝기(luminance) 계산: 185 미만이면 외곽선 경계로 판정
  const lum = (r * 299 + g * 587 + b * 114) / 1000;
  return lum < 185;
}

function isColorSimilar(
  data: Uint8ClampedArray,
  pixelIndex: number,
  targetR: number,
  targetG: number,
  targetB: number,
  tolerance = 38
): boolean {
  const offset = pixelIndex * 4;
  const dr = Math.abs(data[offset] - targetR);
  const dg = Math.abs(data[offset + 1] - targetG);
  const db = Math.abs(data[offset + 2] - targetB);
  return dr <= tolerance && dg <= tolerance && db <= tolerance;
}

export function performFloodFill(
  drawingCtx: CanvasRenderingContext2D,
  outlineImageData: ImageData | null,
  rawX: number,
  rawY: number,
  fillColorHex: string
): boolean {
  const width = drawingCtx.canvas.width;
  const height = drawingCtx.canvas.height;
  let startX = Math.floor(rawX);
  let startY = Math.floor(rawY);

  if (startX < 0 || startX >= width || startY < 0 || startY >= height) {
    return false;
  }

  const drawingImg = drawingCtx.getImageData(0, 0, width, height);
  const drawData = drawingImg.data;
  const outlineData = outlineImageData ? outlineImageData.data : null;

  // 만약 아이가 검은 외곽선 바로 위를 터치했다면 반경 4px 내의 가장 가까운 빈 영역을 찾음
  let startIdx = startY * width + startX;
  if (outlineData && isOutlineWall(outlineData, startIdx)) {
    let found = false;
    for (let radius = 1; radius <= 4 && !found; radius++) {
      for (let dy = -radius; dy <= radius && !found; dy++) {
        for (let dx = -radius; dx <= radius && !found; dx++) {
          const nx = startX + dx;
          const ny = startY + dy;
          if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
            const candidateIdx = ny * width + nx;
            if (!isOutlineWall(outlineData, candidateIdx)) {
              startX = nx;
              startY = ny;
              startIdx = candidateIdx;
              found = true;
            }
          }
        }
      }
    }
    if (!found) return false;
  }

  const [fillR, fillG, fillB, fillA] = hexToRgba(fillColorHex);
  const startOffset = startIdx * 4;
  const targetR = drawData[startOffset];
  const targetG = drawData[startOffset + 1];
  const targetB = drawData[startOffset + 2];

  // 이미 같은 색으로 칠해져 있으면 스킵
  if (
    Math.abs(targetR - fillR) <= 4 &&
    Math.abs(targetG - fillG) <= 4 &&
    Math.abs(targetB - fillB) <= 4
  ) {
    return false;
  }

  const totalPixels = width * height;
  const visited = new Uint8Array(totalPixels);
  const filledMask = new Uint8Array(totalPixels);

  const canFill = (idx: number): boolean => {
    if (visited[idx]) return false;
    if (outlineData && isOutlineWall(outlineData, idx)) return false;
    return isColorSimilar(drawData, idx, targetR, targetG, targetB);
  };

  // Scanline stack (stores y * width + x)
  const stack: number[] = [startIdx];

  while (stack.length > 0) {
    const idx = stack.pop()!;
    let y = Math.floor(idx / width);
    let x = idx - y * width;

    // 왼쪽 끝까지 이동
    let leftX = x;
    while (leftX > 0 && canFill(y * width + (leftX - 1))) {
      leftX--;
    }

    let spanAbove = false;
    let spanBelow = false;

    for (let curX = leftX; curX < width; curX++) {
      const curIdx = y * width + curX;
      if (!canFill(curIdx)) break;

      visited[curIdx] = 1;
      filledMask[curIdx] = 1;

      const offset = curIdx * 4;
      drawData[offset] = fillR;
      drawData[offset + 1] = fillG;
      drawData[offset + 2] = fillB;
      drawData[offset + 3] = fillA;

      // 위쪽 행 스캔
      if (y > 0) {
        const upIdx = (y - 1) * width + curX;
        const upFillable = canFill(upIdx);
        if (!spanAbove && upFillable) {
          stack.push(upIdx);
          spanAbove = true;
        } else if (spanAbove && !upFillable) {
          spanAbove = false;
        }
      }

      // 아래쪽 행 스캔
      if (y < height - 1) {
        const downIdx = (y + 1) * width + curX;
        const downFillable = canFill(downIdx);
        if (!spanBelow && downFillable) {
          stack.push(downIdx);
          spanBelow = true;
        } else if (spanBelow && !downFillable) {
          spanBelow = false;
        }
      }
    }
  }

  // 외곽선 경계와 맞닿은 1픽셀을 확장(Dilation)하여 선과 채움 색상 사이의 흰 틈 제거
  // (상단 레이어가 mix-blend-mode: multiply이므로 검은 선은 그대로 선명하게 유지됨)
  for (let y = 1; y < height - 1; y++) {
    const rowOffset = y * width;
    for (let x = 1; x < width - 1; x++) {
      const idx = rowOffset + x;
      if (filledMask[idx]) continue;

      if (
        filledMask[idx - 1] ||
        filledMask[idx + 1] ||
        filledMask[idx - width] ||
        filledMask[idx + width]
      ) {
        const offset = idx * 4;
        drawData[offset] = fillR;
        drawData[offset + 1] = fillG;
        drawData[offset + 2] = fillB;
        drawData[offset + 3] = fillA;
      }
    }
  }

  drawingCtx.putImageData(drawingImg, 0, 0);
  return true;
}
