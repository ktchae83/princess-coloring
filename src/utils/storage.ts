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
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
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

function openDrawingsDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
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

async function putDrawingInDB(drawing: SavedDrawing): Promise<boolean> {
  try {
    const db = await openDrawingsDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(drawing);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    return true;
  } catch {
    return false;
  }
}

async function deleteDBRecord(templateId: string): Promise<void> {
  try {
    const db = await openDrawingsDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(templateId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore cleanup error
  }
}

async function loadAllDBMap(): Promise<Record<string, SavedDrawing>> {
  try {
    const db = await openDrawingsDB();
    const list = await new Promise<SavedDrawing[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as SavedDrawing[]) || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    const map: Record<string, SavedDrawing> = {};
    for (const item of list) {
      if (item && item.templateId) {
        map[item.templateId] = item;
      }
    }
    return map;
  } catch {
    return {};
  }
}

/**
 * 현재 도안 작업 상태를 저장합니다.
 * - 동일 오리진(ktchae83.github.io)의 5MB localStorage 쿼터를 보호하기 위해 대용량 래스터 그림은
 *   IndexedDB에 우선 저장하고, localStorage에는 경량 도안 ID 인덱스만 유지합니다.
 * - IndexedDB 사용이 불가능한 환경에서는 기존 localStorage 경량 압축(WebP/JPEG) 저장으로 폴백합니다.
 */
export async function saveDrawingToStorage(drawing: SavedDrawing): Promise<void> {
  const savedToDb = await putDrawingInDB(drawing);
  if (savedToDb) {
    try {
      // 동일 오리진 localStorage 용량 확보를 위해 기존 대용량 키가 남아 있으면 제거
      window.localStorage.removeItem(`${LS_PREFIX}${drawing.templateId}`);
    } catch {
      // ignore
    }
    const ids = readIndexIds();
    if (!ids.includes(drawing.templateId)) {
      writeIndexIds([...ids, drawing.templateId]);
    }
    return;
  }

  // IndexedDB 불가 환경: localStorage 폴백 + 용량 부족 시 경량 압축 재시도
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
 * 저장된 모든 도안 작업을 불러옵니다.
 * - 과거 localStorage에 저장된 대용량 그림이 있으면 IndexedDB로 자동 이관하고 localStorage 공간을 회수합니다.
 * - localStorage 인덱스(LS_INDEX_KEY)에 등록된 활성 작품만 반환하여 스토리지 초기화 시 일관성을 보장합니다.
 */
export async function loadAllDrawingsMap(): Promise<Record<string, SavedDrawing>> {
  const map: Record<string, SavedDrawing> = {};
  const indexedIds = new Set<string>(readIndexIds());
  const legacyLsItems: SavedDrawing[] = [];

  // 1. 기존 localStorage에 남아 있는 대용량 그림 키 스캔
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(LS_PREFIX)) {
        const raw = window.localStorage.getItem(k);
        if (!raw) continue;
        try {
          const parsed = JSON.parse(raw) as SavedDrawing;
          if (parsed && parsed.templateId) {
            legacyLsItems.push(parsed);
            indexedIds.add(parsed.templateId);
          }
        } catch {
          // ignore corrupted item
        }
      }
    }
  } catch (err) {
    console.warn('localStorage 스캔 중 오류:', err);
  }

  // 2. IndexedDB에서 전체 로드 후 활성 인덱스에 속한 항목만 반영
  const dbMap = await loadAllDBMap();
  for (const id of indexedIds) {
    if (dbMap[id]) {
      map[id] = dbMap[id];
    }
  }

  // 3. 기존 localStorage 대용량 항목을 IndexedDB로 이관하고 localStorage 공간 회수
  for (const item of legacyLsItems) {
    const existing = map[item.templateId];
    const newest = !existing || item.updatedAt >= existing.updatedAt ? item : existing;
    map[item.templateId] = newest;
    const migrated = await putDrawingInDB(newest);
    if (migrated) {
      try {
        window.localStorage.removeItem(`${LS_PREFIX}${item.templateId}`);
      } catch {
        // ignore
      }
    }
  }

  if (legacyLsItems.length > 0) {
    writeIndexIds([...indexedIds]);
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
  await deleteDBRecord(templateId);
}
