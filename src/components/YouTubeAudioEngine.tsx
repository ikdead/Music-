import { useEffect, useRef } from 'react';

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
  PlayerState?: {
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
    CUED: number;
  };
}

declare global {
  interface Window {
    YT?: YTGlobal;
    onYouTubeIframeAPIReady?: () => void;
  }
}

export interface AudioEngineHandle {
  seekTo: (seconds: number) => void;
  play: () => void;
  pause: () => void;
}

interface YouTubeAudioEngineProps {
  videoId: string | null;
  isPlaying: boolean;
  volume: number;
  muted: boolean;
  showVideo: boolean;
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

export function YouTubeAudioEngine({
  videoId,
  isPlaying,
  volume,
  muted,
  showVideo,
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
  const callbacksRef = useRef({ onTimeUpdate, onPlayStateChange, onEnded, onError });
  callbacksRef.current = { onTimeUpdate, onPlayStateChange, onEnded, onError };

  useEffect(() => {
    let active = true;
    const targetEl = hostRef.current;
    if (!targetEl) return;

    ensureYouTubeApi().then(() => {
      if (!active || !hostRef.current || !window.YT?.Player) return;

      const inner = document.createElement('div');
      hostRef.current.innerHTML = '';
      hostRef.current.appendChild(inner);

      playerRef.current = new window.YT.Player(inner, {
        width: '100%',
        height: '100%',
        playerVars: {
          autoplay: 0,
          controls: 1,
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
          iv_load_policy: 3,
        },
        events: {
          onReady: () => {
            if (!active) return;
            readyRef.current = true;
            playerRef.current?.setVolume(muted ? 0 : Math.round(volume * 100));
            if (currentLoadedIdRef.current) {
              playerRef.current?.loadVideoById(currentLoadedIdRef.current);
            }
          },
          onStateChange: (event) => {
            const state = event.data;
            // 0 ended, 1 playing, 2 paused, 3 buffering
            if (state === 0) {
              callbacksRef.current.onPlayStateChange(false, false);
              callbacksRef.current.onEnded();
            } else if (state === 1) {
              callbacksRef.current.onPlayStateChange(true, false);
            } else if (state === 2) {
              callbacksRef.current.onPlayStateChange(false, false);
            } else if (state === 3) {
              callbacksRef.current.onPlayStateChange(true, true);
            }
          },
          onError: (event) => {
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
        if (readyRef.current && playerRef.current) {
          playerRef.current.playVideo();
        }
      },
      pause: () => {
        if (readyRef.current && playerRef.current) {
          playerRef.current.pauseVideo();
        }
      },
    };

    return () => {
      active = false;
      readyRef.current = false;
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
    currentLoadedIdRef.current = videoId;

    if (!readyRef.current || !playerRef.current) return;
    if (isNewVideo) {
      if (isPlaying) {
        playerRef.current.loadVideoById(videoId);
      } else {
        playerRef.current.cueVideoById(videoId);
      }
    }
  }, [videoId, isPlaying]);

  useEffect(() => {
    if (!readyRef.current || !playerRef.current || !videoId) return;
    if (isPlaying) {
      playerRef.current.playVideo();
    } else {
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
        showVideo
          ? 'fixed bottom-24 right-4 z-[65] aspect-video w-[min(92vw,420px)] overflow-hidden rounded-2xl border border-white/50 bg-black shadow-2xl transition-transform duration-300 md:bottom-28 md:right-8'
          : 'pointer-events-none fixed -left-[9999px] top-0 h-px w-px overflow-hidden opacity-0'
      }
      aria-hidden={!showVideo}
    >
      <div ref={hostRef} className="h-full w-full" />
    </div>
  );
}
