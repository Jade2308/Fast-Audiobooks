import type { PersistedSleepTimerSnapshot } from '../../shared/sleepTimerMachine.js';
import type { BookmarkEntity, PlaybackStateEntity, ThemeMode } from '../../shared/types.js';

const KEYS = {
  PLAYBACK_STATES: 'fast_audiobooks_playback_states',
  BOOKMARKS: 'fast_audiobooks_bookmarks',
  PLAYBACK_SPEED: 'fast_audiobooks_speed',
  THEME_MODE: 'fast_audiobooks_theme_mode',
  SLEEP_TIMER: 'fast_audiobooks_sleep_timer',
};

export const storageService = {
  getAllPlaybackStates(): PlaybackStateEntity[] {
    try {
      const raw = localStorage.getItem(KEYS.PLAYBACK_STATES);
      const parsed = raw ? (JSON.parse(raw) as PlaybackStateEntity[]) : [];
      return Array.isArray(parsed)
        ? parsed.sort((a, b) => b.lastPlayedAt - a.lastPlayedAt)
        : [];
    } catch {
      return [];
    }
  },

  getPlaybackState(bookId: string): PlaybackStateEntity | null {
    return this.getAllPlaybackStates().find((s) => s.bookId === bookId) || null;
  },

  savePlaybackState(state: PlaybackStateEntity): void {
    const states = this.getAllPlaybackStates();
    const index = states.findIndex((s) => s.bookId === state.bookId);
    if (index >= 0) {
      states[index] = state;
    } else {
      states.unshift(state);
    }
    states.sort((a, b) => b.lastPlayedAt - a.lastPlayedAt);
    localStorage.setItem(KEYS.PLAYBACK_STATES, JSON.stringify(states));
  },

  saveAllPlaybackStates(states: PlaybackStateEntity[]): void {
    const sorted = [...states].sort((a, b) => b.lastPlayedAt - a.lastPlayedAt);
    localStorage.setItem(KEYS.PLAYBACK_STATES, JSON.stringify(sorted));
  },

  getBookmarks(bookId: string): BookmarkEntity[] {
    try {
      const raw = localStorage.getItem(KEYS.BOOKMARKS);
      const all: BookmarkEntity[] = raw ? JSON.parse(raw) : [];
      return all
        .filter((b) => b.bookId === bookId)
        .sort((a, b) => a.positionMs - b.positionMs);
    } catch {
      return [];
    }
  },

  addBookmark(bookmark: Omit<BookmarkEntity, 'id' | 'createdAt'>): BookmarkEntity {
    let all: BookmarkEntity[] = [];
    try {
      const raw = localStorage.getItem(KEYS.BOOKMARKS);
      all = raw ? JSON.parse(raw) : [];
    } catch {
      all = [];
    }
    const newBm: BookmarkEntity = {
      ...bookmark,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: Date.now(),
    };
    all.push(newBm);
    localStorage.setItem(KEYS.BOOKMARKS, JSON.stringify(all));
    return newBm;
  },

  deleteBookmark(id: string | number): void {
    try {
      const raw = localStorage.getItem(KEYS.BOOKMARKS);
      const all: BookmarkEntity[] = raw ? JSON.parse(raw) : [];
      const filtered = all.filter((b) => String(b.id) !== String(id));
      localStorage.setItem(KEYS.BOOKMARKS, JSON.stringify(filtered));
    } catch {
      // Ignore storage error
    }
  },

  getLastSpeed(): number {
    const raw = localStorage.getItem(KEYS.PLAYBACK_SPEED);
    const val = raw ? parseFloat(raw) : 1.0;
    return Number.isFinite(val) && val >= 0.5 && val <= 3.0 ? val : 1.0;
  },

  setLastSpeed(speed: number): void {
    localStorage.setItem(KEYS.PLAYBACK_SPEED, String(speed));
  },

  getThemeMode(): ThemeMode {
    const raw = localStorage.getItem(KEYS.THEME_MODE);
    if (raw === 'LIGHT' || raw === 'DARK' || raw === 'SYSTEM') return raw;
    return 'SYSTEM';
  },

  setThemeMode(mode: ThemeMode): void {
    localStorage.setItem(KEYS.THEME_MODE, mode);
  },

  getSleepTimerSnapshot(): Partial<PersistedSleepTimerSnapshot> | undefined {
    try {
      const raw = localStorage.getItem(KEYS.SLEEP_TIMER);
      return raw ? (JSON.parse(raw) as PersistedSleepTimerSnapshot) : undefined;
    } catch {
      return undefined;
    }
  },

  setSleepTimerSnapshot(snapshot: PersistedSleepTimerSnapshot): void {
    localStorage.setItem(KEYS.SLEEP_TIMER, JSON.stringify(snapshot));
  },
};
