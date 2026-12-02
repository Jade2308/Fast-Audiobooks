import React, { useState } from 'react';
import {
  Bookmark,
  FastForward,
  Gauge,
  Headphones,
  ListMusic,
  Loader2,
  Moon,
  Pause,
  Play,
  Rewind,
  RotateCcw,
  RotateCw,
  SkipBack,
  SkipForward,
  X,
} from 'lucide-react';
import { formatTime } from '../../shared/timeUtils.js';
import { getShortTitle } from '../../shared/titleUtils.js';
import type { AudioBook, Chapter, SleepTimerUiState, ThemeMode } from '../../shared/types.js';
import { ThemeModeMenuButton } from './ThemeModeMenuButton.js';

interface PlayerModalProps {
  isOpen: boolean;
  book: AudioBook | null;
  chapter: Chapter | null;
  chapterIndex: number;
  totalChapters: number;
  isPlaying: boolean;
  isBuffering: boolean;
  positionMs: number;
  durationMs: number;
  speed: number;
  sleepTimerState: SleepTimerUiState;
  themeMode: ThemeMode;
  onSelectTheme: (mode: ThemeMode) => void;
  onClose: () => void;
  onTogglePlay: () => void;
  onSeek: (ms: number) => void;
  onSkipForward: (ms: number) => void;
  onSkipBackward: (ms: number) => void;
  onSkipNext: () => void;
  onSkipPrevious: () => void;
  onOpenSpeed: () => void;
  onOpenSleepTimer: () => void;
  onOpenBookmarks: () => void;
  onOpenChapters: () => void;
}

