import { motion, AnimatePresence } from 'framer-motion';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Heart,
  ChevronUp,
  Volume2,
  VolumeX,
  ListMusic,
  Tv2,
  MoreVertical,
} from 'lucide-react';
import type { MusicTrack } from '../types/music';
import { formatTime } from '../utils/musicHelpers';
import { SmartArtwork } from './SmartArtwork';
import { LiquidSurface } from './LiquidSurface';

interface MiniPlayerBarProps {
  track: MusicTrack;
  isPlaying: boolean;
  isBuffering: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  isLiked: boolean;
  showVideo: boolean;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (seconds: number) => void;
  onVolumeChange: (val: number) => void;
  onToggleMute: () => void;
  onToggleLike: () => void;
  onToggleVideo: () => void;
  onExpand: () => void;
  onOpenQueue: () => void;
  onOpenMenu?: () => void;
}

/**
 * Floating optical liquid-glass MiniPlayerBar featuring:
 * - Mobile circular progress-ring Play/Pause button with elastic icon morph
 * - Cursor & touch water-ripple glass refraction (zero neon glow)
 * - Compact video mini-player toggle for both mobile and desktop
 */
export function MiniPlayerBar({
  track,
  isPlaying,
  isBuffering,
  currentTime,
  duration,
  volume,
  muted,
  isLiked,
  showVideo,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onVolumeChange,
  onToggleMute,
  onToggleLike,
  onToggleVideo,
  onExpand,
  onOpenQueue,
  onOpenMenu,
}: MiniPlayerBarProps) {
  const safeDuration = duration > 0 ? duration : track.durationSeconds || 0;
  const progressPct = safeDuration > 0 ? Math.min(100, (currentTime / safeDuration) * 100) : 0;

  // Circular SVG progress ring math for the mobile Play/Pause button (r=20 -> C≈125.66)
  const ringRadius = 20;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - progressPct / 100);

  return (
    <motion.div
      initial={{ y: 80, opacity: 0, scale: 0.96 }}
      animate={{ y: 0, opacity: 1, scale: 1 }}
      exit={{ y: 80, opacity: 0, scale: 0.96 }}
      transition={{ type: 'spring', stiffness: 340, damping: 30, mass: 0.9 }}
      className="fixed bottom-[88px] left-3 right-3 z-40 mx-auto max-w-6xl md:bottom-5 md:left-6 md:right-6"
      role="region"
      aria-label="Music player"
    >
      <LiquidSurface className="liquid-glass-strong rounded-[26px] px-3 py-2 shadow-[0_14px_34px_-10px_rgba(15,23,42,0.16)] dark:shadow-[0_16px_38px_-10px_rgba(0,0,0,0.5)] md:rounded-[28px] md:px-4 md:py-2.5">
        <div className="relative z-10 flex items-center justify-between gap-2.5 md:gap-3">
          {/* Left: Track artwork & info */}
          <motion.button
            whileTap={{ scale: 0.985 }}
            type="button"
            onClick={onExpand}
            className="group flex min-w-0 flex-1 items-center gap-3 rounded-2xl text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 dark:focus-visible:outline-white md:w-[30%] md:flex-initial"
            aria-label={`Expand now playing for ${track.title}`}
          >
            <div className="relative h-11 w-11 shrink-0 md:h-12 md:w-12">
              <SmartArtwork
                src={track.thumbnail}
                fallbackSrc={track.thumbnailFallback}
                seed={track.id}
                alt={track.title}
                rounded={track.kind === 'video' ? 'rounded-[12px]' : 'rounded-[14px]'}
                className="h-11 w-11 shadow-sm md:h-12 md:w-12"
              />
              {track.kind === 'video' && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full border border-white bg-slate-900 text-white shadow-sm dark:border-slate-900 dark:bg-white dark:text-slate-950"
                >
                  <Tv2 className="h-2.5 w-2.5" />
                </span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate font-display text-[14px] font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                {track.title}
              </div>
              <div className="flex items-center gap-1.5 truncate text-[12px] text-slate-600 dark:text-slate-400">
                <span className="truncate">{track.artist}</span>
                {safeDuration > 0 && (
                  <span className="hidden shrink-0 tabular-nums sm:inline md:hidden">
                    · {formatTime(currentTime)}
                  </span>
                )}
              </div>
            </div>
            <ChevronUp
              className="hidden h-4 w-4 shrink-0 text-slate-500 transition-transform duration-200 group-hover:-translate-y-0.5 dark:text-slate-400 md:block"
              aria-hidden="true"
            />
          </motion.button>

          {/* Center: Transport & interactive liquid scrubber (desktop) */}
          <div className="hidden flex-1 flex-col items-center gap-1 md:flex md:max-w-lg">
            <div className="flex items-center gap-2">
              <motion.button
                whileTap={{ scale: 0.86 }}
                type="button"
                onClick={onPrev}
                className="flex h-9 w-9 items-center justify-center rounded-full text-slate-700 transition-colors hover:bg-slate-900/6 dark:text-slate-300 dark:hover:bg-white/10"
                aria-label="Previous track"
              >
                <SkipBack className="h-4 w-4 fill-current" />
              </motion.button>

              <motion.button
                whileTap={{ scale: 0.88 }}
                transition={{ type: 'spring', stiffness: 460, damping: 22 }}
                type="button"
                onClick={onTogglePlay}
                className="relative flex h-11 w-11 items-center justify-center rounded-full bg-slate-900 text-white shadow-sm transition-transform hover:scale-105 dark:bg-white dark:text-slate-950"
                aria-label={isPlaying ? 'Pause' : 'Play'}
              >
                <AnimatePresence mode="wait" initial={false}>
                  {isBuffering ? (
                    <motion.span
                      key="buffering"
                      initial={{ opacity: 0, scale: 0.6 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.6 }}
                      className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
                    />
                  ) : isPlaying ? (
                    <motion.span
                      key="pause"
                      initial={{ opacity: 0, scale: 0.55, rotate: -15 }}
                      animate={{ opacity: 1, scale: 1, rotate: 0 }}
                      exit={{ opacity: 0, scale: 0.55, rotate: 15 }}
                      transition={{ type: 'spring', stiffness: 520, damping: 26 }}
                      className="flex items-center justify-center"
                    >
                      <Pause className="h-4 w-4 fill-current" />
                    </motion.span>
                  ) : (
                    <motion.span
                      key="play"
                      initial={{ opacity: 0, scale: 0.55, rotate: 15 }}
                      animate={{ opacity: 1, scale: 1, rotate: 0 }}
                      exit={{ opacity: 0, scale: 0.55, rotate: -15 }}
                      transition={{ type: 'spring', stiffness: 520, damping: 26 }}
                      className="flex items-center justify-center"
                    >
                      <Play className="ml-0.5 h-4 w-4 fill-current" />
                    </motion.span>
                  )}
                </AnimatePresence>
              </motion.button>

              <motion.button
                whileTap={{ scale: 0.86 }}
                type="button"
                onClick={onNext}
                className="flex h-9 w-9 items-center justify-center rounded-full text-slate-700 transition-colors hover:bg-slate-900/6 dark:text-slate-300 dark:hover:bg-white/10"
                aria-label="Next track"
              >
                <SkipForward className="h-4 w-4 fill-current" />
              </motion.button>
            </div>

            <div className="flex w-full items-center gap-2.5">
              <span className="w-9 text-right text-[11px] font-medium tabular-nums text-slate-500 dark:text-slate-400">
                {formatTime(currentTime)}
              </span>
              <div className="relative flex h-5 flex-1 items-center">
                <div className="pointer-events-none h-[4px] w-full overflow-hidden rounded-full bg-slate-900/12 dark:bg-white/16">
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
                  aria-label="Seek track position"
                  className="liquid-range absolute inset-0 my-auto h-5 w-full"
                />
              </div>
              <span className="w-9 text-[11px] font-medium tabular-nums text-slate-500 dark:text-slate-400">
                {formatTime(safeDuration)}
              </span>
            </div>
          </div>

          {/* Right: Quick controls */}
          <div className="flex shrink-0 items-center gap-1 md:w-[30%] md:justify-end">
            <motion.button
              whileTap={{ scale: 0.84 }}
              type="button"
              onClick={onToggleLike}
              className="flex h-9 w-9 items-center justify-center rounded-full text-slate-700 transition-colors hover:bg-slate-900/6 dark:text-slate-300 dark:hover:bg-white/10"
              aria-label={isLiked ? `Remove ${track.title} from liked songs` : `Like ${track.title}`}
            >
              <Heart
                className={`h-[18px] w-[18px] transition-transform ${
                  isLiked ? 'scale-110 fill-rose-600 text-rose-600 dark:fill-rose-400 dark:text-rose-400' : ''
                }`}
              />
            </motion.button>

            {/* Open inline video player inside Now Playing */}
            <motion.button
              whileTap={{ scale: 0.86 }}
              type="button"
              onClick={onToggleVideo}
              className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors md:h-9 md:w-9 ${
                showVideo
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                  : 'text-slate-700 hover:bg-slate-900/6 dark:text-slate-300 dark:hover:bg-white/10'
              }`}
              aria-label="Open video player"
            >
              <Tv2 className="h-[17px] w-[17px]" />
            </motion.button>

            {/* Mobile Liquid-Glass Play/Pause with circular SVG progress ring */}
            <div className="relative flex h-11 w-11 items-center justify-center md:hidden">
              <svg
                className="pointer-events-none absolute inset-0 h-11 w-11 -rotate-90"
                viewBox="0 0 44 44"
                aria-hidden="true"
              >
                <circle
                  cx="22"
                  cy="22"
                  r={ringRadius}
                  fill="none"
                  strokeWidth="2.2"
                  className="stroke-slate-900/12 dark:stroke-white/15"
                />
                <circle
                  cx="22"
                  cy="22"
                  r={ringRadius}
                  fill="none"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  className="stroke-slate-900 transition-[stroke-dashoffset] duration-200 dark:stroke-white"
                />
              </svg>
              <motion.button
                whileTap={{ scale: 0.86 }}
                transition={{ type: 'spring', stiffness: 520, damping: 22 }}
                type="button"
                onClick={onTogglePlay}
                className="relative z-10 flex h-9 w-9 items-center justify-center rounded-full bg-slate-900 text-white shadow-sm dark:bg-white dark:text-slate-950"
                aria-label={isPlaying ? 'Pause' : 'Play'}
              >
                <AnimatePresence mode="wait" initial={false}>
                  {isBuffering ? (
                    <motion.span
                      key="m-buf"
                      initial={{ opacity: 0, scale: 0.5 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.5 }}
                      className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"
                    />
                  ) : isPlaying ? (
                    <motion.span
                      key="m-pause"
                      initial={{ opacity: 0, scale: 0.5, rotate: -18 }}
                      animate={{ opacity: 1, scale: 1, rotate: 0 }}
                      exit={{ opacity: 0, scale: 0.5, rotate: 18 }}
                      transition={{ type: 'spring', stiffness: 540, damping: 25 }}
                      className="flex items-center justify-center"
                    >
                      <Pause className="h-[15px] w-[15px] fill-current" />
                    </motion.span>
                  ) : (
                    <motion.span
                      key="m-play"
                      initial={{ opacity: 0, scale: 0.5, rotate: 18 }}
                      animate={{ opacity: 1, scale: 1, rotate: 0 }}
                      exit={{ opacity: 0, scale: 0.5, rotate: -18 }}
                      transition={{ type: 'spring', stiffness: 540, damping: 25 }}
                      className="flex items-center justify-center"
                    >
                      <Play className="ml-0.5 h-[15px] w-[15px] fill-current" />
                    </motion.span>
                  )}
                </AnimatePresence>
              </motion.button>
            </div>

            <motion.button
              whileTap={{ scale: 0.86 }}
              type="button"
              onClick={onNext}
              className="flex h-10 w-10 items-center justify-center rounded-full text-slate-700 hover:bg-slate-900/6 dark:text-slate-300 dark:hover:bg-white/10 md:hidden"
              aria-label="Next track"
            >
              <SkipForward className="h-[18px] w-[18px] fill-current" />
            </motion.button>

            {onOpenMenu && (
              <motion.button
                whileTap={{ scale: 0.86 }}
                type="button"
                onClick={onOpenMenu}
                className="hidden h-9 w-9 items-center justify-center rounded-full text-slate-700 transition-colors hover:bg-slate-900/6 dark:text-slate-300 dark:hover:bg-white/10 md:flex"
                aria-label={`More options for ${track.title}`}
              >
                <MoreVertical className="h-4 w-4" />
              </motion.button>
            )}

            <motion.button
              whileTap={{ scale: 0.88 }}
              type="button"
              onClick={onOpenQueue}
              className="hidden h-9 w-9 items-center justify-center rounded-full text-slate-700 transition-colors hover:bg-slate-900/6 dark:text-slate-300 dark:hover:bg-white/10 md:flex"
              aria-label="Open queue and lyrics"
            >
              <ListMusic className="h-4 w-4" />
            </motion.button>

            <div className="hidden items-center gap-1.5 pl-1 lg:flex">
              <button
                type="button"
                onClick={onToggleMute}
                className="flex h-8 w-8 items-center justify-center rounded-full text-slate-700 hover:bg-slate-900/6 dark:text-slate-300 dark:hover:bg-white/10"
                aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              >
                {muted || volume <= 0.01 ? (
                  <VolumeX className="h-4 w-4" />
                ) : (
                  <Volume2 className="h-4 w-4" />
                )}
              </button>
              <div className="relative flex h-5 w-20 items-center">
                <div className="pointer-events-none h-[4px] w-full overflow-hidden rounded-full bg-slate-900/12 dark:bg-white/16">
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
        </div>
      </LiquidSurface>
    </motion.div>
  );
}
