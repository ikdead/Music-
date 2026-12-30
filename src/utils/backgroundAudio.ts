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