export const PlayerModal: React.FC<PlayerModalProps> = ({
  isOpen,
  book,
  chapter,
  chapterIndex,
  totalChapters,
  isPlaying,
  isBuffering,
  positionMs,
  durationMs,
  speed,
  sleepTimerState,
  themeMode,
  onSelectTheme,
  onClose,
  onTogglePlay,
  onSeek,
  onSkipForward,
  onSkipBackward,
  onSkipNext,
  onSkipPrevious,
  onOpenSpeed,
  onOpenSleepTimer,
  onOpenBookmarks,
  onOpenChapters,
}) => {
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [dragPositionMs, setDragPositionMs] = useState<number>(0);

  if (!isOpen || !book || !chapter) return null;

  const currentPos = isDragging ? dragPositionMs : positionMs;
  const progressPercent = durationMs > 0 ? Math.min(100, (currentPos / durationMs) * 100) : 0;
  const remainingMs = Math.max(0, durationMs - currentPos);
  const shortTitle = getShortTitle(chapter.name, book.name);

  const sleepPillLabel =
    sleepTimerState.remainingMinutes !== null
      ? `${sleepTimerState.remainingMinutes}p`
      : sleepTimerState.isWaitingRestart && sleepTimerState.configuredMinutes > 0
        ? `↻ ${sleepTimerState.configuredMinutes}p`
        : 'Hẹn giờ';

  const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    const targetMs = (val / 100) * durationMs;
    setDragPositionMs(targetMs);
  };

  const handleSliderStart = () => {
    setIsDragging(true);
    setDragPositionMs(positionMs);
  };

  const handleSliderEnd = () => {
    setIsDragging(false);
    onSeek(dragPositionMs);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="bg-white dark:bg-[#181C18] rounded-3xl max-w-lg w-full shadow-2xl border border-gray-100 dark:border-[#2B322B] flex flex-col overflow-hidden max-h-[95vh]">
        <div className="p-4 px-5 border-b border-gray-100 dark:border-[#2B322B] flex items-center justify-between">
          <span className="text-sm font-bold text-gray-800 dark:text-[#E6E9E5]">Đang phát</span>
          <div className="flex items-center space-x-1">
            <ThemeModeMenuButton themeMode={themeMode} onSelectTheme={onSelectTheme} />
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-full text-gray-400 hover:text-gray-700 dark:hover:text-[#E6E9E5] hover:bg-gray-100 dark:hover:bg-[#232923] transition-colors"
              title="Thu nhỏ"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-6 overflow-y-auto flex-1 flex flex-col justify-between items-center space-y-6">
          <div className="text-center w-full max-w-sm">
            <h4 className="text-sm font-bold text-brand-800 dark:text-[#81C784] line-clamp-3 uppercase tracking-wide">
              {book.name}
            </h4>
            <h2 className="text-xl font-extrabold text-gray-900 dark:text-[#E6E9E5] mt-1.5 line-clamp-2 leading-tight">
              {shortTitle}
            </h2>
          </div>

          <div className="w-40 h-40 rounded-3xl bg-brand-50 dark:bg-[#1B3B1E] border border-brand-100 dark:border-[#2B322B] flex items-center justify-center shadow-inner">
            <Headphones className="w-20 h-20 text-brand-800 dark:text-[#81C784]" />
          </div>

          <div className="w-full space-y-5">
            <div className="space-y-1">
              <div className="relative flex items-center w-full h-6">
                <div className="w-full h-1.5 bg-[#DCE2DB] dark:bg-[#232923] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-brand-800 dark:bg-[#81C784] rounded-full"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="0.1"
                  value={progressPercent}
                  onChange={handleSliderChange}
                  onMouseDown={handleSliderStart}
                  onMouseUp={handleSliderEnd}
                  onTouchStart={handleSliderStart}
                  onTouchEnd={handleSliderEnd}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                  aria-label="Thanh thời gian"
                />
                <div
                  className="pointer-events-none absolute w-4 h-4 rounded-full bg-brand-800 dark:bg-[#81C784] shadow-md border-2 border-white dark:border-[#181C18] -translate-x-1/2"
                  style={{ left: `${progressPercent}%` }}
                />
              </div>
              <div className="flex justify-between text-xs text-gray-500 dark:text-[#B8C0B6] font-semibold px-0.5">
                <span>{formatTime(currentPos)}</span>
                <span>{durationMs > 0 ? `-${formatTime(remainingMs)}` : '--:--'}</span>
              </div>
            </div>

            <div className="flex items-center justify-evenly py-1">
              <button
                type="button"
                onClick={() => onSkipBackward(60_000)}
                className="flex flex-col items-center p-2 rounded-full text-gray-700 dark:text-[#E6E9E5] hover:text-brand-800 dark:hover:text-[#81C784] hover:bg-gray-100 dark:hover:bg-[#232923] transition-colors"
                title="Lùi 1 phút (Phím J)"
              >
                <Rewind className="w-6 h-6" />
                <span className="text-[10px] font-bold text-gray-500 dark:text-[#B8C0B6] mt-0.5">
                  1m
                </span>
              </button>

              <button
                type="button"
                onClick={() => onSkipBackward(10_000)}
                className="flex flex-col items-center p-2 rounded-full text-gray-700 dark:text-[#E6E9E5] hover:text-brand-800 dark:hover:text-[#81C784] hover:bg-gray-100 dark:hover:bg-[#232923] transition-colors"
                title="Lùi 10 giây (Phím Mũi tên Trái)"
              >
                <RotateCcw className="w-6 h-6" />
                <span className="text-[10px] font-bold text-gray-500 dark:text-[#B8C0B6] mt-0.5">
                  10s
                </span>
              </button>

              <button
                type="button"
                onClick={onTogglePlay}
                className="w-16 h-16 rounded-full bg-brand-800 dark:bg-[#2E7D32] text-white flex items-center justify-center hover:bg-brand-900 dark:hover:bg-[#388E3C] shadow-lg hover:scale-105 active:scale-95 transition-all"
                title="Phát / Tạm dừng (Phím Space)"
              >
                {isBuffering ? (
                  <Loader2 className="w-8 h-8 animate-spin" />
                ) : isPlaying ? (
                  <Pause className="w-8 h-8 fill-current" />
                ) : (
                  <Play className="w-8 h-8 fill-current ml-1" />
                )}
              </button>

              <button
                type="button"
                onClick={() => onSkipForward(10_000)}
                className="flex flex-col items-center p-2 rounded-full text-gray-700 dark:text-[#E6E9E5] hover:text-brand-800 dark:hover:text-[#81C784] hover:bg-gray-100 dark:hover:bg-[#232923] transition-colors"
                title="Tiến 10 giây (Phím Mũi tên Phải)"
              >
                <RotateCw className="w-6 h-6" />
                <span className="text-[10px] font-bold text-gray-500 dark:text-[#B8C0B6] mt-0.5">
                  10s
                </span>
              </button>

              <button
                type="button"
                onClick={() => onSkipForward(60_000)}
                className="flex flex-col items-center p-2 rounded-full text-gray-700 dark:text-[#E6E9E5] hover:text-brand-800 dark:hover:text-[#81C784] hover:bg-gray-100 dark:hover:bg-[#232923] transition-colors"
                title="Tiến 1 phút (Phím L)"
              >
                <FastForward className="w-6 h-6" />
                <span className="text-[10px] font-bold text-gray-500 dark:text-[#B8C0B6] mt-0.5">
                  1m
                </span>
              </button>
            </div>

            <div className="flex items-center justify-between px-2 pt-1">
              <button
                type="button"
                onClick={onSkipPrevious}
                disabled={chapterIndex === 0}
                className="p-2 rounded-full text-gray-700 dark:text-[#E6E9E5] hover:bg-gray-100 dark:hover:bg-[#232923] disabled:opacity-30 transition-colors"
                title="Tập trước"
              >
                <SkipBack className="w-6 h-6" />
              </button>

              <button
                type="button"
                onClick={onOpenSpeed}
                className="flex items-center space-x-1.5 px-3.5 py-1.5 rounded-xl bg-brand-50 dark:bg-[#1B3B1E] border border-brand-200 dark:border-[#81C784]/35 text-brand-900 dark:text-[#C8E6C9] hover:bg-brand-100 dark:hover:bg-[#234927] transition-colors text-xs font-bold shadow-sm"
              >
                <Gauge className="w-3.5 h-3.5 text-brand-800 dark:text-[#81C784]" />
                <span>{speed.toFixed(2).replace(/\.00$/, '.0')}x</span>
              </button>

              <button
                type="button"
                onClick={onOpenSleepTimer}
                className="flex items-center space-x-1.5 px-3.5 py-1.5 rounded-xl bg-brand-50 dark:bg-[#1B3B1E] border border-brand-200 dark:border-[#81C784]/35 text-brand-900 dark:text-[#C8E6C9] hover:bg-brand-100 dark:hover:bg-[#234927] transition-colors text-xs font-bold shadow-sm"
              >
                <Moon className="w-3.5 h-3.5 text-brand-800 dark:text-[#81C784]" />
                <span>{sleepPillLabel}</span>
              </button>

              <button
                type="button"
                onClick={onSkipNext}
                disabled={chapterIndex >= totalChapters - 1}
                className="p-2 rounded-full text-gray-700 dark:text-[#E6E9E5] hover:bg-gray-100 dark:hover:bg-[#232923] disabled:opacity-30 transition-colors"
                title="Tập sau"
              >
                <SkipForward className="w-6 h-6" />
              </button>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-gray-100 dark:border-[#2B322B]">
              <button
                type="button"
                onClick={onOpenBookmarks}
                className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-brand-800 dark:text-[#81C784] hover:bg-brand-50 dark:hover:bg-[#1B3B1E]/60 font-bold text-xs transition-colors"
              >
                <Bookmark className="w-4 h-4" />
                <span>Đánh dấu</span>
              </button>

              <button
                type="button"
                onClick={onOpenChapters}
                className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-brand-800 dark:text-[#81C784] hover:bg-brand-50 dark:hover:bg-[#1B3B1E]/60 font-bold text-xs transition-colors"
              >
                <ListMusic className="w-4 h-4" />
                <span>
                  Tập ({chapterIndex + 1}/{Math.max(1, totalChapters)})
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
