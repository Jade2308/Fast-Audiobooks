import React from 'react';
import { ChevronRight, Folder } from 'lucide-react';
import type { AudioBook } from '../../shared/types.js';

interface BookCardProps {
  book: AudioBook;
  onClick: () => void;
}

export const BookCard: React.FC<BookCardProps> = ({ book, onClick }) => {
  return (
    <div
      onClick={onClick}
      className="p-4 bg-white dark:bg-[#181C18] rounded-2xl border border-gray-100 dark:border-[#2B322B] hover:border-brand-300 dark:hover:border-[#81C784]/50 hover:shadow-md transition-all cursor-pointer flex items-center justify-between group"
    >
      <div className="flex items-center space-x-3.5 min-w-0 pr-3">
        <div className="w-11 h-11 rounded-xl bg-brand-50 dark:bg-[#1B3B1E] border border-brand-100 dark:border-[#2B322B] flex items-center justify-center text-brand-800 dark:text-[#81C784] flex-shrink-0 group-hover:scale-105 transition-transform">
          <Folder className="w-6 h-6" />
        </div>
        <div className="min-w-0">
          <h4 className="text-sm font-bold text-gray-900 dark:text-[#E6E9E5] group-hover:text-brand-800 dark:group-hover:text-[#81C784] transition-colors line-clamp-2">
            {book.name}
          </h4>
        </div>
      </div>

      <ChevronRight className="w-5 h-5 text-gray-400 dark:text-[#B8C0B6] group-hover:text-brand-800 dark:group-hover:text-[#81C784] group-hover:translate-x-0.5 transition-all flex-shrink-0" />
    </div>
  );
};
