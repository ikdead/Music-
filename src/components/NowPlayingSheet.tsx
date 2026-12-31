import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ChevronDown,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Shuffle,
  Repeat,
  Repeat1,
  Heart,
  Volume2,
  VolumeX,
  Plus,
  Tv2,
  Music2,
  ListMusic,
  AlignLeft,
  MoreVertical,
  Sliders,
  Moon,
  Sparkles,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import type { MusicTrack, RepeatMode } from '../types/music';
import { formatTime } from '../utils/musicHelpers';
import { formatSleepCountdown } from '../utils/lyraLogic';
import { SmartArtwork } from './SmartArtwork';
import { LiquidSurface } from './LiquidSurface';
import { SyncedLyricsView } from './SyncedLyricsView';
import type { VideoSlotRect } from './YouTubeAudioEngine';
import { LIQUID_EASE, MEDIA_STAGE_MOTION, PANEL_SWITCH_MOTION } from '../utils/motionPresets';

interface NowPlayingSheetProps {
  open: boolean;
  initialTab?: 'queue' | 'lyrics';
  track: MusicTrack;
  queue: MusicTrack[];
  isPlaying: boolean;
  isBuffering: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  repeatMode: RepeatMode;
  isLiked: boolean;
  showVideo: boolean;
  onClose: () => void;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (seconds: number) => void;
  onVolumeChange: (val: number) => void;
  onToggleMute: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onToggleLike: () => void;
  onToggleVideo: (next?: boolean) => void;
  onVideoSlotChange?: (rect: VideoSlotRect | null) => void;
  onSelectQueueTrack: (track: MusicTrack) => void;
  onAddToPlaylist: (track: MusicTrack) => void;
  onOpenMenu?: (track: MusicTrack) => void;
  relatedLoading?: boolean;
  audioEffect?: string;
  sleepRemainingMs?: number;
  onOpenEffects?: () => void;
  onOpenSleepTimer?: () => void;
}

