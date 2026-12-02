import { useCallback, useEffect, useRef, useState } from 'react';
import { getShortTitle } from '../../shared/titleUtils.js';
import type { AudioBook, Chapter, PlaybackStateEntity } from '../../shared/types.js';
import { apiClient } from '../services/apiClient.js';
import { offlineStore } from '../services/offlineStore.js';
import { storageService } from '../services/storageService.js';

interface UseAudioPlayerProps {
  isAuthenticated: boolean;
  onAutoSync?: () => void;
  onPlaybackStarted?: () => void;
  onStateSaved?: () => void;
  onPlaybackError?: (msg: string) => void;
}

export function useAudioPlayer({
  isAuthenticated,
  onAutoSync,
  onPlaybackStarted,
  onStateSaved,
  onPlaybackError,
}: UseAudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const activeObjectUrlRef = useRef<string | null>(null);
  const loadGenRef = useRef<number>(0);

  const [currentBook, setCurrentBook] = useState<AudioBook | null>(null);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [currentChapterIndex, setCurrentChapterIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isBuffering, setIsBuffering] = useState<boolean>(false);
  const [positionMs, setPositionMs] = useState<number>(0);
  const [durationMs, setDurationMs] = useState<number>(0);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(() => storageService.getLastSpeed());

  // Refs to prevent stale closures inside native Audio and MediaSession callbacks
  const currentBookRef = useRef(currentBook);
  const chaptersRef = useRef(chapters);
  const currentChapterIndexRef = useRef(currentChapterIndex);
  const playbackSpeedRef = useRef(playbackSpeed);
  const isPlayingRef = useRef(isPlaying);
  const positionMsRef = useRef(positionMs);
  const durationMsRef = useRef(durationMs);

  currentBookRef.current = currentBook;
  chaptersRef.current = chapters;
  currentChapterIndexRef.current = currentChapterIndex;
  playbackSpeedRef.current = playbackSpeed;
  isPlayingRef.current = isPlaying;
  positionMsRef.current = positionMs;
  durationMsRef.current = durationMs;

  const onAutoSyncRef = useRef(onAutoSync);
  const onPlaybackStartedRef = useRef(onPlaybackStarted);
  const onStateSavedRef = useRef(onStateSaved);
  const onPlaybackErrorRef = useRef(onPlaybackError);

  onAutoSyncRef.current = onAutoSync;
  onPlaybackStartedRef.current = onPlaybackStarted;
  onStateSavedRef.current = onStateSaved;
  onPlaybackErrorRef.current = onPlaybackError;

  const pausedAtTimeRef = useRef<number>(0);
  const wasPausedRef = useRef<boolean>(false);
  const hasPlayedInSessionRef = useRef<boolean>(false);

  const revokeObjectUrl = useCallback(() => {
    if (activeObjectUrlRef.current) {
      URL.revokeObjectURL(activeObjectUrlRef.current);
      activeObjectUrlRef.current = null;
    }
  }, []);

  const saveCurrentState = useCallback(() => {
    const book = currentBookRef.current;
    const chaps = chaptersRef.current;
    const idx = currentChapterIndexRef.current;
    const chap = chaps[idx];
    const audio = audioRef.current;
    if (!book || !chap) return;

    const audioReady = Boolean(audio && audio.src && !Number.isNaN(audio.currentTime));
    const currentPos = audioReady && audio!.currentTime > 0
      ? Math.floor(audio!.currentTime * 1000)
      : positionMsRef.current;
    const dur =
      audio && Number.isFinite(audio.duration) && audio.duration > 0
        ? Math.floor(audio.duration * 1000)
        : durationMsRef.current;

    const state: PlaybackStateEntity = {
      bookId: book.id,
      bookName: book.name,
      chapterId: chap.id,
      chapterName: getShortTitle(chap.name, book.name),
      positionMs: Math.max(0, currentPos),
      durationMs: Math.max(0, dur),
      chapterIndex: idx,
      playbackSpeed: playbackSpeedRef.current,
      lastPlayedAt: Date.now(),
    };

    storageService.savePlaybackState(state);
    onStateSavedRef.current?.();
  }, []);

  const playChapter = useCallback(
    async (
      book: AudioBook,
      chapList: Chapter[],
      targetIndex: number,
      startPositionMs: number = 0,
      autoPlay: boolean = true
    ) => {
      const audio = audioRef.current;
      const targetChapter = chapList[targetIndex];
      if (!audio || !targetChapter) return;

      const gen = ++loadGenRef.current;
      wasPausedRef.current = false;

      setCurrentBook(book);
      setChapters(chapList);
      setCurrentChapterIndex(targetIndex);
      setPositionMs(Math.max(0, startPositionMs));
      setIsBuffering(autoPlay);

      currentBookRef.current = book;
      chaptersRef.current = chapList;
      currentChapterIndexRef.current = targetIndex;
      positionMsRef.current = Math.max(0, startPositionMs);

      const offlineData = await offlineStore.getChapterBlob(targetChapter.id);
      if (gen !== loadGenRef.current) return;

      revokeObjectUrl();

      let srcUrl: string;
      if (offlineData) {
        srcUrl = URL.createObjectURL(offlineData.blob);
        activeObjectUrlRef.current = srcUrl;
      } else {
        if (!isAuthenticated) {
          setIsBuffering(false);
          onPlaybackErrorRef.current?.('Chương này chưa tải offline. Vui lòng đăng nhập để stream.');
          return;
        }
        srcUrl = apiClient.getStreamUrl(targetChapter.id);
      }

      audio.pause();
      audio.src = srcUrl;
      audio.playbackRate = playbackSpeedRef.current;

      const applySeekAndMaybePlay = () => {
        if (gen !== loadGenRef.current) return;
        if (startPositionMs > 0) {
          const targetSec = startPositionMs / 1000;
          if (Number.isFinite(audio.duration) && audio.duration > 0) {
            audio.currentTime = Math.min(targetSec, Math.max(0, audio.duration - 0.5));
          } else {
            audio.currentTime = targetSec;
          }
        }
        if (autoPlay) {
          audio
            .play()
            .then(() => {
              if (gen === loadGenRef.current) {
                onPlaybackStartedRef.current?.();
              }
            })
            .catch((e) => {
              setIsBuffering(false);
              console.warn('Autoplay bị chặn hoặc lỗi phát:', e);
            });
        } else {
          setIsBuffering(false);
        }
      };

      if (audio.readyState >= 2) {
        applySeekAndMaybePlay();
      } else {
        const onReady = () => {
          audio.removeEventListener('loadedmetadata', onReady);
          audio.removeEventListener('canplay', onReady);
          applySeekAndMaybePlay();
        };
        audio.addEventListener('loadedmetadata', onReady, { once: true });
        audio.addEventListener('canplay', onReady, { once: true });
      }
    },
    [isAuthenticated, revokeObjectUrl]
  );

  const hydrateChaptersForBook = useCallback(
    async (bookId: string, targetChapterId?: string, fallbackIndex: number = 0) => {
      let fullChapters: Chapter[] = [];
      if (isAuthenticated) {
        fullChapters = await apiClient.listChapters(bookId).catch(() => []);
      }
      if (fullChapters.length === 0) {
        fullChapters = await offlineStore.getOfflineChapters(bookId);
      }
      if (
        fullChapters.length > 0 &&
        currentBookRef.current?.id === bookId &&
        !isPlayingRef.current
      ) {
        const curChapId = targetChapterId || chaptersRef.current[currentChapterIndexRef.current]?.id;
        const matchedIdx = curChapId ? fullChapters.findIndex((c) => c.id === curChapId) : -1;
        setChapters(fullChapters);
        setCurrentChapterIndex(
          matchedIdx >= 0 ? matchedIdx : Math.max(0, Math.min(fallbackIndex, fullChapters.length - 1))
        );
      }
    },
    [isAuthenticated]
  );

  // Restore last playback state on startup so MiniPlayer is visible even before pressing Play
  useEffect(() => {
    if (currentBookRef.current) return;
    const latest = storageService.getAllPlaybackStates()[0];
    if (!latest) return;

    const book: AudioBook = { id: latest.bookId, name: latest.bookName };
    const restoredChapter: Chapter = {
      id: latest.chapterId,
      name: latest.chapterName,
      sizeBytes: 0,
      index: latest.chapterIndex,
    };

    currentBookRef.current = book;
    chaptersRef.current = [restoredChapter];
    currentChapterIndexRef.current = 0;

    setCurrentBook(book);
    setChapters([restoredChapter]);
    setCurrentChapterIndex(0);
    setPositionMs(Math.max(0, latest.positionMs));
    setDurationMs(Math.max(0, latest.durationMs));
    if (latest.playbackSpeed > 0) {
      setPlaybackSpeed(latest.playbackSpeed);
    }
  }, []);

  // Hydrate full chapter list once authenticated (or when restored book only has 1 placeholder item)
  useEffect(() => {
    const book = currentBook;
    if (!book || chapters.length > 1) return;
    const saved = storageService.getPlaybackState(book.id);
    void hydrateChaptersForBook(
      book.id,
      saved?.chapterId || chapters[0]?.id,
      saved?.chapterIndex ?? 0
    );
  }, [isAuthenticated, currentBook?.id, chapters.length, hydrateChaptersForBook]);

  // Attach native <audio> listeners once (reading fresh state through refs)
  useEffect(() => {
    const audio = new Audio();
    audio.preload = 'metadata';
    audioRef.current = audio;

    const onTimeUpdate = () => {
      setPositionMs(Math.floor(audio.currentTime * 1000));
    };

    const onDurationChange = () => {
      if (audio.duration && Number.isFinite(audio.duration)) {
        setDurationMs(Math.floor(audio.duration * 1000));
      }
    };

    const onPlay = () => {
      hasPlayedInSessionRef.current = true;
      setIsPlaying(true);
      setIsBuffering(false);
    };

    const onPause = () => {
      setIsPlaying(false);
      setIsBuffering(false);
      if (hasPlayedInSessionRef.current) {
        wasPausedRef.current = true;
        pausedAtTimeRef.current = Date.now();
        saveCurrentState();
        onAutoSyncRef.current?.();
      }
    };

    const onWaiting = () => {
      setIsBuffering(true);
    };

    const onPlaying = () => {
      setIsBuffering(false);
    };

    const onEnded = () => {
      wasPausedRef.current = false;
      const chaps = chaptersRef.current;
      const idx = currentChapterIndexRef.current;
      const book = currentBookRef.current;
      if (book && idx < chaps.length - 1) {
        void playChapter(book, chaps, idx + 1, 0, true);
      } else {
        setIsPlaying(false);
        saveCurrentState();
        onAutoSyncRef.current?.();
      }
    };

    const onError = () => {
      setIsBuffering(false);
      setIsPlaying(false);
      onPlaybackErrorRef.current?.('Lỗi phát audio. Bấm Phát để thử lại.');
    };

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('durationchange', onDurationChange);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('waiting', onWaiting);
    audio.addEventListener('playing', onPlaying);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);

    return () => {
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('durationchange', onDurationChange);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('waiting', onWaiting);
      audio.removeEventListener('playing', onPlaying);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
      audio.pause();
      audio.src = '';
      revokeObjectUrl();
    };
  }, [playChapter, revokeObjectUrl, saveCurrentState]);

  const currentChapter = chapters[currentChapterIndex] || null;

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed]);

  // Save playback position every 10s while playing
  useEffect(() => {
    if (!isPlaying) return;
    const interval = window.setInterval(() => {
      saveCurrentState();
    }, 10_000);
    return () => window.clearInterval(interval);
  }, [isPlaying, saveCurrentState]);

  // Periodic two-way cloud sync every 45s while playing (parity with AudioPlaybackService)
  useEffect(() => {
    if (!isPlaying) return;
    const interval = window.setInterval(() => {
      saveCurrentState();
      onAutoSyncRef.current?.();
    }, 45_000);
    return () => window.clearInterval(interval);
  }, [isPlaying, saveCurrentState]);

  const pause = useCallback(() => {
    const audio = audioRef.current;
    if (audio && !audio.paused) {
      audio.pause();
    }
  }, []);

  const seekTo = useCallback(
    (newPositionMs: number) => {
      const clamped = Math.max(0, newPositionMs);
      setPositionMs(clamped);
      positionMsRef.current = clamped;
      wasPausedRef.current = false;

      const audio = audioRef.current;
      if (audio && audio.src) {
        audio.currentTime = clamped / 1000;
        saveCurrentState();
      }
    },
    [saveCurrentState]
  );

  const skipForward = useCallback(
    (offsetMs: number = 10_000) => {
      const audio = audioRef.current;
      const baseMs =
        audio && audio.src ? Math.floor(audio.currentTime * 1000) : positionMsRef.current;
      const maxMs =
        audio && Number.isFinite(audio.duration) && audio.duration > 0
          ? Math.floor(audio.duration * 1000)
          : durationMsRef.current || baseMs + offsetMs;
      seekTo(Math.min(maxMs, baseMs + offsetMs));
    },
    [seekTo]
  );

  const skipBackward = useCallback(
    (offsetMs: number = 10_000) => {
      const audio = audioRef.current;
      const baseMs =
        audio && audio.src ? Math.floor(audio.currentTime * 1000) : positionMsRef.current;
      seekTo(Math.max(0, baseMs - offsetMs));
    },
    [seekTo]
  );

  const skipNext = useCallback(() => {
    const book = currentBookRef.current;
    const chaps = chaptersRef.current;
    const idx = currentChapterIndexRef.current;
    if (book && idx < chaps.length - 1) {
      void playChapter(book, chaps, idx + 1, 0, true);
    }
  }, [playChapter]);

  const skipPrevious = useCallback(() => {
    const book = currentBookRef.current;
    const chaps = chaptersRef.current;
    const idx = currentChapterIndexRef.current;
    if (book && idx > 0) {
      void playChapter(book, chaps, idx - 1, 0, true);
    }
  }, [playChapter]);

  const togglePlayPause = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;

    // Restored state on startup before audio.src has been loaded yet
    if (!audio.src && currentBookRef.current && chaptersRef.current[currentChapterIndexRef.current]) {
      void playChapter(
        currentBookRef.current,
        chaptersRef.current,
        currentChapterIndexRef.current,
        positionMsRef.current,
        true
      );
      return;
    }

    if (audio.paused) {
      // Auto-rewind 5s when resuming after pausing >= 3s
      if (wasPausedRef.current && pausedAtTimeRef.current > 0) {
        const pauseDuration = Date.now() - pausedAtTimeRef.current;
        if (pauseDuration >= 3_000 && audio.currentTime > 1) {
          const newTime = Math.max(0, audio.currentTime - 5);
          audio.currentTime = newTime;
          setPositionMs(Math.floor(newTime * 1000));
        }
      }
      wasPausedRef.current = false;
      setIsBuffering(true);
      audio
        .play()
        .then(() => {
          onPlaybackStartedRef.current?.();
        })
        .catch((err) => {
          setIsBuffering(false);
          console.warn('Lỗi khi phát audio:', err);
        });
    } else {
      audio.pause();
    }
  }, [playChapter]);

  const setSpeed = useCallback((speed: number) => {
    setPlaybackSpeed(speed);
    storageService.setLastSpeed(speed);
    if (audioRef.current) {
      audioRef.current.playbackRate = speed;
    }
  }, []);

  const applySyncedState = useCallback(
    (synced: PlaybackStateEntity) => {
      if (isPlayingRef.current) return;

      if (!currentBookRef.current) {
        const book: AudioBook = { id: synced.bookId, name: synced.bookName };
        const placeholder: Chapter = {
          id: synced.chapterId,
          name: synced.chapterName,
          sizeBytes: 0,
          index: synced.chapterIndex,
        };
        currentBookRef.current = book;
        chaptersRef.current = [placeholder];
        currentChapterIndexRef.current = 0;

        setCurrentBook(book);
        setChapters([placeholder]);
        setCurrentChapterIndex(0);
        setPositionMs(Math.max(0, synced.positionMs));
        setDurationMs(Math.max(0, synced.durationMs));
        if (synced.playbackSpeed > 0) {
          setPlaybackSpeed(synced.playbackSpeed);
        }
        void hydrateChaptersForBook(synced.bookId, synced.chapterId, synced.chapterIndex);
        return;
      }

      if (currentBookRef.current.id !== synced.bookId) return;

      const chaps = chaptersRef.current;
      const matchedIdx = chaps.findIndex((c) => c.id === synced.chapterId);
      if (matchedIdx >= 0 && matchedIdx !== currentChapterIndexRef.current) {
        setCurrentChapterIndex(matchedIdx);
        if (audioRef.current) {
          audioRef.current.src = '';
        }
      } else if (audioRef.current && audioRef.current.src) {
        audioRef.current.currentTime = synced.positionMs / 1000;
      }

      setPositionMs(synced.positionMs);
      if (synced.durationMs > 0) {
        setDurationMs(synced.durationMs);
      }
      if (synced.playbackSpeed > 0) {
        setPlaybackSpeed(synced.playbackSpeed);
      }
      if (chaps.length <= 1) {
        void hydrateChaptersForBook(synced.bookId, synced.chapterId, synced.chapterIndex);
      }
    },
    [hydrateChaptersForBook]
  );

  // Media Session API for lock screen & hardware keys
  useEffect(() => {
    if (!('mediaSession' in navigator) || !currentBook || !currentChapter) return;
    const shortTitle = getShortTitle(currentChapter.name, currentBook.name);

    navigator.mediaSession.metadata = new MediaMetadata({
      title: shortTitle,
      artist: currentBook.name,
      album: currentBook.name,
    });

    navigator.mediaSession.setActionHandler('play', () => togglePlayPause());
    navigator.mediaSession.setActionHandler('pause', () => pause());
    navigator.mediaSession.setActionHandler('seekbackward', () => skipBackward(10_000));
    navigator.mediaSession.setActionHandler('seekforward', () => skipForward(10_000));
    navigator.mediaSession.setActionHandler('previoustrack', () => skipPrevious());
    navigator.mediaSession.setActionHandler('nexttrack', () => skipNext());
    navigator.mediaSession.setActionHandler('seekto', (details) => {
      if (typeof details.seekTime === 'number') {
        seekTo(details.seekTime * 1000);
      }
    });

    return () => {
      navigator.mediaSession.setActionHandler('play', null);
      navigator.mediaSession.setActionHandler('pause', null);
      navigator.mediaSession.setActionHandler('seekbackward', null);
      navigator.mediaSession.setActionHandler('seekforward', null);
      navigator.mediaSession.setActionHandler('previoustrack', null);
      navigator.mediaSession.setActionHandler('nexttrack', null);
      navigator.mediaSession.setActionHandler('seekto', null);
    };
  }, [currentBook, currentChapter, togglePlayPause, pause, skipBackward, skipForward, skipPrevious, skipNext, seekTo]);

  useEffect(() => {
    if (!('mediaSession' in navigator) || !('setPositionState' in navigator.mediaSession)) return;
    if (durationMs <= 0) return;
    try {
      navigator.mediaSession.setPositionState({
        duration: durationMs / 1000,
        playbackRate: playbackSpeed,
        position: Math.min(durationMs / 1000, positionMs / 1000),
      });
    } catch {
      // Ignore transient MediaSession validation errors
    }
  }, [durationMs, positionMs, playbackSpeed]);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      switch (e.code) {
        case 'Space':
          e.preventDefault();
          togglePlayPause();
          break;
        case 'ArrowLeft':
          e.preventDefault();
          skipBackward(10_000);
          break;
        case 'ArrowRight':
          e.preventDefault();
          skipForward(10_000);
          break;
        case 'KeyJ':
          e.preventDefault();
          skipBackward(60_000);
          break;
        case 'KeyL':
          e.preventDefault();
          skipForward(60_000);
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [togglePlayPause, skipBackward, skipForward]);

  return {
    currentBook,
    chapters,
    currentChapter,
    currentChapterIndex,
    isPlaying,
    isBuffering,
    positionMs,
    durationMs,
    playbackSpeed,
    playChapter,
    togglePlayPause,
    pause,
    seekTo,
    skipForward,
    skipBackward,
    skipNext,
    skipPrevious,
    setSpeed,
    saveCurrentState,
    applySyncedState,
  };
}
