import React, { useState } from 'react';
import { ArrowUpDown, CheckCircle2, Download, Loader2, Play, X } from 'lucide-react';
import { formatDisplaySize, formatTime } from '../../shared/timeUtils.js';
import { getShortTitle } from '../../shared/titleUtils.js';
import type { AudioBook, Chapter, PlaybackStateEntity } from '../../shared/types.js';

interface ChapterListModalProps {
  isOpen: boolean;
  book: AudioBook | null;
  chapters: Chapter[];
  currentChapterId?: string;
  isAudioPlaying: boolean;
  savedState?: PlaybackStateEntity | null;
  isLoading: boolean;
  downloadedIds: Set<string>;
  downloadProgressMap: Record<string, number>;
  canDownloadOnline: boolean;
  onClose: () => void;
  onSelectChapter: (chapter: Chapter, index: number, startPositionMs?: number) => void;
  onDownloadChapter: (book: AudioBook, chapter: Chapter) => void;
  onDeleteOfflineChapter: (chapterId: string) => void;
}

export const ChapterListModal: React.FC<ChapterListModalProps> = ({
  isOpen,
  book,
  chapters,
  currentChapterId,
  isAudioPlaying,
  savedState,
  isLoading,
  downloadedIds,
  downloadProgressMap,
  canDownloadOnline,
  onClose,
  onSelectChapter,
  onDownloadChapter,
  onDeleteOfflineChapter,
}) => {
  const [isAscending, setIsAscending] = useState<boolean>(true);

  if (!isOpen || !book) return null;

  const displayChapters = isAscending ? [...chapters] : [...chapters].reverse();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="bg-white dark:bg-[#181C18] rounded-3xl max-w-lg w-full shadow-2xl border border-gray-100 dark:border-[#2B322B] max-h-[88vh] flex flex-col overflow-hidden">
        <div className="p-5 border-b border-gray-100 dark:border-[#2B322B] flex items-start justify-between">
          <div className="flex-1 pr-3 min-w-0">
            <span className="text-xs font-semibold text-brand-800 dark:text-[#81C784] uppercase tracking-wider">
              Danh sách tập
            </span>
            <h3 className="text-base sm:text-lg font-bold text-gray-900 dark:text-[#E6E9E5] mt-0.5 leading-snug break-words">
              {book.name}
            </h3>
            {chapters.length > 0 && (
              <span className="text-xs text-gray-500 dark:text-[#B8C0B6] mt-1 block">
                {chapters.length} tập •{' '}
                {isAscending ? `Tập 1 ➔ Tập ${chapters.length}` : `Tập ${chapters.length} ➔ Tập 1`}
              </span>
            )}
          </div>

          <div className="flex items-center space-x-1 flex-shrink-0">
            <button
              type="button"
              onClick={() => setIsAscending((prev) => !prev)}
              className="p-2 rounded-xl text-gray-600 dark:text-[#B8C0B6] hover:bg-gray-100 dark:hover:bg-[#232923] transition-colors"
              title={isAscending ? 'Đảo ngược thứ tự' : 'Sắp xếp từ tập 1'}
            >
              <ArrowUpDown className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-gray-400 hover:text-gray-600 dark:hover:text-[#E6E9E5] hover:bg-gray-100 dark:hover:bg-[#232923] transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {savedState && savedState.bookId === book.id && chapters.length > 0 && (
          <div
            onClick={() => {
              const targetIdx = chapters.findIndex((c) => c.id === savedState.chapterId);
              const resolvedIdx =
                targetIdx >= 0
                  ? targetIdx
                  : Math.max(0, Math.min(savedState.chapterIndex, chapters.length - 1));
              onSelectChapter(chapters[resolvedIdx], resolvedIdx, savedState.positionMs);
              onClose();
            }}
            className="mx-4 mt-4 p-3.5 bg-brand-50 dark:bg-[#1B3B1E]/70 border border-brand-200 dark:border-[#2E7D32]/50 rounded-2xl flex items-center space-x-3 cursor-pointer hover:bg-brand-100/70 dark:hover:bg-[#1B3B1E] transition-colors group shadow-sm"
          >
            <div className="w-10 h-10 rounded-full bg-brand-800 dark:bg-[#2E7D32] flex items-center justify-center text-white shadow-sm group-hover:scale-105 transition-transform flex-shrink-0">
              <Play className="w-4 h-4 fill-current ml-0.5" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-[11px] font-bold text-brand-800 dark:text-[#81C784] uppercase tracking-wider block">
                Tiếp tục nghe
              </span>
              <p className="text-sm font-bold text-gray-900 dark:text-[#E6E9E5] truncate">
                {savedState.chapterName || `Tập ${savedState.chapterIndex + 1}`}
              </p>
              <p className="text-xs text-gray-600 dark:text-[#B8C0B6] mt-0.5 font-medium">
                {savedState.durationMs > 0
                  ? `${formatTime(savedState.positionMs)} / ${formatTime(savedState.durationMs)}`
                  : formatTime(savedState.positionMs)}{' '}
                • Bấm để nghe ngay
              </p>
            </div>
          </div>
        )}

        <div className="p-4 overflow-y-auto flex-1 space-y-2">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center py-16 space-y-3">
              <Loader2 className="w-8 h-8 text-brand-800 dark:text-[#81C784] animate-spin" />
              <p className="text-xs text-gray-500 dark:text-[#B8C0B6] font-medium">
                Đang tải danh sách tập...
              </p>
            </div>
          ) : chapters.length === 0 ? (
            <div className="text-center py-16 text-gray-400 dark:text-[#B8C0B6] text-sm">
              Không tìm thấy file audio nào trong thư mục này.
            </div>
          ) : (
            displayChapters.map((chap) => {
              const originalIndex = chapters.findIndex((c) => c.id === chap.id);
              const isCurrentlyPlaying = chap.id === currentChapterId;
              const isSavedResumeChapter = Boolean(
                savedState &&
                  savedState.bookId === book.id &&
                  (chap.id === savedState.chapterId || originalIndex === savedState.chapterIndex)
              );
              const isDownloaded = downloadedIds.has(chap.id);
              const downloadPct = downloadProgressMap[chap.id];
              const isDownloading = downloadPct !== undefined;
              const shortTitle = getShortTitle(chap.name, book.name);

              const rowClass = isCurrentlyPlaying
                ? 'bg-brand-50 dark:bg-[#1B3B1E]/75 border-brand-800 dark:border-[#81C784]/60 shadow-sm'
                : isSavedResumeChapter
                  ? 'bg-brand-50/60 dark:bg-[#1B3B1E]/40 border-brand-200 dark:border-[#2B322B]'
                  : 'bg-white dark:bg-[#181C18] border-gray-100 dark:border-[#2B322B] hover:bg-gray-50 dark:hover:bg-[#232923]';

              return (
                <div
                  key={chap.id}
                  onClick={() => {
                    const startPos =
                      isSavedResumeChapter && !isCurrentlyPlaying
                        ? (savedState?.positionMs ?? 0)
                        : 0;
                    onSelectChapter(chap, originalIndex, startPos);
                    onClose();
                  }}
                  className={`flex items-center justify-between p-3.5 rounded-2xl border transition-all cursor-pointer ${rowClass}`}
                >
                  <div className="flex items-center space-x-3.5 flex-1 min-w-0 pr-2">
                    <div
                      className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 ${
                        isCurrentlyPlaying || isSavedResumeChapter
                          ? 'bg-brand-800 dark:bg-[#2E7D32] text-white'
                          : 'bg-gray-100 dark:bg-[#232923] text-gray-700 dark:text-[#B8C0B6]'
                      }`}
                    >
                      {isCurrentlyPlaying && isAudioPlaying ? (
                        <Play className="w-4 h-4 fill-current" />
                      ) : (
                        originalIndex + 1
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <p
                        className={`text-sm truncate ${
                          isCurrentlyPlaying || isSavedResumeChapter
                            ? 'font-bold text-brand-900 dark:text-[#81C784]'
                            : 'font-semibold text-gray-900 dark:text-[#E6E9E5]'
                        }`}
                      >
                        {shortTitle}
                      </p>
                      <span
                        className={`text-xs font-medium mt-0.5 block truncate ${
                          isDownloaded || isSavedResumeChapter
                            ? 'text-brand-800 dark:text-[#81C784]'
                            : 'text-gray-500 dark:text-[#B8C0B6]'
                        }`}
                      >
                        {formatDisplaySize(chap.sizeBytes)}
                        {isDownloaded ? ' • Đã tải offline' : ''}
                        {isSavedResumeChapter && !isCurrentlyPlaying && savedState
                          ? ` • Đang nghe dở: ${formatTime(savedState.positionMs)}`
                          : ''}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center space-x-1 flex-shrink-0">
                    {isDownloading ? (
                      <div className="flex items-center space-x-1 px-2 py-1 text-xs font-bold text-brand-800 dark:text-[#81C784]">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>{downloadPct}%</span>
                      </div>
                    ) : isDownloaded ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteOfflineChapter(chap.id);
                        }}
                        className="p-2 rounded-xl text-brand-800 dark:text-[#81C784] hover:bg-red-50 dark:hover:bg-red-950/40 hover:text-red-600 dark:hover:text-red-400 transition-colors"
                        title="Đã tải offline (bấm để xóa bản tải)"
                      >
                        <CheckCircle2 className="w-5 h-5" />
                      </button>
                    ) : canDownloadOnline ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDownloadChapter(book, chap);
                        }}
                        className="p-2 rounded-xl text-gray-500 dark:text-[#B8C0B6] hover:text-brand-800 dark:hover:text-[#81C784] hover:bg-brand-50 dark:hover:bg-[#1B3B1E] transition-colors"
                        title="Tải về để nghe offline"
                      >
                        <Download className="w-5 h-5" />
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="p-4 border-t border-gray-100 dark:border-[#2B322B] bg-gray-50 dark:bg-[#141714] text-right">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl text-xs font-semibold text-gray-600 dark:text-[#B8C0B6] hover:bg-gray-200 dark:hover:bg-[#232923] transition-colors"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};
