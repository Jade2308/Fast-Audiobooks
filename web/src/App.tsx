import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Folder,
  History,
  Loader2,
  Search,
  X,
} from 'lucide-react';
import type {
  AudioBook,
  BookmarkEntity,
  Chapter,
  PlaybackStateEntity,
  UserProfile,
} from '../shared/types.js';
import { apiClient, UnauthorizedError } from './services/apiClient.js';
import { offlineStore } from './services/offlineStore.js';
import { storageService } from './services/storageService.js';
import { useAudioPlayer } from './hooks/useAudioPlayer.js';
import { useOfflineDownloads } from './hooks/useOfflineDownloads.js';
import { useSleepTimer } from './hooks/useSleepTimer.js';
import { useThemeMode } from './hooks/useThemeMode.js';
import { BookCard } from './components/BookCard.js';
import { BookmarkDrawer } from './components/BookmarkDrawer.js';
import { ChapterListModal } from './components/ChapterListModal.js';
import { ListeningBookCard } from './components/ListeningBookCard.js';
import { MiniPlayer } from './components/MiniPlayer.js';
import { Navbar } from './components/Navbar.js';
import { OfflineBookCard } from './components/OfflineBookCard.js';
import { PlayerModal } from './components/PlayerModal.js';
import { SignInScreen } from './components/SignInScreen.js';
import { SleepTimerModal } from './components/SleepTimerModal.js';
import { SpeedSelectorModal } from './components/SpeedSelectorModal.js';

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  oauth_not_configured:
    'Server chưa được cấu hình GOOGLE_CLIENT_ID và GOOGLE_CLIENT_SECRET.',
  access_denied: 'Bạn đã hủy cấp quyền Google Drive.',
  invalid_state: 'Phiên xác thực OAuth không hợp lệ hoặc đã hết hạn. Vui lòng thử lại.',
  token_exchange_failed: 'Không đổi được mã xác thực từ Google. Vui lòng thử lại.',
};

