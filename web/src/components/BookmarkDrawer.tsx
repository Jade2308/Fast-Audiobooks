import React from 'react';
import { Bookmark, Plus, Trash2, X } from 'lucide-react';
import { formatTime } from '../../shared/timeUtils.js';
import type { BookmarkEntity } from '../../shared/types.js';

interface BookmarkDrawerProps {
  isOpen: boolean;
  bookTitle: string;
  bookmarks: BookmarkEntity[];
  onClose: () => void;
  onJumpToBookmark: (bookmark: BookmarkEntity) => void;
  onAddBookmark: () => void;
  onDeleteBookmark: (id: string | number) => void;
}

export const BookmarkDrawer: React.FC<BookmarkDrawerProps> = ({
  isOpen,
  bookTitle,
  bookmarks,
  onClose,
  onJumpToBookmark,
  onAddBookmark,
  onDeleteBookmark,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="bg-white dark:bg-[#181C18] rounded-3xl max-w-md w-full shadow-2xl border border-gray-100 dark:border-[#2B322B] max-h-[80vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between p-5 border-b border-gray-100 dark:border-[#2B322B]">
          <div className="flex items-center space-x-2 text-brand-800 dark:text-[#81C784] min-w-0">
            <Bookmark className="w-5 h-5 flex-shrink-0" />
            <div className="min-w-0">
              <h3 className="text-lg font-bold text-gray-900 dark:text-[#E6E9E5]">Dấu trang</h3>
              {bookTitle && (
                <p className="text-[11px] text-gray-500 dark:text-[#B8C0B6] truncate">{bookTitle}</p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-gray-400 hover:text-gray-600 dark:hover:text-[#E6E9E5] hover:bg-gray-100 dark:hover:bg-[#232923] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 bg-brand-50 dark:bg-[#1B3B1E]/60 border-b border-brand-100 dark:border-[#2B322B] flex items-center justify-between">
          <span className="text-xs text-brand-900 dark:text-[#C8E6C9] font-medium">
            Đánh dấu đoạn đang nghe
          </span>
          <button
            type="button"
            onClick={onAddBookmark}
            className="flex items-center space-x-1.5 px-3 py-1.5 bg-brand-800 dark:bg-[#2E7D32] text-white rounded-xl text-xs font-semibold hover:bg-brand-900 transition-colors shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Thêm dấu trang</span>
          </button>
        </div>

        <div className="p-4 overflow-y-auto flex-1 space-y-2">
          {bookmarks.length === 0 ? (
            <div className="text-center py-10 text-gray-400 dark:text-[#B8C0B6] text-sm">
              Chưa có dấu trang nào cho truyện này.
            </div>
          ) : (
            bookmarks.map((bm) => (
              <div
                key={bm.id}
                onClick={() => {
                  onJumpToBookmark(bm);
                  onClose();
                }}
                className="flex items-center justify-between p-3 rounded-2xl bg-gray-50 dark:bg-[#232923] hover:bg-brand-50/70 dark:hover:bg-[#1B3B1E]/60 border border-gray-100 dark:border-[#2B322B] transition-colors cursor-pointer"
              >
                <div className="flex-1 min-w-0 pr-3">
                  <p className="text-sm font-semibold text-gray-900 dark:text-[#E6E9E5] truncate">
                    {bm.chapterTitle}
                  </p>
                  <p className="text-xs font-medium text-brand-800 dark:text-[#81C784] mt-0.5">
                    Vị trí: {formatTime(bm.positionMs)}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteBookmark(bm.id);
                  }}
                  className="p-2 text-gray-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-xl transition-colors"
                  title="Xóa dấu trang"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))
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
