import React from 'react';
import { Headphones, Loader2, Pause, Play, SkipForward } from 'lucide-react';
import { formatTime } from '../../shared/timeUtils.js';
import { getShortTitle } from '../../shared/titleUtils.js';
import type { AudioBook, Chapter } from '../../shared/types.js';

interface MiniPlayerProps {
  book: AudioBook | null;
  chapter: Chapter | null;
  isPlaying: boolean;
  isBuffering: boolean;
  positionMs: number;
  durationMs: number;
  hasNextChapter: boolean;
  onTogglePlay: () => void;
  onSkipNext: () => void;
  onOpenPlayer: () => void;
}

export const MiniPlayer: React.FC<MiniPlayerProps> = ({
  book,
  chapter,
  isPlaying,
  isBuffering,
  positionMs,
  durationMs,
  hasNextChapter,
  onTogglePlay,
  onSkipNext,
  onOpenPlayer,
}) => {
  if (!book || !chapter) return null;

  const progressPercent = durationMs > 0 ? Math.min(100, (positionMs / durationMs) * 100) : 0;
  const shortTitle = getShortTitle(chapter.name, book.name);

  return (
    <div className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#181C18]/95 backdrop-blur-md border-t border-brand-200 dark:border-[#2B322B] shadow-2xl transition-colors">
      <div className="w-full bg-[#DCE2DB] dark:bg-[#232923] h-1">
        <div
          className="bg-brand-800 dark:bg-[#81C784] h-1 transition-all duration-300"
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      <div className="max-w-7xl mx-auto px-4 py-2.5 flex items-center justify-between">
        <div
          onClick={onOpenPlayer}
          className="flex items-center space-x-3 flex-1 min-w-0 cursor-pointer group"
        >
          <div className="w-10 h-10 rounded-xl bg-brand-50 dark:bg-[#1B3B1E] border border-brand-200 dark:border-[#2B322B] flex items-center justify-center text-brand-800 dark:text-[#81C784] shadow-sm flex-shrink-0 group-hover:scale-105 transition-transform">
            <Headphones className="w-5 h-5" />
          </div>

          <div className="min-w-0 pr-3">
            <p className="text-sm font-extrabold text-gray-900 dark:text-[#E6E9E5] truncate">
              {shortTitle}
            </p>
            <p className="text-xs font-semibold text-brand-800 dark:text-[#81C784] truncate">
              {book.name}
            </p>
            <p className="text-[11px] text-gray-500 dark:text-[#B8C0B6] font-medium">
              {formatTime(positionMs)} / {durationMs > 0 ? formatTime(durationMs) : '--:--'}
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-1.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onTogglePlay();
            }}
            className="w-11 h-11 rounded-full bg-brand-800 dark:bg-[#2E7D32] text-white flex items-center justify-center hover:bg-brand-900 dark:hover:bg-[#388E3C] shadow-md hover:scale-105 active:scale-95 transition-all"
            title={isPlaying ? 'Tạm dừng' : 'Phát'}
          >
            {isBuffering ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : isPlaying ? (
              <Pause className="w-5 h-5 fill-current" />
            ) : (
              <Play className="w-5 h-5 fill-current ml-0.5" />
            )}
          </button>

          <button
            type="button"
            disabled={!hasNextChapter}
            onClick={(e) => {
              e.stopPropagation();
              onSkipNext();
            }}
            className="p-2 text-gray-600 dark:text-[#B8C0B6] hover:text-brand-800 dark:hover:text-[#81C784] hover:bg-gray-100 dark:hover:bg-[#232923] rounded-full transition-colors disabled:opacity-30"
            title="Chương tiếp theo"
          >
            <SkipForward className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
};
