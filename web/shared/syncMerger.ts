import { PlaybackStateEntity, SyncMergeOutcome } from './types.js';

/**
 * Port 100% logic của PlaybackSyncMerger.kt trên Android.
 * Ưu tiên bản ghi có `lastPlayedAt` mới hơn; khi bằng nhau ưu tiên `chapterIndex` rồi `positionMs`.
 */
export function isStrictlyNewerPlaybackState(
  candidate: PlaybackStateEntity,
  baseline: PlaybackStateEntity
): boolean {
  if (candidate.lastPlayedAt !== baseline.lastPlayedAt) {
    return candidate.lastPlayedAt > baseline.lastPlayedAt;
  }
  if (candidate.chapterIndex !== baseline.chapterIndex) {
    return candidate.chapterIndex > baseline.chapterIndex;
  }
  return candidate.positionMs > baseline.positionMs;
}

export function mergePlaybackStates(
  remoteStates: PlaybackStateEntity[],
  localStates: PlaybackStateEntity[]
): SyncMergeOutcome {
  const remoteByBook = new Map<string, PlaybackStateEntity>();
  for (const remote of remoteStates) {
    if (!remote?.bookId) continue;
    const existing = remoteByBook.get(remote.bookId);
    if (!existing || isStrictlyNewerPlaybackState(remote, existing)) {
      remoteByBook.set(remote.bookId, remote);
    }
  }

  const mergedMap = new Map<string, PlaybackStateEntity>(remoteByBook);
  let hasLocalChangesToUpload = false;
  const updatedFromRemoteBookIds = new Set<string>();

  const localByBook = new Map<string, PlaybackStateEntity>();
  for (const local of localStates) {
    if (!local?.bookId) continue;
    const existing = localByBook.get(local.bookId);
    if (!existing || isStrictlyNewerPlaybackState(local, existing)) {
      localByBook.set(local.bookId, local);
    }
  }

  for (const [bookId, local] of localByBook.entries()) {
    const remote = remoteByBook.get(bookId);
    if (!remote) {
      mergedMap.set(bookId, local);
      hasLocalChangesToUpload = true;
    } else if (isStrictlyNewerPlaybackState(local, remote)) {
      mergedMap.set(bookId, local);
      hasLocalChangesToUpload = true;
    } else if (isStrictlyNewerPlaybackState(remote, local)) {
      mergedMap.set(bookId, remote);
      updatedFromRemoteBookIds.add(bookId);
    }
  }

  for (const bookId of remoteByBook.keys()) {
    if (!localByBook.has(bookId)) {
      updatedFromRemoteBookIds.add(bookId);
    }
  }

  const sortedMerged = Array.from(mergedMap.values()).sort(
    (a, b) => b.lastPlayedAt - a.lastPlayedAt
  );

  return {
    mergedStates: sortedMerged,
    hasLocalChangesToUpload,
    updatedFromRemoteBookIds: Array.from(updatedFromRemoteBookIds),
  };
}
