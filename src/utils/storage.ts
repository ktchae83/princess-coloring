import { SavedDrawing } from '../types/coloring';

const LS_PREFIX = 'princess-coloring:v2:drawing:';
const LS_INDEX_KEY = 'princess-coloring:v2:index';

const DB_NAME = 'princess-coloring-db';
const DB_VERSION = 1;
const STORE_NAME = 'drawings';

function readIndexIds(): string[] {
  try {
    const raw = window.localStorage.getItem(LS_INDEX_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeIndexIds(ids: string[]): void {
  try {
    window.localStorage.setItem(LS_INDEX_KEY, JSON.stringify(ids));
  } catch {
    // ignore
  }
}

function compressDataUrl(dataUrl: string, targetSize: number, quality: number): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = targetSize;
      c.height = targetSize;
      const ctx = c.getContext('2d');
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, targetSize, targetSize);
      ctx.drawImage(img, 0, 0, targetSize, targetSize);
      const webp = c.toDataURL('image/webp', quality);
      if (webp.startsWith('data:image/webp')) {
        resolve(webp);
      } else {
        resolve(c.toDataURL('image/jpeg', quality));
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

function openLegacyDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'templateId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function deleteLegacyDBRecord(templateId: string): Promise<void> {
  try {
    const db = await openLegacyDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(templateId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore legacy cleanup error
  }
}

async function loadLegacyDBMap(): Promise<Record<string, SavedDrawing>> {
  try {
    const db = await openLegacyDB();
    const list = await new Promise<SavedDrawing[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as SavedDrawing[]) || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    const map: Record<string, SavedDrawing> = {};
    for (const item of list) {
      map[item.templateId] = item;
    }
    return map;
  } catch {
    return {};
  }
}

/**
 * 현재 도안 작업 상태를 localStorage에 자동 저장합니다.
 * localStorage 용량 제한을 초과할 경우 자동으로 경량 압축(WebP/JPEG)하여 안정적으로 저장합니다.
 */
export async function saveDrawingToStorage(drawing: SavedDrawing): Promise<void> {
  const key = `${LS_PREFIX}${drawing.templateId}`;

  const tryWrite = (payload: SavedDrawing): boolean => {
    try {
      window.localStorage.setItem(key, JSON.stringify(payload));
      const ids = readIndexIds();
      if (!ids.includes(payload.templateId)) {
        writeIndexIds([...ids, payload.templateId]);
      }
      return true;
    } catch {
      return false;
    }
  };

  if (tryWrite(drawing)) {
    return;
  }

  // 용량 부족 시 1차: 768px 경량 압축, 2차: 512px 경량 압축 재시도
  try {
    const compact1 = await compressDataUrl(drawing.dataUrl, 768, 0.82);
    if (tryWrite({ ...drawing, dataUrl: compact1 })) return;

    const compact2 = await compressDataUrl(drawing.dataUrl, 512, 0.72);
    if (tryWrite({ ...drawing, dataUrl: compact2 })) return;
  } catch (err) {
    console.warn('localStorage 압축 저장 중 오류:', err);
  }
}

/**
 * 저장된 모든 도안 작업을 불러옵니다. (localStorage 우선 + 기존 IndexedDB 데이터 자동 병합)
 */
export async function loadAllDrawingsMap(): Promise<Record<string, SavedDrawing>> {
  const map: Record<string, SavedDrawing> = {};

  // 1. 기존 IndexedDB 데이터가 남아 있다면 먼저 로드(하위 호환)
  const legacyMap = await loadLegacyDBMap();
  Object.assign(map, legacyMap);

  // 2. localStorage 데이터 로드 및 덮어쓰기
  try {
    const ids = new Set<string>(readIndexIds());
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(LS_PREFIX)) {
        ids.add(k.slice(LS_PREFIX.length));
      }
    }

    for (const id of ids) {
      const raw = window.localStorage.getItem(`${LS_PREFIX}${id}`);
      if (!raw) continue;
      try {
        const parsed = JSON.parse(raw) as SavedDrawing;
        if (parsed && parsed.templateId) {
          map[parsed.templateId] = parsed;
        }
      } catch {
        // ignore corrupted item
      }
    }
  } catch (err) {
    console.warn('localStorage 로드 중 오류:', err);
  }

  return map;
}

export async function deleteDrawingFromStorage(templateId: string): Promise<void> {
  try {
    window.localStorage.removeItem(`${LS_PREFIX}${templateId}`);
    const nextIds = readIndexIds().filter((id) => id !== templateId);
    writeIndexIds(nextIds);
  } catch (err) {
    console.warn('localStorage 삭제 중 오류:', err);
  }
  await deleteLegacyDBRecord(templateId);
}

// 기존 함수명 호환 alias
export const saveDrawingToDB = saveDrawingToStorage;
export const deleteDrawingFromDB = deleteDrawingFromStorage;
