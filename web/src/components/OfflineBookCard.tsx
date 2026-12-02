import React from 'react';
import { CheckCircle2, ChevronRight, Trash2 } from 'lucide-react';
import { formatDisplaySize } from '../../shared/timeUtils.js';
import type { OfflineBookSummary } from '../../shared/types.js';

interface OfflineBookCardProps {
  book: OfflineBookSummary;
  onClick: () => void;
  onDeleteBook: () => void;
}

export const OfflineBookCard: React.FC<OfflineBookCardProps> = ({
  book,
  onClick,
  onDeleteBook,
}) => {
  return (
    <div
      onClick={onClick}
      className="p-4 bg-white dark:bg-[#181C18] rounded-2xl border border-gray-100 dark:border-[#2B322B] hover:border-brand-300 dark:hover:border-[#81C784]/50 hover:shadow-md transition-all cursor-pointer flex items-center justify-between group"
    >
      <div className="flex items-center space-x-3.5 min-w-0 pr-2">
        <div className="w-11 h-11 rounded-xl bg-brand-50 dark:bg-[#1B3B1E] border border-brand-100 dark:border-[#2B322B] flex items-center justify-center text-brand-800 dark:text-[#81C784] flex-shrink-0">
          <CheckCircle2 className="w-6 h-6" />
        </div>
        <div className="min-w-0">
          <h4 className="text-sm font-bold text-gray-900 dark:text-[#E6E9E5] group-hover:text-brand-800 dark:group-hover:text-[#81C784] transition-colors line-clamp-2">
            {book.name}
          </h4>
          <p className="text-xs font-medium text-brand-800 dark:text-[#81C784] mt-0.5">
            Đã lưu offline • {book.chapterCount} tập ({formatDisplaySize(book.totalBytes)})
          </p>
        </div>
      </div>

      <div className="flex items-center space-x-1 flex-shrink-0">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDeleteBook();
          }}
          className="p-2 rounded-xl text-gray-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
          title="Xóa toàn bộ tập offline của truyện này"
        >
          <Trash2 className="w-4 h-4" />
        </button>
        <ChevronRight className="w-5 h-5 text-gray-400 dark:text-[#B8C0B6]" />
      </div>
    </div>
  );
};