export function App() {
  const { themeMode, setThemeMode } = useThemeMode();

  const [authChecked, setAuthChecked] = useState<boolean>(false);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [oauthConfigured, setOauthConfigured] = useState<boolean>(true);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [offlineModeOverride, setOfflineModeOverride] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('auth_error');
    if (code) {
      window.history.replaceState({}, '', window.location.pathname);
      return AUTH_ERROR_MESSAGES[code] || `Lỗi đăng nhập Google (${code})`;
    }
    return null;
  });

  const [books, setBooks] = useState<AudioBook[]>([]);
  const [recentStates, setRecentStates] = useState<PlaybackStateEntity[]>(() =>
    storageService.getAllPlaybackStates()
  );
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedTab, setSelectedTab] = useState<'all' | 'listening' | 'downloaded'>('all');

  const [isLoadingBooks, setIsLoadingBooks] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [syncNotification, setSyncNotification] = useState<string | null>(null);
  const lastForegroundSyncRef = useRef<number>(0);

  const [isPlayerOpen, setIsPlayerOpen] = useState<boolean>(false);
  const [isChaptersOpen, setIsChaptersOpen] = useState<boolean>(false);
  const [isSpeedOpen, setIsSpeedOpen] = useState<boolean>(false);
  const [isSleepTimerOpen, setIsSleepTimerOpen] = useState<boolean>(false);
  const [isBookmarksOpen, setIsBookmarksOpen] = useState<boolean>(false);

  const [modalBook, setModalBook] = useState<AudioBook | null>(null);
  const [modalChapters, setModalChapters] = useState<Chapter[]>([]);
  const [isLoadingChapters, setIsLoadingChapters] = useState<boolean>(false);

  const [currentBookmarks, setCurrentBookmarks] = useState<BookmarkEntity[]>([]);

  const showToast = useCallback((msg: string) => {
    setSyncNotification(msg);
    window.setTimeout(() => {
      setSyncNotification((prev) => (prev === msg ? null : prev));
    }, 4000);
  }, []);

  const offlineDownloads = useOfflineDownloads((msg) => setErrorMessage(msg));

  const sleepTimerRef = useRef<ReturnType<typeof useSleepTimer> | null>(null);
  const applySyncedStateRef = useRef<((state: PlaybackStateEntity) => void) | null>(null);

  const performSync = useCallback(
    async (showNotification: boolean = false) => {
      if (!isAuthenticated) return;
      setIsSyncing(true);
      try {
        const localStates = storageService.getAllPlaybackStates();
        const deviceModel = `Web (${navigator.platform || 'Browser'})`;
        const res = await apiClient.performSync(localStates, deviceModel);

        if (res.success && Array.isArray(res.mergedStates)) {
          storageService.saveAllPlaybackStates(res.mergedStates);
          setRecentStates(storageService.getAllPlaybackStates());

          for (const updatedId of res.updatedBookIds || []) {
            const updatedState = res.mergedStates.find((s) => s.bookId === updatedId);
            if (updatedState) {
              applySyncedStateRef.current?.(updatedState);
            }
          }
        }

        if (showNotification || !res.success) {
          showToast(res.message);
        }
      } catch (err: unknown) {
        if (err instanceof UnauthorizedError) {
          setIsAuthenticated(false);
          setUserProfile(null);
          setAuthError(err.message);
        } else if (showNotification) {
          const msg = err instanceof Error ? err.message : 'Lỗi đồng bộ Google Drive';
          showToast(msg);
        }
      } finally {
        setIsSyncing(false);
      }
    },
    [isAuthenticated, showToast]
  );

  const audioPlayer = useAudioPlayer({
    isAuthenticated,
    onAutoSync: () => void performSync(false),
    onPlaybackStarted: () => {
      sleepTimerRef.current?.notifyPlaybackStarted();
    },
    onStateSaved: () => {
      setRecentStates(storageService.getAllPlaybackStates());
    },
    onPlaybackError: (msg) => setErrorMessage(msg),
  });

  applySyncedStateRef.current = audioPlayer.applySyncedState;

  const sleepTimer = useSleepTimer(() => {
    audioPlayer.pause();
  });
  sleepTimerRef.current = sleepTimer;

  // Check authentication status on startup
  useEffect(() => {
    let active = true;
    const checkAuth = async () => {
      try {
        const me = await apiClient.getAuthMe();
        if (!active) return;
        setIsAuthenticated(me.authenticated);
        setOauthConfigured(me.configured);
        setUserProfile(me.user);
      } catch {
        if (!active) return;
        const offline = await offlineStore.getOfflineBooks();
        if (offline.length > 0) {
          setOfflineModeOverride(true);
          setSelectedTab('downloaded');
        }
      } finally {
        if (active) setAuthChecked(true);
      }
    };
    void checkAuth();
    return () => {
      active = false;
    };
  }, []);

  const loadBooks = useCallback(async () => {
    if (!isAuthenticated) return;
    setIsLoadingBooks(true);
    setErrorMessage(null);
    try {
      const list = await apiClient.listBooks();
      setBooks(list);
    } catch (err: unknown) {
      if (err instanceof UnauthorizedError) {
        setIsAuthenticated(false);
        setUserProfile(null);
        setAuthError(err.message);
      } else {
        setErrorMessage(
          err instanceof Error ? err.message : 'Không thể tải danh sách truyện từ Drive'
        );
      }
    } finally {
      setIsLoadingBooks(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (isAuthenticated) {
      setOfflineModeOverride(false);
      void loadBooks();
      void performSync(false);
    }
  }, [isAuthenticated, loadBooks, performSync]);

  // Foreground sync with 5s debounce when returning to browser tab
  useEffect(() => {
    if (!isAuthenticated) return;
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        const now = Date.now();
        if (now - lastForegroundSyncRef.current >= 5_000) {
          lastForegroundSyncRef.current = now;
          void performSync(false);
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [isAuthenticated, performSync]);

  useEffect(() => {
    if (audioPlayer.currentBook) {
      setCurrentBookmarks(storageService.getBookmarks(audioPlayer.currentBook.id));
    }
  }, [audioPlayer.currentBook]);

  const loadChaptersWithOfflineFallback = useCallback(
    async (bookId: string): Promise<Chapter[]> => {
      if (isAuthenticated) {
        try {
          const remote = await apiClient.listChapters(bookId);
          if (remote.length > 0) return remote;
        } catch (err) {
          const offline = await offlineStore.getOfflineChapters(bookId);
          if (offline.length > 0) return offline;
          throw err;
        }
      }
      return offlineStore.getOfflineChapters(bookId);
    },
    [isAuthenticated]
  );

  const handleLogout = async () => {
    await apiClient.logout();
    setIsAuthenticated(false);
    setUserProfile(null);
    setBooks([]);
    setOfflineModeOverride(false);
  };

  const handleOpenBookChapters = async (book: AudioBook) => {
    setModalBook(book);
    setIsChaptersOpen(true);
    setIsLoadingChapters(true);
    try {
      const chaps = await loadChaptersWithOfflineFallback(book.id);
      setModalChapters(chaps);
    } catch (err: unknown) {
      setModalChapters([]);
      setErrorMessage(err instanceof Error ? err.message : 'Không tải được danh sách chương');
    } finally {
      setIsLoadingChapters(false);
    }
  };

  const handleResumeListening = async (state: PlaybackStateEntity) => {
    const book: AudioBook = { id: state.bookId, name: state.bookName || 'Truyện' };
    try {
      let chaps = modalBook?.id === state.bookId && modalChapters.length > 0 ? modalChapters : [];
      if (chaps.length === 0) {
        chaps = await loadChaptersWithOfflineFallback(state.bookId);
        setModalBook(book);
        setModalChapters(chaps);
      }

      if (chaps.length > 0) {
        const targetIndex = chaps.findIndex((c) => c.id === state.chapterId);
        const actualIndex =
          targetIndex >= 0
            ? targetIndex
            : Math.max(0, Math.min(state.chapterIndex, chaps.length - 1));

        if (state.playbackSpeed > 0) {
          audioPlayer.setSpeed(state.playbackSpeed);
        }
        await audioPlayer.playChapter(book, chaps, actualIndex, state.positionMs, true);
        setIsPlayerOpen(true);
      } else {
        setErrorMessage('Không tìm thấy chương nào để phát.');
      }
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Không thể tiếp tục phát truyện.');
    }
  };

  const handleJumpToBookmark = async (bm: BookmarkEntity) => {
    if (audioPlayer.currentChapter?.id === bm.chapterId) {
      audioPlayer.seekTo(bm.positionMs);
      return;
    }

    try {
      let chaps = audioPlayer.chapters;
      const targetBook =
        audioPlayer.currentBook?.id === bm.bookId
          ? audioPlayer.currentBook
          : { id: bm.bookId, name: modalBook?.name || 'Audiobook' };

      if (!chaps.length || audioPlayer.currentBook?.id !== bm.bookId) {
        chaps = await loadChaptersWithOfflineFallback(bm.bookId);
      }
      const targetIdx = chaps.findIndex((c) => c.id === bm.chapterId);
      if (targetIdx >= 0) {
        await audioPlayer.playChapter(targetBook, chaps, targetIdx, bm.positionMs, true);
      }
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Không thể nhảy đến dấu trang.');
    }
  };

  const handleAddBookmark = () => {
    if (!audioPlayer.currentBook || !audioPlayer.currentChapter) return;
    storageService.addBookmark({
      bookId: audioPlayer.currentBook.id,
      chapterId: audioPlayer.currentChapter.id,
      chapterTitle: audioPlayer.currentChapter.name,
      positionMs: audioPlayer.positionMs,
    });
    setCurrentBookmarks(storageService.getBookmarks(audioPlayer.currentBook.id));
  };

  const handleDeleteBookmark = (id: string | number) => {
    storageService.deleteBookmark(id);
    if (audioPlayer.currentBook) {
      setCurrentBookmarks(storageService.getBookmarks(audioPlayer.currentBook.id));
    }
  };

  const filteredBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return books;
    return books.filter((b) => b.name.toLowerCase().includes(q));
  }, [books, searchQuery]);

  const filteredRecentStates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return recentStates;
    return recentStates.filter(
      (s) => s.bookName.toLowerCase().includes(q) || s.chapterName.toLowerCase().includes(q)
    );
  }, [recentStates, searchQuery]);

  const filteredOfflineBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return offlineDownloads.offlineBooks;
    return offlineDownloads.offlineBooks.filter((b) => b.name.toLowerCase().includes(q));
  }, [offlineDownloads.offlineBooks, searchQuery]);

  const canBrowseLibrary = isAuthenticated || offlineModeOverride;

  return (
    <div className="min-h-screen bg-[#FAFBFA] dark:bg-[#111411] flex flex-col text-[#1A1C19] dark:text-[#E6E9E5] transition-colors">
      <Navbar
        isAuthenticated={isAuthenticated}
        userProfile={userProfile}
        isSyncing={isSyncing}
        syncNotification={syncNotification}
        themeMode={themeMode}
        onSelectTheme={setThemeMode}
        onSync={() => void performSync(true)}
        onRefresh={() => {
          void loadBooks();
          void performSync(false);
          void offlineDownloads.refreshOfflineState();
        }}
        onLogout={() => void handleLogout()}
      />

      {errorMessage && (
        <div className="max-w-7xl mx-auto px-4 mt-4 w-full">
          <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-800 dark:text-red-200 p-4 rounded-2xl flex items-center justify-between text-xs font-semibold">
            <div className="flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 flex-shrink-0" />
              <span>{errorMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="text-red-600 dark:text-red-300 underline ml-2"
            >
              Đóng
            </button>
          </div>
        </div>
      )}

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-28">
        {!authChecked ? (
          <div className="flex flex-col items-center justify-center py-24 space-y-3">
            <Loader2 className="w-9 h-9 text-brand-800 dark:text-[#81C784] animate-spin" />
            <p className="text-sm text-gray-500 dark:text-[#B8C0B6] font-medium">
              Đang kiểm tra phiên đăng nhập...
            </p>
          </div>
        ) : !canBrowseLibrary ? (
          <SignInScreen
            oauthConfigured={oauthConfigured}
            authError={authError}
            offlineBooks={offlineDownloads.offlineBooks}
            onUseOfflineMode={() => {
              setOfflineModeOverride(true);
              setSelectedTab('downloaded');
            }}
          />
        ) : (
          <div className="space-y-6">
            <div className="space-y-4">
              <div className="relative max-w-lg">
                <Search className="w-5 h-5 text-gray-400 dark:text-[#B8C0B6] absolute left-4 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm kiếm tên truyện..."
                  className="w-full pl-12 pr-10 py-3 bg-white dark:bg-[#181C18] border border-gray-200 dark:border-[#2B322B] rounded-2xl focus:outline-none focus:ring-2 focus:ring-brand-800 dark:focus:ring-[#81C784] text-sm shadow-sm text-gray-900 dark:text-[#E6E9E5]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600 dark:hover:text-[#E6E9E5]"
                    aria-label="Xóa tìm kiếm"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="flex border-b border-gray-200 dark:border-[#2B322B] space-x-6 text-sm font-bold overflow-x-auto">
                <button
                  type="button"
                  onClick={() => setSelectedTab('all')}
                  className={`pb-3 flex items-center space-x-2 border-b-2 whitespace-nowrap transition-all ${
                    selectedTab === 'all'
                      ? 'border-brand-800 dark:border-[#81C784] text-brand-800 dark:text-[#81C784]'
                      : 'border-transparent text-gray-500 dark:text-[#B8C0B6] hover:text-gray-800 dark:hover:text-[#E6E9E5]'
                  }`}
                >
                  <Folder className="w-4 h-4" />
                  <span>Tất cả ({filteredBooks.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSelectedTab('listening');
                    void performSync(false);
                  }}
                  className={`pb-3 flex items-center space-x-2 border-b-2 whitespace-nowrap transition-all ${
                    selectedTab === 'listening'
                      ? 'border-brand-800 dark:border-[#81C784] text-brand-800 dark:text-[#81C784]'
                      : 'border-transparent text-gray-500 dark:text-[#B8C0B6] hover:text-gray-800 dark:hover:text-[#E6E9E5]'
                  }`}
                >
                  <History className="w-4 h-4" />
                  <span>Đang nghe ({filteredRecentStates.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSelectedTab('downloaded');
                    void offlineDownloads.refreshOfflineState();
                  }}
                  className={`pb-3 flex items-center space-x-2 border-b-2 whitespace-nowrap transition-all ${
                    selectedTab === 'downloaded'
                      ? 'border-brand-800 dark:border-[#81C784] text-brand-800 dark:text-[#81C784]'
                      : 'border-transparent text-gray-500 dark:text-[#B8C0B6] hover:text-gray-800 dark:hover:text-[#E6E9E5]'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Đã tải ({filteredOfflineBooks.length})</span>
                </button>
              </div>
            </div>

            {selectedTab === 'all' ? (
              !isAuthenticated ? (
                <div className="text-center py-16 text-sm text-gray-500 dark:text-[#B8C0B6]">
                  Bạn đang ở chế độ Offline. Đăng nhập Google để xem toàn bộ truyện trên Drive.
                </div>
              ) : isLoadingBooks ? (
                <div className="flex flex-col items-center justify-center py-20 space-y-3">
                  <Loader2 className="w-9 h-9 text-brand-800 dark:text-[#81C784] animate-spin" />
                  <p className="text-sm text-gray-500 dark:text-[#B8C0B6] font-medium">
                    Đang quét thư mục Audiobooks trên Drive...
                  </p>
                </div>
              ) : filteredBooks.length === 0 ? (
                <div className="text-center py-20 text-gray-400 dark:text-[#B8C0B6] text-sm">
                  {searchQuery
                    ? 'Không tìm thấy truyện nào phù hợp.'
                    : 'Không có truyện nào trong thư mục Audiobooks.'}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {filteredBooks.map((book) => (
                    <BookCard
                      key={book.id}
                      book={book}
                      onClick={() => void handleOpenBookChapters(book)}
                    />
                  ))}
                </div>
              )
            ) : selectedTab === 'listening' ? (
              filteredRecentStates.length === 0 ? (
                <div className="text-center py-20 text-gray-400 dark:text-[#B8C0B6] text-sm">
                  {searchQuery
                    ? 'Không tìm thấy truyện đang nghe phù hợp.'
                    : 'Chưa có truyện nào đang nghe dở. Hãy chọn một bộ truyện để bắt đầu!'}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {filteredRecentStates.map((state) => (
                    <ListeningBookCard
                      key={state.bookId}
                      state={state}
                      onResume={() => void handleResumeListening(state)}
                      onOpenChapters={() =>
                        void handleOpenBookChapters({ id: state.bookId, name: state.bookName })
                      }
                    />
                  ))}
                </div>
              )
            ) : filteredOfflineBooks.length === 0 ? (
              <div className="text-center py-20 text-gray-400 dark:text-[#B8C0B6] text-sm">
                {searchQuery
                  ? 'Không tìm thấy truyện đã tải phù hợp.'
                  : 'Chưa có truyện nào được tải offline. Bấm nút Tải về ở từng chương để nghe không cần mạng!'}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {filteredOfflineBooks.map((book) => (
                  <OfflineBookCard
                    key={book.id}
                    book={book}
                    onClick={() => void handleOpenBookChapters({ id: book.id, name: book.name })}
                    onDeleteBook={() => void offlineDownloads.deleteOfflineBook(book.id)}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {audioPlayer.currentBook && audioPlayer.currentChapter && (
        <MiniPlayer
          book={audioPlayer.currentBook}
          chapter={audioPlayer.currentChapter}
          isPlaying={audioPlayer.isPlaying}
          isBuffering={audioPlayer.isBuffering}
          positionMs={audioPlayer.positionMs}
          durationMs={audioPlayer.durationMs}
          hasNextChapter={audioPlayer.currentChapterIndex < audioPlayer.chapters.length - 1}
          onTogglePlay={audioPlayer.togglePlayPause}
          onSkipNext={audioPlayer.skipNext}
          onOpenPlayer={() => setIsPlayerOpen(true)}
        />
      )}

      <PlayerModal
        isOpen={isPlayerOpen}
        book={audioPlayer.currentBook}
        chapter={audioPlayer.currentChapter}
        chapterIndex={audioPlayer.currentChapterIndex}
        totalChapters={audioPlayer.chapters.length}
        isPlaying={audioPlayer.isPlaying}
        isBuffering={audioPlayer.isBuffering}
        positionMs={audioPlayer.positionMs}
        durationMs={audioPlayer.durationMs}
        speed={audioPlayer.playbackSpeed}
        sleepTimerState={sleepTimer.sleepTimerState}
        themeMode={themeMode}
        onSelectTheme={setThemeMode}
        onClose={() => setIsPlayerOpen(false)}
        onTogglePlay={audioPlayer.togglePlayPause}
        onSeek={audioPlayer.seekTo}
        onSkipForward={audioPlayer.skipForward}
        onSkipBackward={audioPlayer.skipBackward}
        onSkipNext={audioPlayer.skipNext}
        onSkipPrevious={audioPlayer.skipPrevious}
        onOpenSpeed={() => setIsSpeedOpen(true)}
        onOpenSleepTimer={() => setIsSleepTimerOpen(true)}
        onOpenBookmarks={() => setIsBookmarksOpen(true)}
        onOpenChapters={() => {
          if (audioPlayer.currentBook) {
            if (audioPlayer.chapters.length > 1) {
              setModalBook(audioPlayer.currentBook);
              setModalChapters(audioPlayer.chapters);
              setIsChaptersOpen(true);
            } else {
              void handleOpenBookChapters(audioPlayer.currentBook);
            }
          }
        }}
      />

      <ChapterListModal
        isOpen={isChaptersOpen}
        book={modalBook}
        chapters={modalChapters}
        currentChapterId={audioPlayer.currentChapter?.id}
        isAudioPlaying={audioPlayer.isPlaying}
        savedState={modalBook ? recentStates.find((s) => s.bookId === modalBook.id) : null}
        isLoading={isLoadingChapters}
        downloadedIds={offlineDownloads.downloadedIds}
        downloadProgressMap={offlineDownloads.downloadProgressMap}
        canDownloadOnline={isAuthenticated}
        onClose={() => setIsChaptersOpen(false)}
        onSelectChapter={(chap, idx, startPos = 0) => {
          if (modalBook) {
            void audioPlayer.playChapter(modalBook, modalChapters, idx, startPos, true);
            setIsPlayerOpen(true);
          }
        }}
        onDownloadChapter={(book, chap) => void offlineDownloads.downloadChapter(book, chap)}
        onDeleteOfflineChapter={(chapId) => void offlineDownloads.deleteOfflineChapter(chapId)}
      />

      <SpeedSelectorModal
        isOpen={isSpeedOpen}
        currentSpeed={audioPlayer.playbackSpeed}
        onSelectSpeed={audioPlayer.setSpeed}
        onClose={() => setIsSpeedOpen(false)}
      />

      <SleepTimerModal
        isOpen={isSleepTimerOpen}
        sleepTimerState={sleepTimer.sleepTimerState}
        onSetTimer={(minutes, autoRestart) => sleepTimer.setTimer(minutes, autoRestart)}
        onToggleAutoRestart={(enabled) => sleepTimer.setAutoRestart(enabled)}
        onCancelTimer={() => sleepTimer.cancelTimer()}
        onClose={() => setIsSleepTimerOpen(false)}
      />

      <BookmarkDrawer
        isOpen={isBookmarksOpen}
        bookTitle={audioPlayer.currentBook?.name || ''}
        bookmarks={currentBookmarks}
        onClose={() => setIsBookmarksOpen(false)}
        onJumpToBookmark={(bm) => void handleJumpToBookmark(bm)}
        onAddBookmark={handleAddBookmark}
        onDeleteBookmark={handleDeleteBookmark}
      />
    </div>
  );
}

export default App;
