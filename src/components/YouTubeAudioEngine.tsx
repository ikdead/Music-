import { useEffect, useRef } from 'react';
import type { AudioEffectPreset, AudioQuality } from '../types/music';
import {
  acquireScreenWakeLock,
  getRecoveryDelayMs,
  releaseScreenWakeLock,
  shouldAutoRecoverBackgroundPlayback,
  syncBackgroundAudio,
} from '../utils/backgroundAudio';

interface YTPlayerInstance {
  loadVideoById: (params: { videoId: string; startSeconds?: number; suggestedQuality?: string } | string) => void;
  cueVideoById: (params: { videoId: string; startSeconds?: number; suggestedQuality?: string } | string) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  setVolume: (volume: number) => void;
  setPlaybackRate?: (rate: number) => void;
  setPlaybackQuality?: (suggestedQuality: string) => void;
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
  playImmediate: (videoId: string, startSeconds?: number) => void;
  setEffectiveVolume: (volume: number) => void;
}

interface YouTubeAudioEngineProps {
  videoId: string | null;
  localAudioUrl?: string | null;
  initialPosition?: number;
  isPlaying: boolean;
  volume: number;
  muted: boolean;
  audioQuality?: AudioQuality;
  audioEffect?: AudioEffectPreset;
  effectSpeed?: number;
  playbackRate?: number;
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

function qualityToYt(quality: AudioQuality): string {
  if (quality === 'high') return 'hd1080';
  if (quality === 'standard') return 'large';
  return 'default';
}

function buildReverbImpulse(ctx: AudioContext, seconds = 2.1, decay = 2.4): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.floor(rate * seconds);
  const impulse = ctx.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch += 1) {
    const channelData = impulse.getChannelData(ch);
    for (let i = 0; i < length; i += 1) {
      channelData[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
    }
  }
  return impulse;
}

/**
 * Single persistent Lyra playback engine:
 * - Instant single-tap skip via playImmediate() without debounce delays
 * - 4-hour long-session stall watchdog: detects silent/frozen playback and auto-recovers
 * - Real Web Audio API 8D/3D/Bass/Hall/Vocal DSP chain for local audio files
 * - Clean playback quality & rate tuning for YouTube Music streams
 * - Docks seamlessly into NowPlayingSheet inline Video frame when dockRect is provided
 */
