import { naturalCompare } from '../../shared/titleUtils.js';
import type { Chapter, OfflineBookSummary, OfflineChapterRecord } from '../../shared/types.js';

const DB_NAME = 'fast_audiobooks_db';
const DB_VERSION = 1;
const STORE_CHAPTERS = 'offline_chapters';

interface StoredChapterRow extends OfflineChapterRecord {
  blob: Blob;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Trình duyệt không hỗ trợ IndexedDB để lưu offline.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_CHAPTERS)) {
        const store = db.createObjectStore(STORE_CHAPTERS, { keyPath: 'chapterId' });
        store.createIndex('by_bookId', 'bookId', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Không mở được IndexedDB'));
  });
}

function withStore<T>(
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(STORE_CHAPTERS, mode);
        const store = tx.objectStore(STORE_CHAPTERS);
        const req = fn(store);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error('IndexedDB request failed'));
        tx.oncomplete = () => db.close();
        tx.onerror = () => db.close();
      })
  );
}

export const offlineStore = {
  async saveChapter(record: OfflineChapterRecord, blob: Blob): Promise<void> {
    const row: StoredChapterRow = { ...record, blob };
    await withStore('readwrite', (store) => store.put(row));
  },

  async getChapterBlob(chapterId: string): Promise<{ blob: Blob; mimeType: string } | null> {
    try {
      const row = await withStore<StoredChapterRow | undefined>('readonly', (store) =>
        store.get(chapterId)
      );
      if (!row?.blob) return null;
      return { blob: row.blob, mimeType: row.mimeType || 'audio/mp4' };
    } catch {
      return null;
    }
  },

  async getAllMetadata(): Promise<OfflineChapterRecord[]> {
    try {
      const rows = await withStore<StoredChapterRow[]>('readonly', (store) => store.getAll());
      return rows.map(({ blob: _blob, ...meta }) => meta);
    } catch {
      return [];
    }
  },

  async getDownloadedChapterIds(): Promise<Set<string>> {
    const meta = await this.getAllMetadata();
    return new Set(meta.map((m) => m.chapterId));
  },

  async getOfflineBooks(): Promise<OfflineBookSummary[]> {
    const meta = await this.getAllMetadata();
    const byBook = new Map<string, OfflineBookSummary>();

    for (const item of meta) {
      const existing = byBook.get(item.bookId);
      if (existing) {
        existing.chapterCount += 1;
        existing.totalBytes += item.sizeBytes;
      } else {
        byBook.set(item.bookId, {
          id: item.bookId,
          name: item.bookName || 'Audiobook',
          chapterCount: 1,
          totalBytes: item.sizeBytes,
        });
      }
    }

    return Array.from(byBook.values()).sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
    );
  },

  async getOfflineChapters(bookId: string): Promise<Chapter[]> {
    try {
      const db = await openDb();
      const rows = await new Promise<StoredChapterRow[]>((resolve, reject) => {
        const tx = db.transaction(STORE_CHAPTERS, 'readonly');
        const idx = tx.objectStore(STORE_CHAPTERS).index('by_bookId');
        const req = idx.getAll(bookId);
        req.onsuccess = () => resolve(req.result as StoredChapterRow[]);
        req.onerror = () => reject(req.error);
        tx.oncomplete = () => db.close();
      });

      const chapters: Chapter[] = rows.map((r) => ({
        id: r.chapterId,
        name: r.chapterName,
        sizeBytes: r.sizeBytes,
        index: r.index,
        mimeType: r.mimeType,
      }));
      chapters.sort((a, b) => naturalCompare(a.name, b.name));
      return chapters.map((c, idx) => ({ ...c, index: idx }));
    } catch {
      return [];
    }
  },

  async deleteChapter(chapterId: string): Promise<void> {
    await withStore('readwrite', (store) => store.delete(chapterId));
  },

  async deleteBook(bookId: string): Promise<void> {
    const chapters = await this.getOfflineChapters(bookId);
    for (const ch of chapters) {
      await this.deleteChapter(ch.id);
    }
  },
};
