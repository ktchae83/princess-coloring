import { SavedDrawing } from '../types/coloring';

const DB_NAME = 'princess-coloring-db';
const DB_VERSION = 1;
const STORE_NAME = 'drawings';

function openDatabase(): Promise<IDBDatabase> {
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

export async function saveDrawingToDB(drawing: SavedDrawing): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(drawing);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch (err) {
    console.warn('IndexedDB 저장 중 오류:', err);
  }
}

export async function loadDrawingFromDB(templateId: string): Promise<SavedDrawing | null> {
  try {
    const db = await openDatabase();
    const result = await new Promise<SavedDrawing | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(templateId);
      req.onsuccess = () => resolve((req.result as SavedDrawing) || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return result;
  } catch (err) {
    console.warn('IndexedDB 로드 중 오류:', err);
    return null;
  }
}

export async function loadAllDrawingsMap(): Promise<Record<string, SavedDrawing>> {
  try {
    const db = await openDatabase();
    const list = await new Promise<SavedDrawing[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as SavedDrawing[]) || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    const map: Record<string, SavedDrawing> = {};
    for (const item of list) {
      map[item.templateId] = item;
    }
    return map;
  } catch (err) {
    console.warn('IndexedDB 전체 로드 중 오류:', err);
    return {};
  }
}

export async function deleteDrawingFromDB(templateId: string): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.delete(templateId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch (err) {
    console.warn('IndexedDB 삭제 중 오류:', err);
  }
}