export function YouTubeAudioEngine({
  videoId,
  localAudioUrl = null,
  initialPosition = 0,
  isPlaying,
  volume,
  muted,
  audioQuality = 'high',
  audioEffect = 'off',
  effectSpeed = 1,
  playbackRate = 1,
  dockRect,
  engineRef,
  onTimeUpdate,
  onPlayStateChange,
  onEnded,
  onError,
}: YouTubeAudioEngineProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const localAudioRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const dspNodesRef = useRef<{
    panner: StereoPannerNode;
    bass: BiquadFilterNode;
    presence: BiquadFilterNode;
    dryGain: GainNode;
    wetGain: GainNode;
  } | null>(null);

  const readyRef = useRef(false);
  const currentLoadedIdRef = useRef<string | null>(null);
  const lastCommandedVideoIdRef = useRef<string | null>(null);
  const initialPosRef = useRef(initialPosition);
  const isPlayingRef = useRef(isPlaying);
  const wantPlayingRef = useRef(isPlaying);
  const localModeRef = useRef(Boolean(localAudioUrl));
  const recoveryAttemptsRef = useRef(0);
  const stallRecoveryAttemptsRef = useRef(0);
  const lastProgressTimeRef = useRef(0);
  const lastProgressWallRef = useRef(Date.now());
  const recoveryTimerRef = useRef<number | null>(null);
  const volumeRef = useRef(volume);
  const mutedRef = useRef(muted);
  const qualityRef = useRef(audioQuality);

  isPlayingRef.current = isPlaying;
  localModeRef.current = Boolean(localAudioUrl);
  volumeRef.current = volume;
  mutedRef.current = muted;
  qualityRef.current = audioQuality;

  const callbacksRef = useRef({ onTimeUpdate, onPlayStateChange, onEnded, onError });
  callbacksRef.current = { onTimeUpdate, onPlayStateChange, onEnded, onError };

  const isDocked = Boolean(!localAudioUrl && dockRect && dockRect.width > 40 && dockRect.height > 40);

  const clearRecoveryTimer = () => {
    if (recoveryTimerRef.current !== null) {
      window.clearTimeout(recoveryTimerRef.current);
      recoveryTimerRef.current = null;
    }
  };

  const applyVolumeToPlayer = (targetVolume: number) => {
    const safeVol = Math.max(0, Math.min(1, targetVolume));
    if (localAudioRef.current) {
      localAudioRef.current.muted = mutedRef.current || safeVol <= 0.001;
      localAudioRef.current.volume = safeVol;
    }
    if (readyRef.current && playerRef.current) {
      if (mutedRef.current || safeVol <= 0.001) {
        playerRef.current.mute();
      } else {
        playerRef.current.unMute();
        playerRef.current.setVolume(Math.round(safeVol * 100));
      }
    }
  };

  const scheduleBackgroundRecovery = (delayMs: number) => {
    if (localModeRef.current) return;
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
          syncBackgroundAudio(true);
          playerRef.current.playVideo();
          scheduleBackgroundRecovery(getRecoveryDelayMs(recoveryAttemptsRef.current));
        }
      } catch {
        // Ignore transient state errors while hidden
      }
    }, delayMs);
  };

  // Mount YouTube IFrame engine once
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
        controls: 0,
        disablekb: 1,
        fs: 0,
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
            applyVolumeToPlayer(volumeRef.current);
            try {
              playerRef.current?.setPlaybackQuality?.(qualityToYt(qualityRef.current));
            } catch {
              // Optional API
            }
            if (currentLoadedIdRef.current && !localModeRef.current) {
              const startSeconds = initialPosRef.current > 0 ? initialPosRef.current : 0;
              lastCommandedVideoIdRef.current = currentLoadedIdRef.current;
              if (isPlayingRef.current) {
                playerRef.current?.loadVideoById({
                  videoId: currentLoadedIdRef.current,
                  startSeconds,
                  suggestedQuality: qualityToYt(qualityRef.current),
                });
              } else {
                playerRef.current?.cueVideoById({
                  videoId: currentLoadedIdRef.current,
                  startSeconds,
                  suggestedQuality: qualityToYt(qualityRef.current),
                });
              }
            }
          },
          onStateChange: (event) => {
            if (localModeRef.current) return;
            const state = event.data;
            if (state === 0) {
              clearRecoveryTimer();
              recoveryAttemptsRef.current = 0;
              stallRecoveryAttemptsRef.current = 0;
              callbacksRef.current.onPlayStateChange(false, false);
              callbacksRef.current.onEnded();
            } else if (state === 1) {
              clearRecoveryTimer();
              recoveryAttemptsRef.current = 0;
              stallRecoveryAttemptsRef.current = 0;
              lastProgressWallRef.current = Date.now();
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
                scheduleBackgroundRecovery(getRecoveryDelayMs(recoveryAttemptsRef.current));
                return;
              }
              wantPlayingRef.current = false;
              callbacksRef.current.onPlayStateChange(false, false);
            } else if (state === 3) {
              lastProgressWallRef.current = Date.now();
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
        lastProgressTimeRef.current = seconds;
        lastProgressWallRef.current = Date.now();
        if (localModeRef.current && localAudioRef.current) {
          localAudioRef.current.currentTime = seconds;
          return;
        }
        if (readyRef.current && playerRef.current) {
          playerRef.current.seekTo(seconds, true);
        }
      },
      play: () => {
        wantPlayingRef.current = true;
        recoveryAttemptsRef.current = 0;
        lastProgressWallRef.current = Date.now();
        clearRecoveryTimer();
        if (localModeRef.current && localAudioRef.current) {
          if (audioCtxRef.current?.state === 'suspended') {
            audioCtxRef.current.resume().catch(() => undefined);
          }
          localAudioRef.current.play().catch(() => undefined);
          return;
        }
        if (readyRef.current && playerRef.current) {
          playerRef.current.playVideo();
        }
      },
      pause: () => {
        wantPlayingRef.current = false;
        clearRecoveryTimer();
        if (localModeRef.current && localAudioRef.current) {
          localAudioRef.current.pause();
          return;
        }
        if (readyRef.current && playerRef.current) {
          playerRef.current.pauseVideo();
        }
      },
      playImmediate: (nextVideoId: string, startSeconds = 0) => {
        wantPlayingRef.current = true;
        currentLoadedIdRef.current = nextVideoId;
        lastCommandedVideoIdRef.current = nextVideoId;
        recoveryAttemptsRef.current = 0;
        stallRecoveryAttemptsRef.current = 0;
        lastProgressTimeRef.current = startSeconds;
        lastProgressWallRef.current = Date.now();
        clearRecoveryTimer();
        if (readyRef.current && playerRef.current) {
          playerRef.current.loadVideoById({
            videoId: nextVideoId,
            startSeconds,
            suggestedQuality: qualityToYt(qualityRef.current),
          });
        }
      },
      setEffectiveVolume: (vol: number) => {
        applyVolumeToPlayer(vol);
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

  // Wire Web Audio API DSP graph for local imported audio files (8D / 3D / Bass / Hall / Vocal)
  useEffect(() => {
    const audioEl = localAudioRef.current;
    if (!audioEl || !localAudioUrl) return;
    if (!audioCtxRef.current && typeof AudioContext !== 'undefined') {
      try {
        const ctx = new AudioContext();
        const source = ctx.createMediaElementSource(audioEl);
        const bass = ctx.createBiquadFilter();
        bass.type = 'lowshelf';
        bass.frequency.value = 120;
        const presence = ctx.createBiquadFilter();
        presence.type = 'peaking';
        presence.frequency.value = 2800;
        presence.Q.value = 1.1;
        const panner = ctx.createStereoPanner();
        const convolver = ctx.createConvolver();
        convolver.buffer = buildReverbImpulse(ctx);
        const dryGain = ctx.createGain();
        const wetGain = ctx.createGain();

        source.connect(bass);
        bass.connect(presence);
        presence.connect(panner);
        panner.connect(dryGain);
        panner.connect(convolver);
        convolver.connect(wetGain);
        dryGain.connect(ctx.destination);
        wetGain.connect(ctx.destination);

        audioCtxRef.current = ctx;
        dspNodesRef.current = { panner, bass, presence, dryGain, wetGain };
      } catch {
        // Fallback cleanly to plain HTML audio playback
      }
    }
  }, [localAudioUrl]);

  // Apply real DSP audio effect presets for local audio + orbital 8D panning loop
  useEffect(() => {
    const nodes = dspNodesRef.current;
    if (!nodes) return;

    nodes.bass.gain.value = audioEffect === 'bass' ? 7 : audioEffect === '3d' ? 2.5 : 0;
    nodes.presence.gain.value = audioEffect === 'vocal' ? 5.5 : audioEffect === '3d' ? 2 : 0;
    nodes.dryGain.gain.value = audioEffect === 'hall' ? 0.72 : audioEffect === '8d' || audioEffect === '3d' ? 0.85 : 1;
    nodes.wetGain.gain.value =
      audioEffect === 'hall' ? 0.42 : audioEffect === '8d' ? 0.24 : audioEffect === '3d' ? 0.28 : 0;

    if (audioEffect !== '8d' && audioEffect !== '3d') {
      nodes.panner.pan.value = 0;
      return;
    }

    let rafId = 0;
    const start = performance.now();
    const loop = (now: number) => {
      const elapsedSec = (now - start) / 1000;
      const rate = audioEffect === '8d' ? 0.16 * effectSpeed : 0.08 * effectSpeed;
      const depth = audioEffect === '8d' ? 0.88 : 0.45;
      nodes.panner.pan.value = Math.sin(elapsedSec * Math.PI * 2 * rate) * depth;
      rafId = window.requestAnimationFrame(loop);
    };
    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, [audioEffect, effectSpeed, localAudioUrl]);

  // Sync local audio source & playback
  useEffect(() => {
    const audioEl = localAudioRef.current;
    if (!audioEl) return;
    if (!localAudioUrl) {
      audioEl.pause();
      audioEl.removeAttribute('src');
      return;
    }
    if (readyRef.current && playerRef.current) {
      playerRef.current.pauseVideo();
    }
    if (audioEl.src !== localAudioUrl) {
      audioEl.src = localAudioUrl;
    }
    audioEl.playbackRate = playbackRate;
    applyVolumeToPlayer(volume);
    if (isPlaying) {
      if (audioCtxRef.current?.state === 'suspended') {
        audioCtxRef.current.resume().catch(() => undefined);
      }
      audioEl.play().catch(() => undefined);
    } else {
      audioEl.pause();
    }
  }, [localAudioUrl, isPlaying, playbackRate, volume]);

  // Load new YouTube track cleanly (skips redundant reload if playImmediate already commanded it)
  useEffect(() => {
    if (!videoId || localAudioUrl) return;
    const isNewVideo = currentLoadedIdRef.current !== videoId;
    const isFirstMountLoad = lastCommandedVideoIdRef.current === null;
    currentLoadedIdRef.current = videoId;

    if (!readyRef.current || !playerRef.current) return;
    if (isNewVideo || isFirstMountLoad) {
      const startSeconds = isFirstMountLoad && initialPosRef.current > 0 ? initialPosRef.current : 0;
      initialPosRef.current = 0;
      lastCommandedVideoIdRef.current = videoId;
      recoveryAttemptsRef.current = 0;
      stallRecoveryAttemptsRef.current = 0;
      lastProgressTimeRef.current = startSeconds;
      lastProgressWallRef.current = Date.now();
      clearRecoveryTimer();
      if (isPlaying) {
        wantPlayingRef.current = true;
        playerRef.current.loadVideoById({
          videoId,
          startSeconds,
          suggestedQuality: qualityToYt(audioQuality),
        });
      } else {
        wantPlayingRef.current = false;
        playerRef.current.cueVideoById({
          videoId,
          startSeconds,
          suggestedQuality: qualityToYt(audioQuality),
        });
      }
    }
  }, [videoId, isPlaying, localAudioUrl, audioQuality]);

  useEffect(() => {
    if (!readyRef.current || !playerRef.current || !videoId || localAudioUrl) return;
    if (lastCommandedVideoIdRef.current !== videoId) return;
    if (isPlaying) {
      wantPlayingRef.current = true;
      playerRef.current.playVideo();
    } else {
      wantPlayingRef.current = false;
      clearRecoveryTimer();
      playerRef.current.pauseVideo();
    }
  }, [isPlaying, videoId, localAudioUrl]);

  useEffect(() => {
    applyVolumeToPlayer(volume);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [volume, muted]);

  useEffect(() => {
    if (localAudioRef.current) {
      localAudioRef.current.playbackRate = playbackRate;
    }
    if (readyRef.current && playerRef.current) {
      try {
        playerRef.current.setPlaybackRate?.(playbackRate);
      } catch {
        // Optional API
      }
    }
  }, [playbackRate]);

  useEffect(() => {
    if (readyRef.current && playerRef.current) {
      try {
        playerRef.current.setPlaybackQuality?.(qualityToYt(audioQuality));
      } catch {
        // Optional API
      }
    }
  }, [audioQuality]);

  // Keep screen awake only while actively watching inline video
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

  // Background keep-alive & instant resync when returning from background/lock screen
  useEffect(() => {
    const syncNow = () => {
      if (localModeRef.current && localAudioRef.current) {
        const cur = localAudioRef.current.currentTime || 0;
        const dur = localAudioRef.current.duration || 0;
        if (Number.isFinite(cur) && Number.isFinite(dur) && dur > 0) {
          callbacksRef.current.onTimeUpdate(cur, dur);
        }
        return;
      }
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
          syncBackgroundAudio(true);
          scheduleBackgroundRecovery(getRecoveryDelayMs(0));
        }
      } else if (document.visibilityState === 'visible') {
        clearRecoveryTimer();
        recoveryAttemptsRef.current = 0;
        syncNow();
        if (wantPlayingRef.current) {
          syncBackgroundAudio(true);
        }
        if (isDocked && isPlaying) acquireScreenWakeLock();
      }
    };

    const onWindowBlur = () => {
      if (wantPlayingRef.current && document.visibilityState === 'hidden') {
        syncBackgroundAudio(true);
        scheduleBackgroundRecovery(getRecoveryDelayMs(0));
      }
    };

    const onResume = () => {
      syncNow();
      if (wantPlayingRef.current && !localModeRef.current && readyRef.current && playerRef.current) {
        try {
          const st = playerRef.current.getPlayerState?.();
          if (st === 2 || st === 5) playerRef.current.playVideo();
        } catch {
          // Ignore transient resume state
        }
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    document.addEventListener('resume', onResume);
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('pageshow', onResume);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      document.removeEventListener('resume', onResume);
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('pageshow', onResume);
    };
  }, [isDocked, isPlaying]);

  // High-frequency progress ticker + 4-hour stall watchdog (auto-recovers if audio silently stalls)
  useEffect(() => {
    const interval = window.setInterval(() => {
      if (localModeRef.current && localAudioRef.current) {
        const cur = localAudioRef.current.currentTime || 0;
        const dur = localAudioRef.current.duration || 0;
        if (Number.isFinite(cur) && Number.isFinite(dur) && dur > 0) {
          callbacksRef.current.onTimeUpdate(cur, dur);
        }
        return;
      }

      if (!readyRef.current || !playerRef.current) return;
      try {
        const cur = playerRef.current.getCurrentTime?.() ?? 0;
        const dur = playerRef.current.getDuration?.() ?? 0;
        if (Number.isFinite(cur) && Number.isFinite(dur) && dur > 0) {
          callbacksRef.current.onTimeUpdate(cur, dur);
          if (Math.abs(cur - lastProgressTimeRef.current) > 0.25) {
            lastProgressTimeRef.current = cur;
            lastProgressWallRef.current = Date.now();
            stallRecoveryAttemptsRef.current = 0;
          } else if (
            wantPlayingRef.current &&
            isPlayingRef.current &&
            currentLoadedIdRef.current &&
            Date.now() - lastProgressWallRef.current > 14000 &&
            stallRecoveryAttemptsRef.current < 2
          ) {
            // Recover silently from stalled iframe playback during multi-hour sessions
            stallRecoveryAttemptsRef.current += 1;
            lastProgressWallRef.current = Date.now();
            playerRef.current.loadVideoById({
              videoId: currentLoadedIdRef.current,
              startSeconds: Math.max(0, Math.floor(cur)),
              suggestedQuality: qualityToYt(qualityRef.current),
            });
          }
        }
      } catch {
        // Player not ready yet
      }
    }, 300);
    return () => window.clearInterval(interval);
  }, []);

  return (
    <>
      <audio
        ref={localAudioRef}
        className="hidden"
        preload="auto"
        onPlay={() => {
          if (localModeRef.current) callbacksRef.current.onPlayStateChange(true, false);
        }}
        onPause={() => {
          if (localModeRef.current) callbacksRef.current.onPlayStateChange(false, false);
        }}
        onEnded={() => {
          if (localModeRef.current) callbacksRef.current.onEnded();
        }}
      />
      <div
        className={
          isDocked
            ? 'pointer-events-none fixed z-[55] overflow-hidden rounded-[18px] bg-slate-950 md:rounded-[22px]'
            : 'pointer-events-none fixed bottom-0 right-0 h-1 w-1 overflow-hidden opacity-[0.002]'
        }
        style={
          isDocked && dockRect
            ? {
                top: dockRect.top,
                left: dockRect.left,
                width: dockRect.width,
                height: dockRect.height,
                borderRadius: dockRect.top === 0 && dockRect.left === 0 ? 0 : undefined,
              }
            : undefined
        }
        aria-hidden={!isDocked}
        data-video-locked={isDocked ? 'true' : undefined}
        data-testid={isDocked ? 'inline-video-player' : 'background-audio-engine'}
      >
        <div
          ref={hostRef}
          className={isDocked ? 'h-[118%] w-[104%] -ml-[2%] -mt-[4.5%]' : 'h-full w-full'}
        />
      </div>
    </>
  );
}
