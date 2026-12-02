import React, { useEffect, useState } from 'react';

interface SpeedSelectorModalProps {
  isOpen: boolean;
  currentSpeed: number;
  onSelectSpeed: (speed: number) => void;
  onClose: () => void;
}

export const SpeedSelectorModal: React.FC<SpeedSelectorModalProps> = ({
  isOpen,
  currentSpeed,
  onSelectSpeed,
  onClose,
}) => {
  const [speed, setSpeed] = useState<number>(currentSpeed);

  useEffect(() => {
    if (isOpen) {
      setSpeed(currentSpeed);
    }
  }, [isOpen, currentSpeed]);

  if (!isOpen) return null;

  const presetRow1 = [0.75, 1.0, 1.25, 1.5];
  const presetRow2 = [1.75, 2.0, 2.5];

  const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    const rounded = Math.round(val * 20) / 20;
    setSpeed(rounded);
    onSelectSpeed(rounded);
  };

  const handleSelectPreset = (p: number) => {
    setSpeed(p);
    onSelectSpeed(p);
  };

  const handleDone = () => {
    onSelectSpeed(speed);
    onClose();
  };

  const formatSpeed = (s: number) => `${s.toFixed(2).replace(/\.00$/, '.0')}x`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="bg-white dark:bg-[#181C18] rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-gray-100 dark:border-[#2B322B]">
        <div className="flex items-center justify-between mb-5">
          <h3 className="text-xl font-bold text-gray-900 dark:text-[#E6E9E5]">Tốc độ phát</h3>
          <span className="px-3 py-1 rounded-xl bg-brand-50 dark:bg-[#1B3B1E] text-brand-900 dark:text-[#C8E6C9] font-bold text-sm">
            {formatSpeed(speed)}
          </span>
        </div>

        <div className="flex justify-between text-xs text-gray-500 dark:text-[#B8C0B6] font-medium mb-1">
          <span>0.5x</span>
          <span>3.0x</span>
        </div>

        <input
          type="range"
          min="0.5"
          max="3.0"
          step="0.05"
          value={speed}
          onChange={handleSliderChange}
          className="w-full h-2 bg-gray-200 dark:bg-[#232923] rounded-lg appearance-none cursor-pointer accent-brand-800 dark:accent-[#81C784] mb-5"
        />

        <div className="grid grid-cols-4 gap-2 mb-2">
          {presetRow1.map((p) => {
            const isSelected = Math.abs(speed - p) < 0.01;
            return (
              <button
                key={p}
                type="button"
                onClick={() => handleSelectPreset(p)}
                className={`py-2 text-xs font-semibold rounded-xl border transition-all ${
                  isSelected
                    ? 'bg-brand-50 dark:bg-[#1B3B1E] border-brand-800 dark:border-[#81C784] text-brand-900 dark:text-[#C8E6C9] font-bold'
                    : 'bg-gray-50 dark:bg-[#232923] border-gray-200 dark:border-[#3E463E] text-gray-800 dark:text-[#E6E9E5] hover:bg-gray-100 dark:hover:bg-[#2B322B]'
                }`}
              >
                {p}x
              </button>
            );
          })}
        </div>

        <div className="flex justify-center space-x-2 mb-6">
          {presetRow2.map((p) => {
            const isSelected = Math.abs(speed - p) < 0.01;
            return (
              <button
                key={p}
                type="button"
                onClick={() => handleSelectPreset(p)}
                className={`px-5 py-2 text-xs font-semibold rounded-xl border transition-all ${
                  isSelected
                    ? 'bg-brand-50 dark:bg-[#1B3B1E] border-brand-800 dark:border-[#81C784] text-brand-900 dark:text-[#C8E6C9] font-bold'
                    : 'bg-gray-50 dark:bg-[#232923] border-gray-200 dark:border-[#3E463E] text-gray-800 dark:text-[#E6E9E5] hover:bg-gray-100 dark:hover:bg-[#2B322B]'
                }`}
              >
                {p}x
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={handleDone}
          className="w-full py-2.5 rounded-full bg-brand-50 dark:bg-[#1B3B1E] border border-brand-800 dark:border-[#81C784] text-brand-900 dark:text-[#C8E6C9] font-bold hover:bg-brand-100 dark:hover:bg-[#234927] transition-colors shadow-sm"
        >
          Xong
        </button>
      </div>
    </div>
  );
};
