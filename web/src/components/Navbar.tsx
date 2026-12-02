import React from 'react';
import { Headphones, LogIn, LogOut, RefreshCw, RotateCw } from 'lucide-react';
import type { ThemeMode, UserProfile } from '../../shared/types.js';
import { ThemeModeMenuButton } from './ThemeModeMenuButton.js';

interface NavbarProps {
  isAuthenticated: boolean;
  userProfile: UserProfile | null;
  isSyncing: boolean;
  syncNotification: string | null;
  themeMode: ThemeMode;
  onSelectTheme: (mode: ThemeMode) => void;
  onSync: () => void;
  onRefresh: () => void;
  onLogout: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  isAuthenticated,
  userProfile,
  isSyncing,
  syncNotification,
  themeMode,
  onSelectTheme,
  onSync,
  onRefresh,
  onLogout,
}) => {
  return (
    <header className="bg-white dark:bg-[#181C18] border-b border-gray-100 dark:border-[#2B322B] sticky top-0 z-30 shadow-sm transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-2xl bg-brand-50 dark:bg-[#1B3B1E] border border-brand-200 dark:border-[#2B322B] flex items-center justify-center text-brand-800 dark:text-[#81C784] shadow-sm">
            <Headphones className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-black text-gray-900 dark:text-[#E6E9E5] tracking-tight leading-none">
              Fast Audiobooks
            </h1>
            <span className="text-[11px] font-semibold text-brand-800 dark:text-[#81C784] block mt-0.5">
              Cloud &amp; Offline Web
            </span>
          </div>
        </div>

        <div className="flex items-center space-x-1.5 sm:space-x-2.5">
          {isAuthenticated && (
            <>
              <button
                type="button"
                onClick={onSync}
                disabled={isSyncing}
                className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-brand-50 dark:bg-[#1B3B1E] border border-brand-200 dark:border-[#2B322B] text-brand-900 dark:text-[#C8E6C9] text-xs font-bold hover:bg-brand-100 dark:hover:bg-[#234927] disabled:opacity-50 transition-all shadow-sm"
                title="Đồng bộ tiến độ nghe 2 chiều với Google Drive"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 text-brand-800 dark:text-[#81C784] ${
                    isSyncing ? 'animate-spin' : ''
                  }`}
                />
                <span className="hidden sm:inline">
                  {isSyncing ? 'Đang đồng bộ...' : 'Đồng bộ Drive'}
                </span>
              </button>

              <button
                type="button"
                onClick={onRefresh}
                className="p-2 rounded-xl text-gray-600 dark:text-[#B8C0B6] hover:text-gray-900 dark:hover:text-[#E6E9E5] hover:bg-gray-100 dark:hover:bg-[#232923] transition-colors"
                title="Tải lại danh sách truyện"
                aria-label="Tải lại"
              >
                <RotateCw className="w-4 h-4" />
              </button>
            </>
          )}

          <ThemeModeMenuButton themeMode={themeMode} onSelectTheme={onSelectTheme} />

          {isAuthenticated ? (
            <div className="flex items-center space-x-2 pl-2 border-l border-gray-200 dark:border-[#2B322B]">
              {userProfile?.picture ? (
                <img
                  src={userProfile.picture}
                  alt={userProfile.name}
                  className="w-8 h-8 rounded-full border border-gray-200 dark:border-[#3E463E]"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-brand-100 dark:bg-[#1B3B1E] text-brand-900 dark:text-[#C8E6C9] flex items-center justify-center font-bold text-xs">
                  {userProfile?.name?.charAt(0) || 'U'}
                </div>
              )}

              <span className="text-xs font-semibold text-gray-800 dark:text-[#E6E9E5] hidden md:inline max-w-[140px] truncate">
                {userProfile?.name || 'Đã đăng nhập'}
              </span>

              <button
                type="button"
                onClick={onLogout}
                className="p-1.5 text-gray-400 hover:text-red-600 dark:hover:text-red-400 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                title="Đăng xuất"
                aria-label="Đăng xuất"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <a
              href="/auth/login"
              className="flex items-center space-x-1.5 px-3.5 py-2 rounded-xl bg-brand-800 hover:bg-brand-900 dark:bg-[#2E7D32] dark:hover:bg-[#388E3C] text-white text-xs font-bold transition-colors shadow-sm"
            >
              <LogIn className="w-4 h-4" />
              <span>Đăng nhập Google</span>
            </a>
          )}
        </div>
      </div>

      {syncNotification && (
        <div className="bg-brand-100 dark:bg-[#1B3B1E] border-t border-brand-200 dark:border-[#2B322B] px-4 py-1.5 text-center text-xs font-semibold text-brand-900 dark:text-[#C8E6C9]">
          {syncNotification}
        </div>
      )}
    </header>
  );
};
