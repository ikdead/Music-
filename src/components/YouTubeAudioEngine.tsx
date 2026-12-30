import { useEffect, useRef } from 'react';
import {
  acquireScreenWakeLock,
  releaseScreenWakeLock,
  shouldAutoRecoverBackgroundPlayback,
} from '../utils/backgroundAudio';

interface YTPlayerInstance {
  loadVideoById: (params: { videoId: string; startSeconds?: number } | string) => void;
  cueVideoById: (params: { videoId: string; startSeconds?: number } | string) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  setVolume: (volume: number) => void;
  mute: () => void;
  unMute: () => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  destroy: () => void;
}

interface YTGlobal {
  Player: new (
    element: HTMLElement | string,
    options: {
      height?: string | number;
      width?: string | number;
      videoId?: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: () => void;
        onStateChange?: (event: { data: number }) => void;
        onError?: (event: { data: number }) => void;
      };
    }
  ) => YTPlayerInstance;
}

declare global {
  interface Window {
    YT?: YTGlobal;
    onYouTubeIframeAPIReady?: () => void;
  }
}

export interface VideoSlotRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export interface AudioEngineHandle {
  seekTo: (seconds: number) => void;
  play: () => void;
  pause: () => void;
}

interface YouTubeAudioEngineProps {
  videoId: string | null;
  initialPosition?: number;
  isPlaying: boolean;
  volume: number;
  muted: boolean;
  dockRect: VideoSlotRect | null;
  engineRef: React.MutableRefObject<AudioEngineHandle | null>;
  onTimeUpdate: (current: number, duration: number) => void;
  onPlayStateChange: (playing: boolean, buffering: boolean) => void;
  onEnded: () => void;
  onError: (code: number) => void;
}

let apiLoadingPromise: Promise<void> | null = null;

function ensureYouTubeApi(): Promise<void> {
  if (window.YT?.Player) return Promise.resolve();
  if (apiLoadingPromise) return apiLoadingPromise;

  apiLoadingPromise = new Promise((resolve) => {
    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prevReady?.();
      resolve();
    };
    const existing = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
    if (!existing) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      document.head.appendChild(script);
    }
  });

  return apiLoadingPromise;
}

/**
 * Single persistent YouTube IFrame playback engine.
 * - Plays audio uninterrupted in the background when minimized, tab-switched, or screen-locked.
 * - Automatically attempts a gentle recovery if a mobile browser transiently pauses on tab switch.
 * - Docks seamlessly into NowPlayingSheet's inline video frame when dockRect is provided.
 * - Never renders a floating corner popup over the browsing UI.
 */
