import { useCallback, useEffect, useState } from 'react';
import type { AudioBook, Chapter, OfflineBookSummary } from '../../shared/types.js';
import { apiClient } from '../services/apiClient.js';
import { offlineStore } from '../services/offlineStore.js';

export function useOfflineDownloads(onError?: (msg: string) => void) {
  const [downloadedIds, setDownloadedIds] = useState<Set<string>>(() => new Set());
  const [offlineBooks, setOfflineBooks] = useState<OfflineBookSummary[]>([]);
  const [downloadProgressMap, setDownloadProgressMap] = useState<Record<string, number>>({});

  const refreshOfflineState = useCallback(async () => {
    const [ids, books] = await Promise.all([
      offlineStore.getDownloadedChapterIds(),
      offlineStore.getOfflineBooks(),
    ]);
    setDownloadedIds(ids);
    setOfflineBooks(books);
  }, []);

  useEffect(() => {
    void refreshOfflineState();
  }, [refreshOfflineState]);

  const downloadChapter = useCallback(
    async (book: AudioBook, chapter: Chapter) => {
      if (downloadProgressMap[chapter.id] !== undefined) return;

      setDownloadProgressMap((prev) => ({ ...prev, [chapter.id]: 1 }));

      try {
        const res = await fetch(apiClient.getDownloadUrl(chapter.id), {
          credentials: 'same-origin',
        });
        if (!res.ok) {
          throw new Error(`Không tải được chương (HTTP ${res.status})`);
        }

        const totalBytes = Number(res.headers.get('content-length')) || chapter.sizeBytes || 0;
        const mimeType = res.headers.get('content-type') || chapter.mimeType || 'audio/mp4';

        let blob: Blob;
        if (res.body && totalBytes > 0) {
          const reader = res.body.getReader();
          const chunks: BlobPart[] = [];
          let received = 0;

          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value) {
              chunks.push(value);
              received += value.byteLength;
              const pct = Math.min(99, Math.max(1, Math.round((received / totalBytes) * 100)));
              setDownloadProgressMap((prev) => ({ ...prev, [chapter.id]: pct }));
            }
          }
          blob = new Blob(chunks, { type: mimeType });
        } else {
          blob = await res.blob();
        }

        await offlineStore.saveChapter(
          {
            chapterId: chapter.id,
            bookId: book.id,
            bookName: book.name,
            chapterName: chapter.name,
            sizeBytes: blob.size || chapter.sizeBytes,
            mimeType,
            index: chapter.index,
            downloadedAt: Date.now(),
          },
          blob
        );

        await refreshOfflineState();
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Lỗi tải file offline';
        onError?.(msg);
      } finally {
        setDownloadProgressMap((prev) => {
          const next = { ...prev };
          delete next[chapter.id];
          return next;
        });
      }
    },
    [downloadProgressMap, onError, refreshOfflineState]
  );

  const deleteOfflineChapter = useCallback(
    async (chapterId: string) => {
      await offlineStore.deleteChapter(chapterId);
      await refreshOfflineState();
    },
    [refreshOfflineState]
  );

  const deleteOfflineBook = useCallback(
    async (bookId: string) => {
      await offlineStore.deleteBook(bookId);
      await refreshOfflineState();
    },
    [refreshOfflineState]
  );

  return {
    downloadedIds,
    offlineBooks,
    downloadProgressMap,
    refreshOfflineState,
    downloadChapter,
    deleteOfflineChapter,
    deleteOfflineBook,
  };
}
