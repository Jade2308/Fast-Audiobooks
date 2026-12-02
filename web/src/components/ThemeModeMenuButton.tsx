import React, { useEffect, useRef, useState } from 'react';
import { Check, Monitor, Moon, Sun } from 'lucide-react';
import type { ThemeMode } from '../../shared/types.js';

interface ThemeModeMenuButtonProps {
  themeMode: ThemeMode;
  onSelectTheme: (mode: ThemeMode) => void;
}

const OPTIONS: Array<{ mode: ThemeMode; label: string; icon: React.ReactNode }> = [
  { mode: 'SYSTEM', label: 'Theo hệ thống', icon: <Monitor className="w-4 h-4" /> },
  { mode: 'LIGHT', label: 'Chế độ sáng', icon: <Sun className="w-4 h-4" /> },
  { mode: 'DARK', label: 'Chế độ tối', icon: <Moon className="w-4 h-4" /> },
];

export const ThemeModeMenuButton: React.FC<ThemeModeMenuButtonProps> = ({
  themeMode,
  onSelectTheme,
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const activeIcon =
    themeMode === 'DARK' ? (
      <Moon className="w-5 h-5" />
    ) : themeMode === 'LIGHT' ? (
      <Sun className="w-5 h-5" />
    ) : (
      <Monitor className="w-5 h-5" />
    );

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="p-2 rounded-xl text-gray-600 dark:text-[#B8C0B6] hover:text-gray-900 dark:hover:text-[#E6E9E5] hover:bg-gray-100 dark:hover:bg-[#232923] transition-colors"
        title="Chế độ giao diện"
        aria-label="Chế độ giao diện"
      >
        {activeIcon}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-48 bg-white dark:bg-[#181C18] rounded-2xl shadow-xl border border-gray-100 dark:border-[#2B322B] py-1.5 z-50">
          {OPTIONS.map((opt) => {
            const selected = opt.mode === themeMode;
            return (
              <button
                key={opt.mode}
                type="button"
                onClick={() => {
                  onSelectTheme(opt.mode);
                  setOpen(false);
                }}
                className={`w-full px-3.5 py-2.5 text-left text-xs font-semibold flex items-center justify-between transition-colors ${
                  selected
                    ? 'text-brand-800 dark:text-[#81C784] bg-brand-50/70 dark:bg-[#1B3B1E]/60'
                    : 'text-gray-700 dark:text-[#E6E9E5] hover:bg-gray-50 dark:hover:bg-[#232923]'
                }`}
              >
                <span className="flex items-center space-x-2.5">
                  {opt.icon}
                  <span>{opt.label}</span>
                </span>
                {selected && <Check className="w-4 h-4" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