export function YouTubeAudioEngine({
  videoId,
  initialPosition = 0,
  isPlaying,
  volume,
  muted,
  dockRect,
  engineRef,
  onTimeUpdate,
  onPlayStateChange,
  onEnded,
  onError,
}: YouTubeAudioEngineProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const readyRef = useRef(false);
  const currentLoadedIdRef = useRef<string | null>(null);
  const lastCommandedVideoIdRef = useRef<string | null>(null);
  const initialPosRef = useRef(initialPosition);
  const isPlayingRef = useRef(isPlaying);
  const wantPlayingRef = useRef(isPlaying);
  const recoveryAttemptsRef = useRef(0);
  const recoveryTimerRef = useRef<number | null>(null);
  isPlayingRef.current = isPlaying;

  const callbacksRef = useRef({ onTimeUpdate, onPlayStateChange, onEnded, onError });
  callbacksRef.current = { onTimeUpdate, onPlayStateChange, onEnded, onError };

  const isDocked = Boolean(dockRect && dockRect.width > 40 && dockRect.height > 40);

  const clearRecoveryTimer = () => {
    if (recoveryTimerRef.current !== null) {
      window.clearTimeout(recoveryTimerRef.current);
      recoveryTimerRef.current = null;
    }
  };

  const scheduleBackgroundRecovery = (delayMs: number) => {
    clearRecoveryTimer();
    recoveryTimerRef.current = window.setTimeout(() => {
      recoveryTimerRef.current = null;
      if (!readyRef.current || !playerRef.current) return;
      try {
        const playerState = playerRef.current.getPlayerState?.() ?? -1;
        const shouldRecover = shouldAutoRecoverBackgroundPlayback({
          wantedPlaying: wantPlayingRef.current,
          playerState,
          isHidden: document.visibilityState === 'hidden',
          recoveryAttempts: recoveryAttemptsRef.current,
        });
        if (shouldRecover) {
          recoveryAttemptsRef.current += 1;
          playerRef.current.playVideo();
        }
      } catch {
        // Ignore transient state errors while hidden
      }
    }, delayMs);
  };

  useEffect(() => {
    let active = true;
    const targetEl = hostRef.current;
    if (!targetEl) return;

    ensureYouTubeApi().then(() => {
      if (!active || !hostRef.current || !window.YT?.Player) return;

      const inner = document.createElement('div');
      hostRef.current.innerHTML = '';
      hostRef.current.appendChild(inner);

      const playerVars: Record<string, string | number> = {
        autoplay: 0,
        controls: 1,
        rel: 0,
        modestbranding: 1,
        playsinline: 1,
        iv_load_policy: 3,
        enablejsapi: 1,
      };
      if (typeof window !== 'undefined' && window.location?.origin) {
        playerVars.origin = window.location.origin;
      }

      playerRef.current = new window.YT.Player(inner, {
        width: '100%',
        height: '100%',
        playerVars,
        events: {
          onReady: () => {
            if (!active) return;
            readyRef.current = true;
            playerRef.current?.setVolume(muted ? 0 : Math.round(volume * 100));
            if (currentLoadedIdRef.current) {
              const startSeconds = initialPosRef.current > 0 ? initialPosRef.current : 0;
              lastCommandedVideoIdRef.current = currentLoadedIdRef.current;
              if (isPlayingRef.current) {
                playerRef.current?.loadVideoById({
                  videoId: currentLoadedIdRef.current,
                  startSeconds,
                });
              } else {
                playerRef.current?.cueVideoById({
                  videoId: currentLoadedIdRef.current,
                  startSeconds,
                });
              }
            }
          },
          onStateChange: (event) => {
            const state = event.data;
            if (state === 0) {
              clearRecoveryTimer();
              recoveryAttemptsRef.current = 0;
              callbacksRef.current.onPlayStateChange(false, false);
              callbacksRef.current.onEnded();
            } else if (state === 1) {
              clearRecoveryTimer();
              recoveryAttemptsRef.current = 0;
              callbacksRef.current.onPlayStateChange(true, false);
            } else if (state === 2) {
              if (
                shouldAutoRecoverBackgroundPlayback({
                  wantedPlaying: wantPlayingRef.current,
                  playerState: state,
                  isHidden: document.visibilityState === 'hidden',
                  recoveryAttempts: recoveryAttemptsRef.current,
                })
              ) {
                scheduleBackgroundRecovery(320);
                return;
              }
              wantPlayingRef.current = false;
              callbacksRef.current.onPlayStateChange(false, false);
            } else if (state === 3) {
              callbacksRef.current.onPlayStateChange(true, true);
            }
          },
          onError: (event) => {
            clearRecoveryTimer();
            callbacksRef.current.onError(event.data);
          },
        },
      });
    });

    engineRef.current = {
      seekTo: (seconds: number) => {
        if (readyRef.current && playerRef.current) {
          playerRef.current.seekTo(seconds, true);
        }
      },
      play: () => {
        wantPlayingRef.current = true;
        recoveryAttemptsRef.current = 0;
        clearRecoveryTimer();
        if (readyRef.current && playerRef.current) {
          playerRef.current.playVideo();
        }
      },
      pause: () => {
        wantPlayingRef.current = false;
        clearRecoveryTimer();
        if (readyRef.current && playerRef.current) {
          playerRef.current.pauseVideo();
        }
      },
    };

    return () => {
      active = false;
      readyRef.current = false;
      clearRecoveryTimer();
      engineRef.current = null;
      try {
        playerRef.current?.destroy();
      } catch {
        // Ignore teardown issues
      }
      playerRef.current = null;
    };
    // Mount engine once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!videoId) return;
    const isNewVideo = currentLoadedIdRef.current !== videoId;
    const isFirstMountLoad = lastCommandedVideoIdRef.current === null;
    currentLoadedIdRef.current = videoId;

    if (!readyRef.current || !playerRef.current) return;
    if (isNewVideo || isFirstMountLoad) {
      const startSeconds = isFirstMountLoad && initialPosRef.current > 0 ? initialPosRef.current : 0;
      initialPosRef.current = 0;
      lastCommandedVideoIdRef.current = videoId;
      recoveryAttemptsRef.current = 0;
      clearRecoveryTimer();
      if (isPlaying) {
        wantPlayingRef.current = true;
        playerRef.current.loadVideoById({ videoId, startSeconds });
      } else {
        wantPlayingRef.current = false;
        playerRef.current.cueVideoById({ videoId, startSeconds });
      }
    }
  }, [videoId, isPlaying]);

  useEffect(() => {
    if (!readyRef.current || !playerRef.current || !videoId) return;
    // Skip redundant play/pause immediately on a freshly cued video before user hits play
    if (lastCommandedVideoIdRef.current !== videoId) return;
    if (isPlaying) {
      wantPlayingRef.current = true;
      playerRef.current.playVideo();
    } else {
      wantPlayingRef.current = false;
      clearRecoveryTimer();
      playerRef.current.pauseVideo();
    }
  }, [isPlaying, videoId]);

  useEffect(() => {
    if (!readyRef.current || !playerRef.current) return;
    if (muted || volume <= 0.001) {
      playerRef.current.mute();
    } else {
      playerRef.current.unMute();
      playerRef.current.setVolume(Math.round(Math.max(0, Math.min(1, volume)) * 100));
    }
  }, [volume, muted]);

  // Keep screen awake only while actively watching inline video inside Now Playing
  useEffect(() => {
    if (isDocked && isPlaying) {
      acquireScreenWakeLock();
    } else {
      releaseScreenWakeLock();
    }
    return () => {
      releaseScreenWakeLock();
    };
  }, [isDocked, isPlaying]);

  // Background keep-alive check & instant resync when returning from background/lock screen
  useEffect(() => {
    const syncNow = () => {
      if (!readyRef.current || !playerRef.current) return;
      try {
        const cur = playerRef.current.getCurrentTime?.() ?? 0;
        const dur = playerRef.current.getDuration?.() ?? 0;
        if (Number.isFinite(cur) && Number.isFinite(dur) && dur > 0) {
          callbacksRef.current.onTimeUpdate(cur, dur);
        }
        const st = playerRef.current.getPlayerState?.();
        if (st === 1) callbacksRef.current.onPlayStateChange(true, false);
        else if (st === 2) callbacksRef.current.onPlayStateChange(false, false);
        else if (st === 3) callbacksRef.current.onPlayStateChange(true, true);
      } catch {
        // Ignore transient state errors
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        if (wantPlayingRef.current) {
          scheduleBackgroundRecovery(450);
        }
      } else if (document.visibilityState === 'visible') {
        clearRecoveryTimer();
        syncNow();
        if (isDocked && isPlaying) acquireScreenWakeLock();
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [isDocked, isPlaying]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      if (!readyRef.current || !playerRef.current) return;
      try {
        const cur = playerRef.current.getCurrentTime?.() ?? 0;
        const dur = playerRef.current.getDuration?.() ?? 0;
        if (Number.isFinite(cur) && Number.isFinite(dur) && dur > 0) {
          callbacksRef.current.onTimeUpdate(cur, dur);
        }
      } catch {
        // Player not ready yet
      }
    }, 300);
    return () => window.clearInterval(interval);
  }, []);

  return (
    <div
      className={
        isDocked
          ? 'fixed z-[60] overflow-hidden rounded-[22px] bg-slate-950 shadow-[0_18px_40px_-14px_rgba(15,23,42,0.34)] transition-opacity duration-200'
          : 'pointer-events-none fixed bottom-0 right-0 h-px w-px overflow-hidden opacity-[0.001]'
      }
      style={
        isDocked && dockRect
          ? {
              top: dockRect.top,
              left: dockRect.left,
              width: dockRect.width,
              height: dockRect.height,
            }
          : undefined
      }
      aria-hidden={!isDocked}
      data-testid={isDocked ? 'inline-video-player' : 'background-audio-engine'}
    >
      <div ref={hostRef} className="h-full w-full" />
    </div>
  );
}
