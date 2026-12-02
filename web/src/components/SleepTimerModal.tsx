import React, { useEffect, useState } from 'react';
import type { SleepTimerUiState } from '../../shared/types.js';

interface SleepTimerModalProps {
  isOpen: boolean;
  sleepTimerState: SleepTimerUiState;
  onSetTimer: (minutes: number, autoRestart: boolean) => void;
  onToggleAutoRestart: (enabled: boolean) => void;
  onCancelTimer: () => void;
  onClose: () => void;
}

export const SleepTimerModal: React.FC<SleepTimerModalProps> = ({
  isOpen,
  sleepTimerState,
  onSetTimer,
  onToggleAutoRestart,
  onCancelTimer,
  onClose,
}) => {
  const computeInitialMinutes = () => {
    const activeOrConfigured =
      sleepTimerState.remainingMinutes ??
      (sleepTimerState.configuredMinutes > 0 ? sleepTimerState.configuredMinutes : null);
    if (activeOrConfigured !== null && activeOrConfigured >= 5 && activeOrConfigured <= 60) {
      return Math.min(60, Math.max(5, Math.round(activeOrConfigured / 5) * 5));
    }
    return 30;
  };

  const [selectedMinutes, setSelectedMinutes] = useState<number>(computeInitialMinutes);
  const [autoRestart, setAutoRestart] = useState<boolean>(sleepTimerState.autoRestartEnabled);

  useEffect(() => {
    if (isOpen) {
      setSelectedMinutes(computeInitialMinutes());
      setAutoRestart(sleepTimerState.autoRestartEnabled);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const presets = [15, 30, 45, 60];
  const isTimerActive =
    sleepTimerState.remainingMinutes !== null && sleepTimerState.remainingMinutes > 0;
  const canCancel = isTimerActive || sleepTimerState.isWaitingRestart;

  const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseInt(e.target.value, 10);
    setSelectedMinutes(Math.min(60, Math.max(5, Math.round(val / 5) * 5)));
  };

  const handleToggleAuto = () => {
    const next = !autoRestart;
    setAutoRestart(next);
    onToggleAutoRestart(next);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="bg-white dark:bg-[#181C18] rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-gray-100 dark:border-[#2B322B]">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-xl font-bold text-gray-900 dark:text-[#E6E9E5]">Hẹn giờ tắt</h3>
          <span className="px-3 py-1 rounded-xl bg-brand-50 dark:bg-[#1B3B1E] text-brand-900 dark:text-[#C8E6C9] font-bold text-sm">
            {selectedMinutes} phút
          </span>
        </div>

        {sleepTimerState.isWaitingRestart && sleepTimerState.configuredMinutes > 0 && (
          <div className="mb-4 px-3 py-2 rounded-xl bg-brand-50 dark:bg-[#1B3B1E]/70 text-brand-900 dark:text-[#C8E6C9] text-xs font-medium">
            Đã hết giờ. Bấm Phát sẽ tự đếm lại {sleepTimerState.configuredMinutes} phút.
          </div>
        )}

        <div className="flex justify-between text-xs text-gray-500 dark:text-[#B8C0B6] font-medium mb-1">
          <span>5 phút</span>
          <span>60 phút</span>
        </div>

        <input
          type="range"
          min="5"
          max="60"
          step="5"
          value={selectedMinutes}
          onChange={handleSliderChange}
          className="w-full h-2 bg-gray-200 dark:bg-[#232923] rounded-lg appearance-none cursor-pointer accent-brand-800 dark:accent-[#81C784] mb-4"
        />

        <div className="grid grid-cols-4 gap-2 mb-5">
          {presets.map((p) => {
            const isSelected = selectedMinutes === p;
            return (
              <button
                key={p}
                type="button"
                onClick={() => setSelectedMinutes(p)}
                className={`py-2 text-xs font-semibold rounded-xl border transition-all ${
                  isSelected
                    ? 'bg-brand-50 dark:bg-[#1B3B1E] border-brand-800 dark:border-[#81C784] text-brand-900 dark:text-[#C8E6C9] font-bold'
                    : 'bg-gray-50 dark:bg-[#232923] border-gray-200 dark:border-[#3E463E] text-gray-800 dark:text-[#E6E9E5] hover:bg-gray-100 dark:hover:bg-[#2B322B]'
                }`}
              >
                {p}p
              </button>
            );
          })}
        </div>

        <div
          onClick={handleToggleAuto}
          className="flex items-center justify-between py-2.5 px-1 mb-5 cursor-pointer rounded-xl hover:bg-gray-50 dark:hover:bg-[#232923]/60 transition-colors"
        >
          <div className="pr-3">
            <p className="text-sm font-semibold text-gray-900 dark:text-[#E6E9E5]">
              Tự đếm lại khi phát tiếp
            </p>
            <p className="text-xs text-gray-500 dark:text-[#B8C0B6]">
              Khi hết giờ, bấm phát sẽ đếm lại {selectedMinutes} phút
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={autoRestart}
            onClick={(e) => {
              e.stopPropagation();
              handleToggleAuto();
            }}
            className={`relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full transition-colors ${
              autoRestart ? 'bg-brand-800 dark:bg-[#2E7D32]' : 'bg-gray-300 dark:bg-[#3E463E]'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                autoRestart ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            onSetTimer(selectedMinutes, autoRestart);
            onClose();
          }}
          className="w-full py-3 rounded-full bg-brand-800 dark:bg-[#2E7D32] text-white font-bold hover:bg-brand-900 dark:hover:bg-[#388E3C] transition-colors shadow-md mb-3"
        >
          Hẹn giờ ({selectedMinutes} phút)
        </button>

        <div className="flex items-center justify-between pt-1">
          {canCancel ? (
            <button
              type="button"
              onClick={() => {
                onCancelTimer();
                onClose();
              }}
              className="text-xs font-semibold text-red-600 dark:text-red-400 hover:text-red-700 py-1 px-2"
            >
              Tắt hẹn giờ
            </button>
          ) : (
            <div />
          )}

          <button
            type="button"
            onClick={onClose}
            className="text-xs font-semibold text-gray-500 dark:text-[#B8C0B6] hover:text-gray-700 dark:hover:text-[#E6E9E5] py-1 px-2"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};
