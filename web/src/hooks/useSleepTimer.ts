import { useCallback, useEffect, useRef, useState } from 'react';
import { SleepTimerStateMachine } from '../../shared/sleepTimerMachine.js';
import type { SleepTimerUiState } from '../../shared/types.js';
import { storageService } from '../services/storageService.js';

export function useSleepTimer(onTimerExpired: () => void) {
  const machineRef = useRef<SleepTimerStateMachine | null>(null);
  if (!machineRef.current) {
    const machine = new SleepTimerStateMachine(storageService.getSleepTimerSnapshot());
    // Reconcile if timer expired while page was closed
    if (machine.onExpired(Date.now())) {
      storageService.setSleepTimerSnapshot(machine.toSnapshot());
    }
    machineRef.current = machine;
  }

  const onExpiredRef = useRef(onTimerExpired);
  onExpiredRef.current = onTimerExpired;

  const [sleepTimerState, setSleepTimerState] = useState<SleepTimerUiState>(() =>
    machineRef.current!.toUiState(Date.now())
  );

  const syncState = useCallback(() => {
    const machine = machineRef.current!;
    storageService.setSleepTimerSnapshot(machine.toSnapshot());
    setSleepTimerState(machine.toUiState(Date.now()));
  }, []);

  const setTimer = useCallback(
    (minutes: number, autoRestart?: boolean) => {
      const machine = machineRef.current!;
      const effectiveAutoRestart = autoRestart ?? machine.autoRestartEnabled;
      machine.startTimer(minutes, effectiveAutoRestart, Date.now());
      syncState();
    },
    [syncState]
  );

  const setAutoRestart = useCallback(
    (enabled: boolean) => {
      machineRef.current!.setAutoRestart(enabled);
      syncState();
    },
    [syncState]
  );

  const cancelTimer = useCallback(() => {
    machineRef.current!.cancelCompletely();
    syncState();
  }, [syncState]);

  const notifyPlaybackStarted = useCallback((): number | null => {
    const restarted = machineRef.current!.onPlaybackStarted(Date.now());
    if (restarted !== null) {
      syncState();
    }
    return restarted;
  }, [syncState]);

  useEffect(() => {
    if (sleepTimerState.targetEpochMs <= 0) return;

    const interval = window.setInterval(() => {
      const machine = machineRef.current!;
      const now = Date.now();
      if (machine.onExpired(now)) {
        syncState();
        onExpiredRef.current();
      } else {
        setSleepTimerState(machine.toUiState(now));
      }
    }, 1000);

    return () => window.clearInterval(interval);
  }, [sleepTimerState.targetEpochMs, syncState]);

  return {
    sleepTimerState,
    setTimer,
    setAutoRestart,
    cancelTimer,
    notifyPlaybackStarted,
  };
}
