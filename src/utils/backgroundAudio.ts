/**
 * Generates a tiny 1-second silent PCM WAV data URL used as a same-origin
 * media anchor so mobile browsers (iOS Safari / Android Chrome) bind the
 * Media Session lock-screen controls reliably alongside the YouTube iframe.
 */
export function buildSilentWavDataUrl(): string {
  const sampleRate = 8000;
  const numSamples = sampleRate; // 1 second of silence
  const numChannels = 1;
  const bitsPerSample = 8;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = numSamples * blockAlign;
  const totalSize = 44 + dataSize;

  const bytes = new Uint8Array(totalSize);
  const view = new DataView(bytes.buffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i += 1) {
      bytes[offset + i] = s.charCodeAt(i);
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // Audio format = PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);
  // 8-bit unsigned PCM silence is 0x80 (128)
  bytes.fill(0x80, 44);

  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `data:audio/wav;base64,${btoa(binary)}`;
}

// Singleton silent audio anchor so user gestures unlock it synchronously
let sharedAnchor: HTMLAudioElement | null = null;

function getOrCreateAnchor(): HTMLAudioElement | null {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
  if (sharedAnchor) return sharedAnchor;

  const audio = new Audio(buildSilentWavDataUrl());
  audio.loop = true;
  audio.preload = 'auto';
  audio.muted = false;
  audio.setAttribute('playsinline', 'true');
  audio.setAttribute('webkit-playsinline', 'true');
  audio.setAttribute('aria-hidden', 'true');
  try {
    (audio as HTMLAudioElement & { disableRemotePlayback?: boolean }).disableRemotePlayback = true;
  } catch {
    // Ignore on browsers without disableRemotePlayback
  }
  sharedAnchor = audio;
  return sharedAnchor;
}

/**
 * Call synchronously inside a user play gesture (or Media Session play handler)
 * so mobile browsers retain the background audio session & lock-screen controls.
 */
export function primeBackgroundAudio(): void {
  const audio = getOrCreateAnchor();
  if (!audio) return;
  if (!audio.paused) return;
  audio.play().catch(() => {
    // Autoplay policy may defer until the next user gesture
  });
}

export function syncBackgroundAudio(shouldPlay: boolean): void {
  const audio = getOrCreateAnchor();
  if (!audio) return;
  if (shouldPlay) {
    if (audio.paused) {
      audio.play().catch(() => {
        // Ignore if autoplay policy blocks outside gesture
      });
    }
  } else if (!audio.paused) {
    audio.pause();
  }
}

export interface BackgroundRecoveryInput {
  wantedPlaying: boolean;
  playerState: number;
  isHidden: boolean;
  recoveryAttempts: number;
  maxAttempts?: number;
}

/**
 * Determines whether to gently re-issue playVideo() when a mobile browser
 * transiently pauses an embedded player right after entering the background.
 * YouTube player states: 0=ended, 1=playing, 2=paused, 3=buffering, 5=cued.
 */
export function shouldAutoRecoverBackgroundPlayback({
  wantedPlaying,
  playerState,
  isHidden,
  recoveryAttempts,
  maxAttempts = 6,
}: BackgroundRecoveryInput): boolean {
  if (!wantedPlaying || !isHidden) return false;
  if (recoveryAttempts >= maxAttempts) return false;
  return playerState === 2 || playerState === 5;
}

export function getRecoveryDelayMs(attempt: number): number {
  const schedule = [250, 600, 1200, 2000, 3500, 5000];
  return schedule[Math.max(0, Math.min(schedule.length - 1, attempt))];
}

/**
 * Clamps a saved playback timestamp so resumed tracks never start past the end
 * or restore a nearly finished track at the last second.
 */
export function clampResumeSeconds(seconds: number, duration: number): number {
  if (!Number.isFinite(seconds) || seconds < 2) return 0;
  if (Number.isFinite(duration) && duration > 0) {
    if (seconds >= duration - 4) return 0;
    return Math.floor(Math.min(seconds, duration));
  }
  return Math.floor(seconds);
}

export interface MediaPositionSyncInput {
  lastSyncedSec: number;
  nextSec: number;
  lastSyncedAtMs: number;
  nowMs: number;
  force?: boolean;
  minIntervalMs?: number;
}

/**
 * Throttles Media Session setPositionState IPC calls while ensuring immediate
 * updates on seeks, jumps, play/pause transitions, and tab resume.
 */
export function shouldSyncMediaPosition({
  lastSyncedSec,
  nextSec,
  lastSyncedAtMs,
  nowMs,
  force = false,
  minIntervalMs = 1000,
}: MediaPositionSyncInput): boolean {
  if (force) return true;
  if (!Number.isFinite(nextSec)) return false;
  if (Math.abs(nextSec - lastSyncedSec) >= 2) return true;
  return nowMs - lastSyncedAtMs >= minIntervalMs;
}

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
}

let activeWakeLock: WakeLockSentinelLike | null = null;

export async function acquireScreenWakeLock(): Promise<void> {
  if (typeof navigator === 'undefined') return;
  const wl = (navigator as unknown as { wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> } }).wakeLock;
  if (!wl?.request) return;
  try {
    if (activeWakeLock && !activeWakeLock.released) return;
    activeWakeLock = await wl.request('screen');
  } catch {
    // Wake lock can be rejected in low-power or hidden states
  }
}

export async function releaseScreenWakeLock(): Promise<void> {
  if (!activeWakeLock) return;
  try {
    if (!activeWakeLock.released) {
      await activeWakeLock.release();
    }
  } catch {
    // Ignore release issues
  } finally {
    activeWakeLock = null;
  }
}
