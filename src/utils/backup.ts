import { DrawingsBackupPayload, SavedDrawing } from '../types/coloring';
import { saveDrawingToStorage } from './storage';

export const BACKUP_APP_ID = 'princess-coloring' as const;
export const BACKUP_SCHEMA_VERSION = 1 as const;

export interface BackupMergeResult {
  merged: Record<string, SavedDrawing>;
  restored: SavedDrawing[];
  skippedCount: number;
  ignoredCount: number;
}

export function createBackupPayload(
  drawingsMap: Record<string, SavedDrawing>,
  now: number = Date.now()
): DrawingsBackupPayload {
  const drawings = Object.values(drawingsMap)
    .filter((item): item is SavedDrawing => Boolean(item && item.templateId && item.dataUrl))
    .sort((a, b) => b.updatedAt - a.updatedAt);

  return {
    app: BACKUP_APP_ID,
    version: BACKUP_SCHEMA_VERSION,
    exportedAt: now,
    drawings,
  };
}

export function formatBackupFileName(date: Date = new Date()): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `princess-coloring-backup-${yyyy}${mm}${dd}.json`;
}

/**
 * 저장된 모든 작품을 단일 JSON 백업 파일로 내보냅니다.
 * 모바일(iOS/Android)에서 파일 공유(Web Share)를 지원하면 공유 시트를 우선 열고,
 * 그 외 환경에서는 즉시 파일 다운로드를 실행합니다.
 */
export async function exportBackupJson(
  drawingsMap: Record<string, SavedDrawing>
): Promise<number> {
  const payload = createBackupPayload(drawingsMap);
  if (payload.drawings.length === 0) {
    return 0;
  }

  const jsonText = JSON.stringify(payload, null, 2);
  const fileName = formatBackupFileName();
  const blob = new Blob([jsonText], { type: 'application/json' });

  const isTouchMobile =
    typeof navigator !== 'undefined' &&
    /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);

  if (isTouchMobile && typeof navigator.share === 'function') {
    try {
      const file = new File([blob], fileName, { type: 'application/json' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: '프린세스 컬러링 작품 백업',
        });
        return payload.drawings.length;
      }
    } catch {
      // 사용자가 공유 시트를 취소했거나 미지원인 경우 기본 다운로드로 폴백
    }
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.download = fileName;
  link.href = url;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);

  return payload.drawings.length;
}

const RASTER_IMAGE_DATA_URL_RE = /^data:image\/(?:png|webp|jpeg);base64,[A-Za-z0-9+/]+=*$/i;

function isValidSavedDrawing(item: unknown): item is SavedDrawing {
  if (!item || typeof item !== 'object') return false;
  const candidate = item as Record<string, unknown>;
  return (
    typeof candidate.templateId === 'string' &&
    candidate.templateId.trim().length > 0 &&
    typeof candidate.dataUrl === 'string' &&
    RASTER_IMAGE_DATA_URL_RE.test(candidate.dataUrl) &&
    typeof candidate.updatedAt === 'number' &&
    Number.isFinite(candidate.updatedAt) &&
    typeof candidate.completed === 'boolean'
  );
}

/**
 * 백업 JSON 문자열을 파싱하고 스키마 유효성을 검증합니다.
 */
export function parseBackupJson(rawText: string): SavedDrawing[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('올바른 JSON 백업 파일이 아니에요.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('백업 파일 형식이 올바르지 않아요.');
  }

  const payload = parsed as Record<string, unknown>;
  if (payload.app !== BACKUP_APP_ID || payload.version !== BACKUP_SCHEMA_VERSION) {
    throw new Error('프린세스 컬러링 백업 파일이 아니에요.');
  }

  if (!Array.isArray(payload.drawings)) {
    throw new Error('백업 파일에 작품 목록이 없어요.');
  }

  const validDrawings: SavedDrawing[] = [];
  for (const item of payload.drawings) {
    if (isValidSavedDrawing(item)) {
      validDrawings.push({
        templateId: item.templateId,
        dataUrl: item.dataUrl,
        updatedAt: item.updatedAt,
        completed: item.completed,
      });
    }
  }

  return validDrawings;
}

/**
 * 기존 localStorage 데이터와 백업 작품을 도안별 최신 updatedAt 기준으로 병합합니다.
 */
export function mergeBackupDrawings(
  existing: Record<string, SavedDrawing>,
  incoming: SavedDrawing[],
  validTemplateIds?: Set<string>
): BackupMergeResult {
  const merged: Record<string, SavedDrawing> = { ...existing };
  const restored: SavedDrawing[] = [];
  let skippedCount = 0;
  let ignoredCount = 0;

  for (const item of incoming) {
    if (validTemplateIds && !validTemplateIds.has(item.templateId)) {
      ignoredCount += 1;
      continue;
    }

    const current = merged[item.templateId];
    if (!current || item.updatedAt >= current.updatedAt) {
      merged[item.templateId] = item;
      restored.push(item);
    } else {
      skippedCount += 1;
    }
  }

  return { merged, restored, skippedCount, ignoredCount };
}

/**
 * 백업 작품 목록을 기존 localStorage와 병합하여 저장소에 반영합니다.
 */
export async function importBackupToStorage(
  existing: Record<string, SavedDrawing>,
  incoming: SavedDrawing[],
  validTemplateIds?: Set<string>
): Promise<BackupMergeResult> {
  const result = mergeBackupDrawings(existing, incoming, validTemplateIds);
  for (const item of result.restored) {
    await saveDrawingToStorage(item);
  }
  return result;
}
