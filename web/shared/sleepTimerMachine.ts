import { SleepTimerUiState } from './types.js';

export interface PersistedSleepTimerSnapshot {
  configuredMinutes: number;
  autoRestartEnabled: boolean;
  targetEpochMs: number;
  waitingRestartAfterExpiry: boolean;
}

/**
 * Port 100% logic của SleepTimerStateMachine.kt trên Android.
 * Quản lý đếm ngược hẹn giờ tắt và cơ chế tự đếm lại khi bấm phát sau khi hết giờ.
 */
export class SleepTimerStateMachine {
  private _configuredMinutes: number;
  private _autoRestartEnabled: boolean;
  private _targetEpochMs: number;
  private _waitingRestartAfterExpiry: boolean;

  constructor(snapshot?: Partial<PersistedSleepTimerSnapshot>) {
    this._configuredMinutes = Math.max(0, snapshot?.configuredMinutes ?? 0);
    this._autoRestartEnabled = snapshot?.autoRestartEnabled ?? true;
    this._targetEpochMs = Math.max(0, snapshot?.targetEpochMs ?? 0);
    this._waitingRestartAfterExpiry = snapshot?.waitingRestartAfterExpiry ?? false;
  }

  get configuredMinutes(): number {
    return this._configuredMinutes;
  }

  get autoRestartEnabled(): boolean {
    return this._autoRestartEnabled;
  }

  get targetEpochMs(): number {
    return this._targetEpochMs;
  }

  get waitingRestartAfterExpiry(): boolean {
    return this._waitingRestartAfterExpiry;
  }

  startTimer(minutes: number, autoRestart: boolean, nowMs: number): void {
    if (minutes <= 0) {
      this.cancelCompletely();
      return;
    }
    this._configuredMinutes = minutes;
    this._autoRestartEnabled = autoRestart;
    this._targetEpochMs = nowMs + minutes * 60_000;
    this._waitingRestartAfterExpiry = false;
  }

  setAutoRestart(enabled: boolean): void {
    this._autoRestartEnabled = enabled;
    if (!enabled && this._waitingRestartAfterExpiry) {
      this._waitingRestartAfterExpiry = false;
      this._configuredMinutes = 0;
    }
  }

  cancelCompletely(): void {
    this._configuredMinutes = 0;
    this._targetEpochMs = 0;
    this._waitingRestartAfterExpiry = false;
  }

  /**
   * Xử lý khi đồng hồ đếm ngược kết thúc.
   * Trả về true nếu thực sự có bộ đếm đang chạy vừa hết giờ.
   */
  onExpired(nowMs: number): boolean {
    if (this._targetEpochMs <= 0 || nowMs < this._targetEpochMs) {
      return false;
    }
    this._targetEpochMs = 0;
    if (this._autoRestartEnabled && this._configuredMinutes > 0) {
      this._waitingRestartAfterExpiry = true;
    } else {
      this._waitingRestartAfterExpiry = false;
      this._configuredMinutes = 0;
    }
    return true;
  }

  /**
   * Gọi khi người dùng bấm phát lại.
   * Chỉ tự động đếm lại nếu bộ đếm trước đó đã đếm xong và bật tự đếm lại.
   */
  onPlaybackStarted(nowMs: number): number | null {
    if (
      this._waitingRestartAfterExpiry &&
      this._autoRestartEnabled &&
      this._configuredMinutes > 0
    ) {
      const minutes = this._configuredMinutes;
      this.startTimer(minutes, true, nowMs);
      return minutes;
    }
    return null;
  }

  remainingMinutes(nowMs: number): number | null {
    if (this._targetEpochMs <= 0) return null;
    const remainingMs = this._targetEpochMs - nowMs;
    if (remainingMs <= 0) return null;
    return Math.ceil(remainingMs / 60_000);
  }

  toSnapshot(): PersistedSleepTimerSnapshot {
    return {
      configuredMinutes: this._configuredMinutes,
      autoRestartEnabled: this._autoRestartEnabled,
      targetEpochMs: this._targetEpochMs,
      waitingRestartAfterExpiry: this._waitingRestartAfterExpiry,
    };
  }

  toUiState(nowMs: number): SleepTimerUiState {
    return {
      remainingMinutes: this.remainingMinutes(nowMs),
      configuredMinutes: this._configuredMinutes,
      autoRestartEnabled: this._autoRestartEnabled,
      isWaitingRestart: this._waitingRestartAfterExpiry,
      targetEpochMs: this._targetEpochMs,
    };
  }
}
