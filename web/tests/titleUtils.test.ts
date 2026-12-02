import { describe, expect, it } from 'vitest';
import { getShortTitle, naturalCompare } from '../shared/titleUtils.js';
import { formatDisplaySize, formatTime } from '../shared/timeUtils.js';

describe('titleUtils', () => {
  it('sorts chapters in natural order rather than lexicographic order', () => {
    const raw = ['Tập 10.m4a', 'Tập 2.m4a', 'Tập 1.m4a', 'Tập 100.m4a', 'Tập 9.m4a'];
    const sorted = [...raw].sort(naturalCompare);
    expect(sorted).toEqual([
      'Tập 1.m4a',
      'Tập 2.m4a',
      'Tập 9.m4a',
      'Tập 10.m4a',
      'Tập 100.m4a',
    ]);
  });

  it('strips duplicated book title prefix from chapter title', () => {
    expect(getShortTitle('Thần Đạo Đan Tôn - Tập 15.m4a', 'Thần Đạo Đan Tôn')).toBe('Tập 15');
    expect(getShortTitle('SỞ HỮU HỆ THỐNG – Chương 01.m4a', '')).toBe('Chương 01');
    expect(getShortTitle('05.m4a', '')).toBe('Tập 5');
  });

  it('formats durations and file sizes accurately', () => {
    expect(formatTime(0)).toBe('00:00');
    expect(formatTime(65_000)).toBe('01:05');
    expect(formatTime(3_661_000)).toBe('1:01:01');
    expect(formatDisplaySize(512)).toBe('512 B');
    expect(formatDisplaySize(2_500_000)).toBe('3 MB');
    expect(formatDisplaySize(1_500_000_000)).toBe('1.5 GB');
  });
});
