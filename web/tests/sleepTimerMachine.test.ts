import { describe, expect, it } from 'vitest';
import { SleepTimerStateMachine } from '../shared/sleepTimerMachine.js';

describe('SleepTimerStateMachine', () => {
  it('arms and restarts on next play when autoRestart is enabled', () => {
    const sm = new SleepTimerStateMachine();
    const t0 = 1_000_000;

    sm.startTimer(30, true, t0);
    expect(sm.remainingMinutes(t0)).toBe(30);
    expect(sm.waitingRestartAfterExpiry).toBe(false);

    expect(sm.onExpired(t0 + 10 * 60_000)).toBe(false);

    expect(sm.onExpired(t0 + 30 * 60_000)).toBe(true);
    expect(sm.remainingMinutes(t0 + 30 * 60_000)).toBeNull();
    expect(sm.waitingRestartAfterExpiry).toBe(true);
    expect(sm.configuredMinutes).toBe(30);

    const tPlay = t0 + 45 * 60_000;
    const restartedMinutes = sm.onPlaybackStarted(tPlay);
    expect(restartedMinutes).toBe(30);
    expect(sm.waitingRestartAfterExpiry).toBe(false);
    expect(sm.remainingMinutes(tPlay)).toBe(30);
  });

  it('does not reset remaining time on manual pause/resume before expiry', () => {
    const sm = new SleepTimerStateMachine();
    const t0 = 1_000_000;

    sm.startTimer(30, true, t0);
    const tResume = t0 + 12 * 60_000;

    expect(sm.onPlaybackStarted(tResume)).toBeNull();
    expect(sm.remainingMinutes(tResume)).toBe(18);
  });

  it('clears waitingRestart when cancelled completely', () => {
    const sm = new SleepTimerStateMachine();
    const t0 = 1_000_000;

    sm.startTimer(20, true, t0);
    expect(sm.onExpired(t0 + 20 * 60_000)).toBe(true);
    expect(sm.waitingRestartAfterExpiry).toBe(true);

    sm.cancelCompletely();
    expect(sm.waitingRestartAfterExpiry).toBe(false);
    expect(sm.configuredMinutes).toBe(0);
    expect(sm.onPlaybackStarted(t0 + 25 * 60_000)).toBeNull();
  });

  it('does not arm restart when autoRestart is disabled', () => {
    const sm = new SleepTimerStateMachine();
    const t0 = 1_000_000;

    sm.startTimer(15, false, t0);
    expect(sm.onExpired(t0 + 15 * 60_000)).toBe(true);
    expect(sm.waitingRestartAfterExpiry).toBe(false);
    expect(sm.configuredMinutes).toBe(0);
    expect(sm.onPlaybackStarted(t0 + 20 * 60_000)).toBeNull();
  });
});
