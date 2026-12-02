import { describe, expect, it } from 'vitest';
import { mergePlaybackStates } from '../shared/syncMerger.js';
import { PlaybackStateEntity } from '../shared/types.js';

function makeState(
  bookId: string,
  positionMs: number,
  lastPlayedAt: number,
  chapterIndex = 0
): PlaybackStateEntity {
  return {
    bookId,
    bookName: `Book ${bookId}`,
    chapterId: `ch-${chapterIndex}`,
    chapterName: `Chap ${chapterIndex}`,
    positionMs,
    durationMs: 600_000,
    chapterIndex,
    playbackSpeed: 1.25,
    lastPlayedAt,
  };
}

describe('mergePlaybackStates', () => {
  it('prefers remote when remote is newer and skips upload', () => {
    const local = [makeState('b1', 120_000, 1_000)];
    const remote = [makeState('b1', 300_000, 2_000)];

    const outcome = mergePlaybackStates(remote, local);

    expect(outcome.mergedStates).toHaveLength(1);
    expect(outcome.mergedStates[0].positionMs).toBe(300_000);
    expect(outcome.hasLocalChangesToUpload).toBe(false);
    expect(outcome.updatedFromRemoteBookIds).toEqual(['b1']);
  });

  it('prefers local when local is newer and marks upload', () => {
    const local = [makeState('b1', 420_000, 3_000)];
    const remote = [makeState('b1', 300_000, 2_000)];

    const outcome = mergePlaybackStates(remote, local);

    expect(outcome.mergedStates[0].positionMs).toBe(420_000);
    expect(outcome.hasLocalChangesToUpload).toBe(true);
    expect(outcome.updatedFromRemoteBookIds).toEqual([]);
  });

  it('handles mixed books and new remote book', () => {
    const local = [makeState('b1', 100_000, 5_000), makeState('b2', 50_000, 1_000)];
    const remote = [
      makeState('b1', 90_000, 4_000),
      makeState('b2', 250_000, 6_000),
      makeState('b3', 10_000, 3_000),
    ];

    const outcome = mergePlaybackStates(remote, local);

    expect(outcome.mergedStates).toHaveLength(3);
    expect(outcome.hasLocalChangesToUpload).toBe(true);
    expect(new Set(outcome.updatedFromRemoteBookIds)).toEqual(new Set(['b2', 'b3']));
    expect(outcome.mergedStates.find((s) => s.bookId === 'b2')?.positionMs).toBe(250_000);
    expect(outcome.mergedStates.find((s) => s.bookId === 'b1')?.positionMs).toBe(100_000);
  });

  it('tie-breaks by progress when timestamp matches', () => {
    const local = [makeState('b1', 100_000, 5_000, 1)];
    const remote = [makeState('b1', 200_000, 5_000, 1)];

    const outcome = mergePlaybackStates(remote, local);

    expect(outcome.mergedStates[0].positionMs).toBe(200_000);
    expect(outcome.updatedFromRemoteBookIds).toEqual(['b1']);
    expect(outcome.hasLocalChangesToUpload).toBe(false);
  });
});
