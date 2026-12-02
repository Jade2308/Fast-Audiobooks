import React from 'react';
import { ListMusic, Play } from 'lucide-react';
import { formatTime } from '../../shared/timeUtils.js';
import type { PlaybackStateEntity } from '../../shared/types.js';

interface ListeningBookCardProps {
  state: PlaybackStateEntity;
  onResume: () => void;
  onOpenChapters: () => void;
}

export const ListeningBookCard: React.FC<ListeningBookCardProps> = ({
  state,
  onResume,
  onOpenChapters,
}) => {
  const percent =
    state.durationMs > 0
      ? Math.min(100, Math.round((state.positionMs / state.durationMs) * 100))
      : 0;

  return (
    <div
      onClick={onResume}
      className="p-5 bg-white dark:bg-[#181C18] rounded-3xl border border-gray-100 dark:border-[#2B322B] hover:border-brand-300 dark:hover:border-[#81C784]/50 hover:shadow-lg transition-all cursor-pointer group space-y-4"
    >
      <div className="flex items-start justify-between">
        <div className="flex-1 pr-3 min-w-0">
          <h4 className="text-sm font-bold text-gray-900 dark:text-[#E6E9E5] line-clamp-1 group-hover:text-brand-800 dark:group-hover:text-[#81C784] transition-colors">
            {state.bookName || 'Audiobook'}
          </h4>
          <p className="text-xs font-semibold text-brand-800 dark:text-[#81C784] mt-0.5 line-clamp-1">
            {state.chapterName || 'Chương đang nghe'}
          </p>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onResume();
          }}
          className="w-11 h-11 rounded-full bg-brand-800 dark:bg-[#2E7D32] text-white flex items-center justify-center hover:bg-brand-900 dark:hover:bg-[#388E3C] shadow-md group-hover:scale-105 active:scale-95 transition-all flex-shrink-0"
          title="Tiếp tục nghe"
        >
          <Play className="w-5 h-5 fill-current ml-0.5" />
        </button>
      </div>

      <div className="space-y-1.5">
        <div className="w-full bg-[#DCE2DB] dark:bg-[#232923] h-2 rounded-full overflow-hidden">
          <div
            className="bg-brand-800 dark:bg-[#81C784] h-2 rounded-full transition-all duration-300"
            style={{ width: `${percent}%` }}
          />
        </div>

        <div className="flex justify-between text-xs text-gray-500 dark:text-[#B8C0B6] font-semibold">
          <span>
            {formatTime(state.positionMs)} /{' '}
            {state.durationMs > 0 ? formatTime(state.durationMs) : '--:--'} •{' '}
            {state.playbackSpeed ? `${state.playbackSpeed}x` : '1.0x'}
          </span>
          <span className="text-brand-800 dark:text-[#81C784] font-bold">{percent}%</span>
        </div>
      </div>

      <div className="pt-2 border-t border-gray-50 dark:border-[#2B322B] flex items-center justify-between">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenChapters();
          }}
          className="flex items-center space-x-1.5 text-xs font-bold text-gray-600 dark:text-[#B8C0B6] hover:text-brand-800 dark:hover:text-[#81C784] transition-colors"
        >
          <ListMusic className="w-4 h-4" />
          <span>Danh sách tập</span>
        </button>

        <span className="text-[11px] font-medium text-gray-400 dark:text-[#B8C0B6]">
          {new Date(state.lastPlayedAt).toLocaleDateString('vi-VN')}
        </span>
      </div>
    </div>
  );
};
