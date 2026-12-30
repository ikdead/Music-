import { useEffect, useRef } from 'react';
import type { MusicTrack } from '../types/music';
import { buildSilentWavDataUrl } from '../utils/backgroundAudio';

const BASE_TITLE = 'Clair — Liquid Glass Music Player';

interface UseMediaSessionOptions {
  track: MusicTrack | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  onPlay: () => void;
  onPause: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (seconds: number) => void;
  onStop?: () => void;
}

function buildArtworkList(track: MusicTrack): MediaImage[] {
  const rawHd = track.thumbnailHd || track.thumbnail || track.thumbnailFallback;
  if (!rawHd) return [];
  const proxied = rawHd.startsWith('https://')
    ? `/api/artwork?url=${encodeURIComponent(rawHd)}`
    : rawHd;

  return [
    { src: proxied, sizes: '96x96', type: 'image/jpeg' },
    { src: proxied, sizes: '192x192', type: 'image/jpeg' },
    { src: proxied, sizes: '256x256', type: 'image/jpeg' },
    { src: proxied, sizes: '512x512', type: 'image/jpeg' },
  ];
}

/**
 * Connects Clair to the OS Media Session API (lock screen, notification shade,
 * Bluetooth/car controls, media keys) plus a silent same-origin audio anchor
 * for reliable background control retention across mobile browsers.
 */
export function useMediaSession({
  track,
  isPlaying,
  currentTime,
  duration,
  onPlay,
  onPause,
  onPrev,
  onNext,
  onSeek,
  onStop,
}: UseMediaSessionOptions): void {
  const anchorRef = useRef<HTMLAudioElement | null>(null);
  const stateRef = useRef({ currentTime, duration, onPlay, onPause, onPrev, onNext, onSeek, onStop });
  stateRef.current = { currentTime, duration, onPlay, onPause, onPrev, onNext, onSeek, onStop };

  // Create silent background media anchor once
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const audio = new Audio(buildSilentWavDataUrl());
    audio.loop = true;
    audio.preload = 'auto';
    audio.setAttribute('playsinline', 'true');
    audio.setAttribute('aria-hidden', 'true');
    anchorRef.current = audio;

    return () => {
      try {
        audio.pause();
        audio.src = '';
      } catch {
        // Ignore teardown issues
      }
      anchorRef.current = null;
    };
  }, []);

  // Keep silent audio anchor in sync with playback state (must not steal focus on pause)
  useEffect(() => {
    const audio = anchorRef.current;
    if (!audio || !track) return;
    if (isPlaying) {
      audio.play().catch(() => {
        // Autoplay policy may defer until user gesture
      });
    } else {
      audio.pause();
    }
  }, [isPlaying, track]);

  // Update dynamic document title for background tab identification
  useEffect(() => {
    if (!track) {
      document.title = BASE_TITLE;
      return;
    }
    const prefix = isPlaying ? '▶ ' : '';
    document.title = `${prefix}${track.title} · ${track.artist} — Clair`;
    return () => {
      document.title = BASE_TITLE;
    };
  }, [track, isPlaying]);

  // Update OS Media Session metadata
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    if (!track) {
      ms.metadata = null;
      ms.playbackState = 'none';
      return;
    }

    try {
      ms.metadata = new MediaMetadata({
        title: track.title,
        artist: track.artist,
        album: track.album || 'Clair',
        artwork: buildArtworkList(track),
      });
    } catch {
      // Ignore on browsers without full MediaMetadata support
    }
  }, [track]);

  // Sync playback state
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.playbackState = !track ? 'none' : isPlaying ? 'playing' : 'paused';
    } catch {
      // Ignore
    }
  }, [track, isPlaying]);

  // Sync lock-screen position scrubber
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    if (!track || typeof ms.setPositionState !== 'function') return;
    const safeDuration = duration > 0 ? duration : track.durationSeconds || 0;
    if (safeDuration <= 0 || !Number.isFinite(safeDuration)) return;
    const safePosition = Math.max(0, Math.min(safeDuration, Number.isFinite(currentTime) ? currentTime : 0));

    try {
      ms.setPositionState({
        duration: safeDuration,
        playbackRate: isPlaying ? 1 : 0,
        position: safePosition,
      });
    } catch {
      // Some browsers throw if position slightly exceeds duration
    }
  }, [track, isPlaying, currentTime, duration]);

  // Register hardware & lock-screen action handlers once per active session
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;

    const setHandler = (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
      try {
        ms.setActionHandler(action, handler);
      } catch {
        // Unsupported action on this platform
      }
    };

    if (!track) {
      setHandler('play', null);
      setHandler('pause', null);
      setHandler('previoustrack', null);
      setHandler('nexttrack', null);
      setHandler('seekto', null);
      setHandler('seekbackward', null);
      setHandler('seekforward', null);
      setHandler('stop', null);
      return;
    }

    setHandler('play', () => stateRef.current.onPlay());
    setHandler('pause', () => stateRef.current.onPause());
    setHandler('previoustrack', () => stateRef.current.onPrev());
    setHandler('nexttrack', () => stateRef.current.onNext());
    setHandler('seekto', (details) => {
      if (typeof details.seekTime === 'number' && Number.isFinite(details.seekTime)) {
        stateRef.current.onSeek(Math.max(0, details.seekTime));
      }
    });
    setHandler('seekbackward', (details) => {
      const offset = details.seekOffset ?? 10;
      stateRef.current.onSeek(Math.max(0, stateRef.current.currentTime - offset));
    });
    setHandler('seekforward', (details) => {
      const offset = details.seekOffset ?? 10;
      const maxDur = stateRef.current.duration || Infinity;
      stateRef.current.onSeek(Math.min(maxDur, stateRef.current.currentTime + offset));
    });
    setHandler('stop', () => {
      if (stateRef.current.onStop) {
        stateRef.current.onStop();
      } else {
        stateRef.current.onPause();
      }
    });

    return () => {
      setHandler('play', null);
      setHandler('pause', null);
      setHandler('previoustrack', null);
      setHandler('nexttrack', null);
      setHandler('seekto', null);
      setHandler('seekbackward', null);
      setHandler('seekforward', null);
      setHandler('stop', null);
    };
  }, [Boolean(track)]);
}
