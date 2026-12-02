import React from 'react';
import { AlertCircle, Headphones, LogIn } from 'lucide-react';
import type { OfflineBookSummary } from '../../shared/types.js';

interface SignInScreenProps {
  oauthConfigured: boolean;
  authError: string | null;
  offlineBooks: OfflineBookSummary[];
  onUseOfflineMode?: () => void;
}

export const SignInScreen: React.FC<SignInScreenProps> = ({
  oauthConfigured,
  authError,
  offlineBooks,
  onUseOfflineMode,
}) => {
  return (
    <div className="flex flex-col items-center justify-center py-16 px-4 text-center max-w-md mx-auto space-y-6">
      <div className="w-24 h-24 rounded-3xl bg-brand-50 dark:bg-[#1B3B1E] border border-brand-200 dark:border-[#2B322B] flex items-center justify-center text-brand-800 dark:text-[#81C784] shadow-md">
        <Headphones className="w-12 h-12" />
      </div>

      <div>
        <h2 className="text-2xl font-black text-gray-900 dark:text-[#E6E9E5] tracking-tight">
          Fast Audiobooks
        </h2>
        <p className="text-sm text-gray-600 dark:text-[#B8C0B6] mt-2 leading-relaxed">
          Phát truyện nói .m4a siêu nhẹ trực tiếp từ Google Drive cá nhân. Đồng bộ tiến độ 2 chiều
          với ứng dụng Android và hỗ trợ tải nghe offline.
        </p>
      </div>

      {!oauthConfigured && (
        <div className="w-full p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs text-left space-y-1.5">
          <div className="flex items-center space-x-2 font-bold">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>Server chưa cấu hình Google OAuth</span>
          </div>
          <p>
            Cần thiết lập biến môi trường <code className="font-mono">GOOGLE_CLIENT_ID</code> và{' '}
            <code className="font-mono">GOOGLE_CLIENT_SECRET</code> trên Render (hoặc{' '}
            <code className="font-mono">web/.env</code> khi chạy local).
          </p>
        </div>
      )}

      {authError && (
        <div className="w-full p-3.5 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-800 dark:text-red-200 text-xs font-semibold flex items-center space-x-2 text-left">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{authError}</span>
        </div>
      )}

      <div className="w-full space-y-3">
        <a
          href="/auth/login"
          className={`w-full py-3.5 px-6 rounded-2xl font-bold transition-all shadow-lg flex items-center justify-center space-x-2 ${
            oauthConfigured
              ? 'bg-brand-800 hover:bg-brand-900 dark:bg-[#2E7D32] dark:hover:bg-[#388E3C] text-white'
              : 'bg-gray-200 dark:bg-[#232923] text-gray-500 pointer-events-none'
          }`}
        >
          <LogIn className="w-5 h-5" />
          <span>Đăng nhập bằng tài khoản Google</span>
        </a>

        {offlineBooks.length > 0 && onUseOfflineMode && (
          <button
            type="button"
            onClick={onUseOfflineMode}
            className="w-full py-3 px-6 rounded-2xl bg-white dark:bg-[#181C18] border border-brand-200 dark:border-[#2B322B] text-brand-800 dark:text-[#81C784] font-bold hover:bg-brand-50 dark:hover:bg-[#1B3B1E]/50 transition-colors text-xs flex items-center justify-center space-x-2"
          >
            <span>Nghe {offlineBooks.length} truyện đã tải offline</span>
          </button>
        )}
      </div>
    </div>
  );
};
