export interface AudioBook {
  id: string;
  name: string;
}

export interface Chapter {
  id: string;
  name: string;
  sizeBytes: number;
  index: number;
  mimeType?: string;
}

export interface PlaybackStateEntity {
  bookId: string;
  bookName: string;
  chapterId: string;
  chapterName: string;
  positionMs: number;
  durationMs: number;
  chapterIndex: number;
  playbackSpeed: number;
  lastPlayedAt: number;
}

export interface SyncPayload {
  lastUpdated: number;
  deviceModel: string;
  states: PlaybackStateEntity[];
}

export interface SyncMergeOutcome {
  mergedStates: PlaybackStateEntity[];
  hasLocalChangesToUpload: boolean;
  updatedFromRemoteBookIds: string[];
}

export interface SyncApiResponse {
  success: boolean;
  message: string;
  syncedCount: number;
  mergedStates: PlaybackStateEntity[];
  updatedBookIds: string[];
}

export interface BookmarkEntity {
  id: string | number;
  bookId: string;
  chapterId: string;
  chapterTitle: string;
  positionMs: number;
  createdAt: number;
}

export type ThemeMode = 'SYSTEM' | 'LIGHT' | 'DARK';

export interface SleepTimerUiState {
  remainingMinutes: number | null;
  configuredMinutes: number;
  autoRestartEnabled: boolean;
  isWaitingRestart: boolean;
  targetEpochMs: number;
}

export interface UserProfile {
  name: string;
  email: string;
  picture?: string;
}

export interface AuthMeResponse {
  authenticated: boolean;
  configured: boolean;
  user: UserProfile | null;
}

export interface OfflineChapterRecord {
  chapterId: string;
  bookId: string;
  bookName: string;
  chapterName: string;
  sizeBytes: number;
  mimeType: string;
  index: number;
  downloadedAt: number;
}

export interface OfflineBookSummary {
  id: string;
  name: string;
  chapterCount: number;
  totalBytes: number;
}