export function NowPlayingSheet({
  open,
  initialTab = 'queue',
  track,
  queue,
  isPlaying,
  isBuffering,
  currentTime,
  duration,
  volume,
  muted,
  shuffle,
  repeatMode,
  isLiked,
  showVideo,
  onClose,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onVolumeChange,
  onToggleMute,
  onToggleShuffle,
  onCycleRepeat,
  onToggleLike,
  onToggleVideo,
  onVideoSlotChange,
  onSelectQueueTrack,
  onAddToPlaylist,
  onOpenMenu,
  relatedLoading = false,
  audioEffect = 'off',
  sleepRemainingMs = 0,
  onOpenEffects,
  onOpenSleepTimer,
}: NowPlayingSheetProps) {
  const [panelTab, setPanelTab] = useState<'queue' | 'lyrics'>(initialTab);
  const [lyrics, setLyrics] = useState<string | null>(null);
  const [syncedLyrics, setSyncedLyrics] = useState<string | null>(null);
  const [lyricsSource, setLyricsSource] = useState<string | undefined>(undefined);
  const [lyricsLoading, setLyricsLoading] = useState(false);
  const [slotBox, setSlotBox] = useState<VideoSlotRect | null>(null);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const hideControlsTimerRef = useRef<number | null>(null);
  const [videoSlotEl, setVideoSlotEl] = useState<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setPanelTab(initialTab);
  }, [initialTab, open]);

  // Lock website scroll completely while the player sheet is open (mobile & desktop)
  useEffect(() => {
    if (!open || typeof document === 'undefined' || typeof window === 'undefined') return;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevHtmlOverscroll = document.documentElement.style.overscrollBehavior;
    const prevBodyOverflow = document.body.style.overflow;
    const prevBodyOverscroll = document.body.style.overscrollBehavior;
    const prevBodyPosition = document.body.style.position;
    const prevBodyTop = document.body.style.top;
    const prevBodyLeft = document.body.style.left;
    const prevBodyRight = document.body.style.right;
    const prevBodyWidth = document.body.style.width;
    const savedScrollY = window.scrollY;

    document.documentElement.style.overflow = 'hidden';
    document.documentElement.style.overscrollBehavior = 'none';
    document.body.style.overflow = 'hidden';
    document.body.style.overscrollBehavior = 'none';
    document.body.style.position = 'fixed';
    document.body.style.top = `-${savedScrollY}px`;
    document.body.style.left = '0';
    document.body.style.right = '0';
    document.body.style.width = '100%';

    return () => {
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.documentElement.style.overscrollBehavior = prevHtmlOverscroll;
      document.body.style.overflow = prevBodyOverflow;
      document.body.style.overscrollBehavior = prevBodyOverscroll;
      document.body.style.position = prevBodyPosition;
      document.body.style.top = prevBodyTop;
      document.body.style.left = prevBodyLeft;
      document.body.style.right = prevBodyRight;
      document.body.style.width = prevBodyWidth;
      window.scrollTo(0, savedScrollY);
    };
  }, [open]);

  // Report pinned, non-scrolling video slot bounding rect so the persistent YouTube iframe stays glued inside it
  useEffect(() => {
    if (!onVideoSlotChange) return;
    if (!open || !showVideo) {
      setSlotBox(null);
      onVideoSlotChange(null);
      return;
    }

    let rafId = 0;
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => scheduleMeasure()) : null;

    const measure = () => {
      if (isFullscreen) {
        const vw = window.visualViewport?.width || window.innerWidth;
        const vh = window.visualViewport?.height || window.innerHeight;
        const fsRect = { top: 0, left: 0, width: vw, height: vh };
        setSlotBox(fsRect);
        onVideoSlotChange(fsRect);
        return;
      }
      if (!videoSlotEl) {
        return;
      }
      const rect = videoSlotEl.getBoundingClientRect();
      if (rect.width > 40 && rect.height > 40) {
        const box = {
          top: Math.round(rect.top),
          left: Math.round(rect.left),
          width: Math.round(rect.width),
          height: Math.round(rect.height),
        };
        setSlotBox((prev) =>
          prev &&
          prev.top === box.top &&
          prev.left === box.left &&
          prev.width === box.width &&
          prev.height === box.height
            ? prev
            : box
        );
        onVideoSlotChange(box);
      }
    };

    const scheduleMeasure = () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(measure);
    };

    if (ro && videoSlotEl) ro.observe(videoSlotEl);

    const timers = [
      window.setTimeout(measure, 30),
      window.setTimeout(measure, 160),
      window.setTimeout(measure, 320),
    ];
    measure();

    window.addEventListener('resize', scheduleMeasure, { passive: true });
    window.visualViewport?.addEventListener('resize', scheduleMeasure, { passive: true });

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      timers.forEach((id) => window.clearTimeout(id));
      ro?.disconnect();
      window.removeEventListener('resize', scheduleMeasure);
      window.visualViewport?.removeEventListener('resize', scheduleMeasure);
    };
  }, [open, showVideo, isFullscreen, videoSlotEl, onVideoSlotChange]);

  // Auto-fade custom branded video controls while playing
  useEffect(() => {
    if (!open || !showVideo) {
      setIsFullscreen(false);
      return;
    }
    setControlsVisible(true);
    if (!isPlaying) {
      if (hideControlsTimerRef.current) window.clearTimeout(hideControlsTimerRef.current);
      return;
    }
    if (hideControlsTimerRef.current) window.clearTimeout(hideControlsTimerRef.current);
    hideControlsTimerRef.current = window.setTimeout(() => {
      setControlsVisible(false);
    }, 3200);
    return () => {
      if (hideControlsTimerRef.current) window.clearTimeout(hideControlsTimerRef.current);
    };
  }, [open, showVideo, isPlaying]);

  const revealVideoControls = () => {
    setControlsVisible(true);
    if (hideControlsTimerRef.current) window.clearTimeout(hideControlsTimerRef.current);
    if (isPlaying) {
      hideControlsTimerRef.current = window.setTimeout(() => {
        setControlsVisible(false);
      }, 3200);
    }
  };

  useEffect(() => {
    if (!open || !track?.id) return;
    let cancelled = false;
    setLyricsLoading(true);
    setLyrics(null);
    setSyncedLyrics(null);
    setLyricsSource(undefined);

    const params = new URLSearchParams();
    if (track.title) params.set('title', track.title);
    if (track.artist) params.set('artist', track.artist);
    if (track.durationSeconds > 0) params.set('duration', String(track.durationSeconds));

    fetch(`/api/ytmusic/lyrics/${encodeURIComponent(track.id)}?${params.toString()}`)
      .then((res) => (res.ok ? res.json() : { lyrics: null, syncedLyrics: null }))
      .then((data) => {
        if (cancelled) return;
        setLyrics(typeof data.lyrics === 'string' ? data.lyrics : null);
        setSyncedLyrics(typeof data.syncedLyrics === 'string' ? data.syncedLyrics : null);
        setLyricsSource(typeof data.source === 'string' ? data.source : undefined);
      })
      .catch(() => {
        if (!cancelled) {
          setLyrics(null);
          setSyncedLyrics(null);
        }
      })
      .finally(() => {
        if (!cancelled) setLyricsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, track.id, track.title, track.artist, track.durationSeconds]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isFullscreen) {
          setIsFullscreen(false);
          if (document.fullscreenElement) {
            document.exitFullscreen?.().catch(() => undefined);
          }
          return;
        }
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, isFullscreen]);

  const safeDuration = duration > 0 ? duration : track.durationSeconds || 0;
  const progressPct = safeDuration > 0 ? Math.min(100, (currentTime / safeDuration) * 100) : 0;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0, y: 52, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 48, scale: 0.985 }}
          transition={{ duration: 0.34, ease: LIQUID_EASE }}
          className="fixed inset-0 z-50 flex h-[100dvh] w-full flex-col overflow-hidden overscroll-none bg-[#eef1f5]/94 backdrop-blur-3xl dark:bg-[#0b0e13]/96"
          role="dialog"
          aria-modal="true"
          aria-label="Now Playing"
        >
          {/* Subtle desaturated album tint behind liquid frosted glass — zero neon glow */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-28 dark:opacity-24" aria-hidden="true">
            <motion.img
              key={track.id}
              initial={{ opacity: 0.4, scale: 1.16 }}
              animate={{ opacity: 1, scale: isPlaying ? 1.28 : 1.18 }}
              transition={{ duration: 1.2, ease: LIQUID_EASE }}
              src={track.thumbnailHd || track.thumbnail}
              alt=""
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover blur-3xl saturate-[0.72]"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-white/30 via-transparent to-slate-900/10 dark:from-white/5 dark:to-black/35" />
          </div>

          {/* Mobile swipe-down-to-close handle */}
          <motion.div
            drag="y"
            dragConstraints={{ top: 0, bottom: 160 }}
            dragElastic={{ top: 0, bottom: 0.35 }}
            dragSnapToOrigin
            onDragEnd={(_, info) => {
              if (info.offset.y > 75 || info.velocity.y > 420) {
                onClose();
              }
            }}
            className="relative z-10 flex cursor-grab touch-none justify-center pb-1 pt-2.5 active:cursor-grabbing md:hidden"
          >
            <button
              type="button"
              onClick={onClose}
              aria-label="Pull down to close"
              className="h-1.5 w-12 rounded-full bg-slate-900/22 transition-transform active:scale-95 dark:bg-white/28"
            />
          </motion.div>

          {/* Top Bar */}
          <div className="relative z-10 flex shrink-0 items-center justify-between gap-2 px-3.5 py-2.5 md:px-10 md:py-5">
            <motion.button
              whileTap={{ scale: 0.9 }}
              type="button"
              onClick={onClose}
              className="liquid-glass flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-900 dark:text-slate-100 md:h-11 md:w-11"
              aria-label="Close now playing"
            >
              <ChevronDown className="h-5 w-5" />
            </motion.button>

            <div className="min-w-0 flex-1 px-1 text-center">
              <div className="text-[11px] font-medium tracking-wide text-slate-600 dark:text-slate-400 md:text-[12px]">
                Now Playing
              </div>
              {track.album && (
                <div className="truncate text-[12.5px] font-semibold text-slate-900 dark:text-slate-100 md:mx-auto md:max-w-sm md:text-[13px]">
                  {track.album}
                </div>
              )}
            </div>

            {/* Song / Video liquid toggle pill */}
            <div className="liquid-glass-subtle relative inline-flex shrink-0 items-center rounded-full p-1" role="tablist" aria-label="Playback mode">
              {([
                { id: false, label: 'Song', icon: Music2 },
                { id: true, label: 'Video', icon: Tv2 },
              ] as const).map((mode) => {
                const active = showVideo === mode.id;
                return (
                  <button
                    key={mode.label}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => onToggleVideo(mode.id)}
                    className={`relative z-10 flex h-8 items-center gap-1 rounded-full px-2.5 text-[12px] font-medium whitespace-nowrap transition-colors md:gap-1.5 md:px-3 md:text-[12.5px] ${
                      active ? 'text-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="now-playing-media-mode"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 -z-10 rounded-full bg-white shadow-sm dark:bg-slate-800"
                      />
                    )}
                    <mode.icon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{mode.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Main Maximum-Size Stacked Non-Scrolling Player Shell */}
          <div
            ref={scrollContainerRef}
            className={`relative z-10 mx-auto flex w-full max-w-[1440px] min-h-0 flex-1 flex-col gap-3 overflow-hidden pb-3 pt-1 md:grid md:grid-cols-12 md:items-center md:gap-8 md:px-8 md:pb-6 md:pt-1 lg:gap-10 lg:px-10 ${
              showVideo ? 'px-2' : 'px-4'
            }`}
          >
            {/* Left / Top: Maximum-Size Pinned Artwork OR Cinema Video Stage + Controls */}
            <div className="flex shrink-0 flex-col items-center md:col-span-7 lg:col-span-7">
              <AnimatePresence mode="wait">
                {showVideo ? (
                  <motion.div
                    key="stage-video"
                    {...MEDIA_STAGE_MOTION}
                    className="w-full max-w-full md:max-w-[820px]"
                  >
                    <LiquidSurface className="liquid-glass rounded-[20px] p-1 md:rounded-[28px] md:p-2">
                      <div
                        ref={setVideoSlotEl}
                        data-video-slot="true"
                        className="aspect-video w-full overflow-hidden rounded-[16px] bg-slate-950 md:rounded-[22px]"
                        aria-label={`Video player for ${track.title}`}
                      />
                    </LiquidSurface>
                  </motion.div>
                ) : (
                  <motion.div
                    key="stage-song"
                    initial={{ opacity: 0, scale: 0.94 }}
                    animate={{ opacity: 1, scale: isPlaying ? 1 : 0.96 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    transition={{ type: 'spring', stiffness: 260, damping: 26 }}
                    className="w-[min(56vw,216px)] md:w-full md:max-w-[420px] lg:max-w-[470px]"
                  >
                    <LiquidSurface className="liquid-glass rounded-[24px] p-1.5 md:rounded-[30px] md:p-2.5">
                      <SmartArtwork
                        src={track.thumbnailHd || track.thumbnail}
                        fallbackSrc={track.thumbnailFallback || track.thumbnail}
                        seed={track.id}
                        alt={track.title}
                        loading="eager"
                        rounded="rounded-[18px] md:rounded-[22px]"
                        className="aspect-square w-full shadow-lg"
                      />
                    </LiquidSurface>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Title & Actions */}
              <div
                className={`mt-2.5 flex w-full items-center justify-between gap-3 md:mt-4 md:gap-4 ${
                  showVideo ? 'px-2 md:max-w-[820px] md:px-0' : 'max-w-[440px] md:max-w-[470px]'
                }`}
              >
                <div className="min-w-0">
                  <h2 className="truncate font-display text-lg font-semibold tracking-tight text-slate-900 dark:text-white md:text-2xl lg:text-[26px]">
                    {track.title}
                  </h2>
                  <p className="mt-0.5 truncate text-[13px] text-slate-600 dark:text-slate-300 md:text-[15px]">
                    {track.artist}
                    {track.album ? ` · ${track.album}` : ''}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <motion.button
                    whileTap={{ scale: 0.85 }}
                    type="button"
                    onClick={() => onAddToPlaylist(track)}
                    className="liquid-glass flex h-10 w-10 items-center justify-center rounded-full text-slate-700 dark:text-slate-200"
                    aria-label="Add to playlist"
                  >
                    <Plus className="h-4 w-4" />
                  </motion.button>
                  <motion.button
                    whileTap={{ scale: 0.85 }}
                    type="button"
                    onClick={onToggleLike}
                    className="liquid-glass flex h-10 w-10 items-center justify-center rounded-full text-slate-700 dark:text-slate-200"
                    aria-label={isLiked ? 'Remove from liked songs' : 'Save to liked songs'}
                  >
                    <Heart
                      className={`h-[18px] w-[18px] ${
                        isLiked ? 'fill-rose-600 text-rose-600 dark:fill-rose-400 dark:text-rose-400' : ''
                      }`}
                    />
                  </motion.button>
                  {onOpenMenu && (
                    <motion.button
                      whileTap={{ scale: 0.85 }}
                      type="button"
                      onClick={() => onOpenMenu(track)}
                      className="liquid-glass flex h-10 w-10 items-center justify-center rounded-full text-slate-700 dark:text-slate-200"
                      aria-label={`More options for ${track.title}`}
                    >
                      <MoreVertical className="h-[18px] w-[18px]" />
                    </motion.button>
                  )}
                </div>
              </div>

              {/* Liquid Scrubber */}
              <div
                className={`mt-2 w-full md:mt-3.5 ${
                  showVideo ? 'px-2 md:max-w-[820px] md:px-0' : 'max-w-[440px] md:max-w-[470px]'
                }`}
              >
                <div className="relative flex h-5 items-center md:h-6">
                  <div className="pointer-events-none h-[5px] w-full overflow-hidden rounded-full bg-slate-900/12 dark:bg-white/15">
                    <div
                      className="h-full rounded-full bg-slate-900 transition-[width] duration-150 dark:bg-white"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(1, safeDuration)}
                    step={0.5}
                    value={Math.min(currentTime, Math.max(1, safeDuration))}
                    onChange={(e) => onSeek(Number(e.target.value))}
                    aria-label="Seek position"
                    className="liquid-range absolute inset-0 h-5 w-full md:h-6"
                  />
                </div>
                <div className="mt-0.5 flex justify-between text-[11.5px] font-medium tabular-nums text-slate-600 dark:text-slate-400 md:mt-1 md:text-[12px]">
                  <span>{formatTime(currentTime)}</span>
                  <span>{formatTime(safeDuration)}</span>
                </div>
              </div>

              {/* Transport */}
              <div className="mt-1.5 flex w-full max-w-[440px] items-center justify-between px-2 md:mt-2.5 md:max-w-[470px]">
                <motion.button
                  whileTap={{ scale: 0.88 }}
                  type="button"
                  onClick={onToggleShuffle}
                  className={`flex h-10 w-10 items-center justify-center rounded-full transition-colors md:h-11 md:w-11 ${
                    shuffle
                      ? 'bg-slate-900/10 text-slate-900 dark:bg-white/15 dark:text-white'
                      : 'text-slate-500 hover:bg-slate-900/5 dark:text-slate-400'
                  }`}
                  aria-label={shuffle ? 'Disable shuffle' : 'Enable shuffle'}
                >
                  <Shuffle className="h-[18px] w-[18px]" />
                </motion.button>

                <motion.button
                  whileTap={{ scale: 0.88 }}
                  type="button"
                  onClick={onPrev}
                  className="flex h-11 w-11 items-center justify-center rounded-full text-slate-900 hover:bg-slate-900/5 dark:text-white dark:hover:bg-white/10 md:h-12 md:w-12"
                  aria-label="Previous track"
                >
                  <SkipBack className="h-5 w-5 fill-current md:h-6 md:w-6" />
                </motion.button>

                <motion.button
                  whileTap={{ scale: 0.9 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                  type="button"
                  onClick={onTogglePlay}
                  className="flex h-13 w-13 items-center justify-center rounded-full bg-slate-900 text-white shadow-md transition-transform hover:scale-[1.03] dark:bg-white dark:text-slate-950 md:h-16 md:w-16"
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                >
                  {isBuffering ? (
                    <span className="h-5 w-5 animate-spin rounded-full border-2 border-current border-t-transparent md:h-6 md:w-6" />
                  ) : isPlaying ? (
                    <Pause className="h-5 w-5 fill-current md:h-6 md:w-6" />
                  ) : (
                    <Play className="ml-0.5 h-5 w-5 fill-current md:h-6 md:w-6" />
                  )}
                </motion.button>

                <motion.button
                  whileTap={{ scale: 0.88 }}
                  type="button"
                  onClick={onNext}
                  className="flex h-11 w-11 items-center justify-center rounded-full text-slate-900 hover:bg-slate-900/5 dark:text-white dark:hover:bg-white/10 md:h-12 md:w-12"
                  aria-label="Next track"
                >
                  <SkipForward className="h-5 w-5 fill-current md:h-6 md:w-6" />
                </motion.button>

                <motion.button
                  whileTap={{ scale: 0.88 }}
                  type="button"
                  onClick={onCycleRepeat}
                  className={`flex h-10 w-10 items-center justify-center rounded-full transition-colors md:h-11 md:w-11 ${
                    repeatMode !== 'off'
                      ? 'bg-slate-900/10 text-slate-900 dark:bg-white/15 dark:text-white'
                      : 'text-slate-500 hover:bg-slate-900/5 dark:text-slate-400'
                  }`}
                  aria-label={`Repeat mode: ${repeatMode}`}
                >
                  {repeatMode === 'one' ? (
                    <Repeat1 className="h-[18px] w-[18px]" />
                  ) : (
                    <Repeat className="h-[18px] w-[18px]" />
                  )}
                </motion.button>
              </div>

              {/* Liquid Audio Effects & Sleep Timer quick chips */}
              {(onOpenEffects || onOpenSleepTimer) && (
                <div className="mt-2 flex flex-wrap items-center justify-center gap-2 md:mt-3">
                  {onOpenEffects && (
                    <button
                      type="button"
                      onClick={onOpenEffects}
                      className={`liquid-glass-subtle inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium transition-colors ${
                        audioEffect !== 'off'
                          ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                          : 'text-slate-700 hover:bg-white/70 dark:text-slate-300 dark:hover:bg-white/10'
                      }`}
                    >
                      <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{audioEffect === 'off' ? 'Audio effects' : audioEffect.toUpperCase()}</span>
                    </button>
                  )}
                  {onOpenSleepTimer && (
                    <button
                      type="button"
                      onClick={onOpenSleepTimer}
                      className={`liquid-glass-subtle inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium transition-colors ${
                        sleepRemainingMs > 0
                          ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                          : 'text-slate-700 hover:bg-white/70 dark:text-slate-300 dark:hover:bg-white/10'
                      }`}
                    >
                      <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{sleepRemainingMs > 0 ? formatSleepCountdown(sleepRemainingMs) : 'Sleep timer'}</span>
                    </button>
                  )}
                </div>
              )}

              {/* Volume (desktop) */}
              <div className="mt-2.5 hidden w-full max-w-[340px] items-center gap-3 md:flex">
                <button
                  type="button"
                  onClick={onToggleMute}
                  className="flex h-9 w-9 items-center justify-center rounded-full text-slate-600 dark:text-slate-400"
                  aria-label={muted ? 'Unmute' : 'Mute'}
                >
                  {muted || volume <= 0.01 ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                </button>
                <div className="relative flex h-5 flex-1 items-center">
                  <div className="pointer-events-none h-[4px] w-full overflow-hidden rounded-full bg-slate-900/12 dark:bg-white/15">
                    <div
                      className="h-full rounded-full bg-slate-900 dark:bg-white"
                      style={{ width: `${(muted ? 0 : volume) * 100}%` }}
                    />
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={muted ? 0 : volume}
                    onChange={(e) => onVolumeChange(Number(e.target.value))}
                    aria-label="Volume"
                    className="liquid-range absolute inset-0 my-auto h-5 w-full"
                  />
                </div>
              </div>
            </div>

            {/* Right / Bottom: Maximum-Height Independently Scrollable Queue & Lyrics Panel */}
            <div
              className={`liquid-glass flex min-h-0 flex-1 flex-col overflow-hidden rounded-[22px] p-3.5 md:col-span-5 md:h-[calc(100dvh-116px)] md:max-h-[760px] md:flex-none md:rounded-[28px] md:p-6 ${
                showVideo ? 'mx-1 md:mx-0' : ''
              }`}
            >
              {/* Segmented sliding glass tab selector */}
              <div className="liquid-glass-subtle relative mb-3 inline-flex shrink-0 self-start rounded-full p-1 md:mb-4">
                {(['queue', 'lyrics'] as const).map((tab) => {
                  const active = panelTab === tab;
                  return (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setPanelTab(tab)}
                      className={`relative z-10 flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                        active ? 'text-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="now-playing-tab-pill"
                          transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                          className="absolute inset-0 -z-10 rounded-full bg-white shadow-sm dark:bg-slate-800"
                        />
                      )}
                      {tab === 'queue' ? (
                        <ListMusic className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <AlignLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {tab === 'queue' ? 'Up Next' : 'Lyrics'}
                    </button>
                  );
                })}
              </div>

              <div
                className={
                  panelTab === 'lyrics'
                    ? 'min-h-0 flex-1 overflow-hidden pr-1'
                    : 'clean-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1'
                }
              >
                <AnimatePresence mode="wait">
                  {panelTab === 'queue' ? (
                    <motion.div key="panel-queue" {...PANEL_SWITCH_MOTION} className="h-full">
                      {queue.length === 0 ? (
                        <div className="flex h-full items-center justify-center text-sm text-slate-500 dark:text-slate-400">
                          Your queue is empty.
                        </div>
                      ) : (
                        <div>
                          <div className="mb-2 flex items-center justify-between px-2 text-[11.5px] font-medium text-slate-500 dark:text-slate-400">
                            <span className="inline-flex items-center gap-1">
                              <Sparkles className="h-3 w-3" aria-hidden="true" />
                              {relatedLoading ? 'Finding related songs...' : 'Related songs auto-queued'}
                            </span>
                            <span className="tabular-nums">{queue.length} tracks</span>
                          </div>
                          <ul className="space-y-1">
                            {queue.map((item) => {
                              const isCurrent = item.id === track.id;
                              return (
                                <li key={item.id}>
                                  <button
                                    type="button"
                                    onClick={() => onSelectQueueTrack(item)}
                                    className={`flex w-full items-center gap-3 rounded-2xl p-2 text-left transition-colors ${
                                      isCurrent
                                        ? 'bg-slate-900/8 dark:bg-white/10'
                                        : 'hover:bg-slate-900/5 dark:hover:bg-white/5'
                                    }`}
                                  >
                                    <SmartArtwork
                                      src={item.thumbnail}
                                      fallbackSrc={item.thumbnailFallback}
                                      seed={item.id}
                                      alt={item.title}
                                      rounded="rounded-xl"
                                      className="h-11 w-11 shrink-0"
                                    />
                                    <div className="min-w-0 flex-1">
                                      <div
                                        className={`truncate text-[14px] font-medium ${
                                          isCurrent ? 'text-slate-900 dark:text-white' : 'text-slate-800 dark:text-slate-200'
                                        }`}
                                      >
                                        {item.title}
                                      </div>
                                      <div className="truncate text-[12px] text-slate-500 dark:text-slate-400">
                                        {item.artist}
                                      </div>
                                    </div>
                                    {isCurrent && isPlaying ? (
                                      <div className="flex h-4 items-end gap-[2px] pr-1" aria-label="Playing">
                                        <span className="eq-bar h-3.5 w-[2.5px] rounded-full bg-slate-900 dark:bg-white" />
                                        <span
                                          className="eq-bar h-2.5 w-[2.5px] rounded-full bg-slate-900 dark:bg-white"
                                          style={{ animationDelay: '180ms' }}
                                        />
                                        <span
                                          className="eq-bar h-4 w-[2.5px] rounded-full bg-slate-900 dark:bg-white"
                                          style={{ animationDelay: '360ms' }}
                                        />
                                      </div>
                                    ) : (
                                      <span className="pr-1 text-[12px] tabular-nums text-slate-500 dark:text-slate-400">
                                        {item.duration || ''}
                                      </span>
                                    )}
                                  </button>
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      )}
                    </motion.div>
                  ) : (
                    <motion.div key="panel-lyrics" {...PANEL_SWITCH_MOTION} className="h-full">
                      <SyncedLyricsView
                        syncedLyrics={syncedLyrics}
                        plainLyrics={lyrics}
                        source={lyricsSource}
                        currentTime={currentTime}
                        duration={safeDuration}
                        isPlaying={isPlaying}
                        loading={lyricsLoading}
                        onSeek={onSeek}
                      />
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>

          {/* Lyra Custom Branded Video Controls Overlay (hides YouTube chrome cleanly via portal above docked iframe) */}
          {showVideo &&
            slotBox &&
            typeof document !== 'undefined' &&
            createPortal(
              <div
                onClick={revealVideoControls}
                onMouseMove={revealVideoControls}
                onMouseLeave={() => {
                  if (isPlaying) setControlsVisible(false);
                }}
                style={{
                  top: slotBox.top,
                  left: slotBox.left,
                  width: slotBox.width,
                  height: slotBox.height,
                }}
                className={`fixed z-[62] flex flex-col justify-between overflow-hidden ${
                  isFullscreen ? 'rounded-none' : 'rounded-[18px] md:rounded-[22px]'
                }`}
                data-testid="lyra-custom-video-overlay"
              >
                {/* Top branded veil */}
                <div
                  className={`flex items-center justify-between gap-2 bg-gradient-to-b from-slate-950/78 via-slate-950/36 to-transparent px-3.5 py-2.5 transition-opacity duration-200 ${
                    controlsVisible || !isPlaying ? 'opacity-100' : 'opacity-0'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2 text-white">
                    <img src="/icon.svg" alt="" className="h-5 w-5 shrink-0 rounded-md opacity-95" />
                    <span className="truncate text-[12.5px] font-medium">
                      Lyra Cinema · {track.title}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleMute();
                      }}
                      className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-md transition-colors hover:bg-white/25 md:hidden"
                      aria-label={muted ? 'Unmute video' : 'Mute video'}
                    >
                      {muted || volume <= 0.01 ? (
                        <VolumeX className="h-3.5 w-3.5" />
                      ) : (
                        <Volume2 className="h-3.5 w-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        const next = !isFullscreen;
                        setIsFullscreen(next);
                        if (next) {
                          document.documentElement.requestFullscreen?.().catch(() => undefined);
                        } else if (document.fullscreenElement) {
                          document.exitFullscreen?.().catch(() => undefined);
                        }
                      }}
                      className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-md transition-colors hover:bg-white/25"
                      aria-label={isFullscreen ? 'Exit fullscreen video' : 'Fullscreen video'}
                    >
                      {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {/* Center liquid-glass transport */}
                <div
                  className={`flex items-center justify-center gap-5 transition-opacity duration-200 ${
                    controlsVisible || !isPlaying ? 'opacity-100' : 'pointer-events-none opacity-0'
                  }`}
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onPrev();
                    }}
                    className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-950/48 text-white backdrop-blur-md transition-transform hover:scale-105 active:scale-95"
                    aria-label="Previous video track"
                  >
                    <SkipBack className="h-4 w-4 fill-current" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onTogglePlay();
                    }}
                    className="flex h-14 w-14 items-center justify-center rounded-full border border-white/30 bg-slate-950/55 text-white backdrop-blur-xl transition-transform hover:scale-105 active:scale-95"
                    aria-label={isPlaying ? 'Pause video' : 'Play video'}
                  >
                    {isBuffering ? (
                      <span className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                    ) : isPlaying ? (
                      <Pause className="h-6 w-6 fill-current" />
                    ) : (
                      <Play className="ml-0.5 h-6 w-6 fill-current" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onNext();
                    }}
                    className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-950/48 text-white backdrop-blur-md transition-transform hover:scale-105 active:scale-95"
                    aria-label="Next video track"
                  >
                    <SkipForward className="h-4 w-4 fill-current" />
                  </button>
                </div>

                {/* Bottom custom scrubber bar (hidden on non-fullscreen mobile inline video to avoid duplicating scrubber underneath) */}
                <div
                  onClick={(e) => e.stopPropagation()}
                  className={`${
                    isFullscreen ? 'block' : 'hidden md:block'
                  } bg-gradient-to-t from-slate-950/82 via-slate-950/42 to-transparent px-3.5 pb-2.5 pt-4 transition-opacity duration-200 ${
                    controlsVisible || !isPlaying ? 'opacity-100' : 'opacity-0'
                  }`}
                >
                  <div className="relative flex h-4 items-center">
                    <div className="pointer-events-none h-[3px] w-full overflow-hidden rounded-full bg-white/30">
                      <div
                        className="h-full rounded-full bg-white transition-[width] duration-150"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={Math.max(1, safeDuration)}
                      step={0.5}
                      value={Math.min(currentTime, Math.max(1, safeDuration))}
                      onChange={(e) => onSeek(Number(e.target.value))}
                      aria-label="Seek video"
                      className="liquid-range absolute inset-0 h-4 w-full"
                    />
                  </div>
                  <div className="mt-0.5 flex items-center justify-between text-[11px] font-medium tabular-nums text-white/90">
                    <span>{formatTime(currentTime)}</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={onToggleMute}
                        className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-white/15"
                        aria-label={muted ? 'Unmute video' : 'Mute video'}
                      >
                        {muted || volume <= 0.01 ? (
                          <VolumeX className="h-3.5 w-3.5" />
                        ) : (
                          <Volume2 className="h-3.5 w-3.5" />
                        )}
                      </button>
                      <span>{formatTime(safeDuration)}</span>
                    </div>
                  </div>
                </div>
                {!isFullscreen && <div className="h-2 md:hidden" aria-hidden="true" />}
              </div>,
              document.body
            )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
