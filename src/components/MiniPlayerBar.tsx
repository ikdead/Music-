import { motion } from 'framer-motion';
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
}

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
}: MiniPlayerBarProps) {
  const safeDuration = duration > 0 ? duration : track.durationSeconds || 0;
  const progressPct = safeDuration > 0 ? Math.min(100, (currentTime / safeDuration) * 100) : 0;

  return (
    <motion.div
      initial={{ y: 80, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: 80, opacity: 0 }}
      transition={{ type: 'spring', stiffness: 320, damping: 32 }}
      className="fixed bottom-[82px] left-3 right-3 z-40 mx-auto max-w-6xl md:bottom-5 md:left-6 md:right-6"
      role="region"
      aria-label="Music player"
    >
      <LiquidSurface className="liquid-glass-strong rounded-[22px] px-3 py-2 md:rounded-[26px] md:px-4 md:py-2.5">
        {/* Top ultra-thin liquid progress track on mobile */}
        <div className="pointer-events-none absolute inset-x-4 top-0 h-[2px] overflow-hidden rounded-full bg-slate-900/8 dark:bg-white/10 md:hidden">
          <div
            className="h-full bg-slate-900 transition-[width] duration-200 dark:bg-white"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="relative z-10 flex items-center justify-between gap-3">
          {/* Left: Track artwork & info */}
          <button
            type="button"
            onClick={onExpand}
            className="group flex min-w-0 flex-1 items-center gap-3 rounded-xl text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 dark:focus-visible:outline-white md:flex-initial md:w-[30%]"
            aria-label={`Expand now playing for ${track.title}`}
          >
            <SmartArtwork
              src={track.thumbnail}
              fallbackSrc={track.thumbnailFallback}
              seed={track.id}
              alt={track.title}
              rounded="rounded-xl"
              className="h-11 w-11 shrink-0 md:h-12 md:w-12"
            />
            <div className="min-w-0 flex-1">
              <div className="truncate font-display text-[14px] font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                {track.title}
              </div>
              <div className="truncate text-[12px] text-slate-600 dark:text-slate-400">
                {track.artist}
              </div>
            </div>
            <ChevronUp
              className="hidden h-4 w-4 shrink-0 text-slate-500 transition-transform duration-200 group-hover:-translate-y-0.5 dark:text-slate-400 md:block"
              aria-hidden="true"
            />
          </button>

          {/* Center: Transport & interactive liquid scrubber (desktop) */}
          <div className="hidden flex-1 flex-col items-center gap-1 md:flex md:max-w-lg">
            <div className="flex items-center gap-2">
              <motion.button
                whileTap={{ scale: 0.88 }}
                type="button"
                onClick={onPrev}
                className="flex h-9 w-9 items-center justify-center rounded-full text-slate-700 transition-colors hover:bg-slate-900/6 dark:text-slate-300 dark:hover:bg-white/10"
                aria-label="Previous track"
              >
                <SkipBack className="h-4 w-4 fill-current" />
              </motion.button>

              <motion.button
                whileTap={{ scale: 0.9 }}
                transition={{ type: 'spring', stiffness: 450, damping: 24 }}
                type="button"
                onClick={onTogglePlay}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-900 text-white shadow-sm transition-transform hover:scale-105 dark:bg-white dark:text-slate-950"
                aria-label={isPlaying ? 'Pause' : 'Play'}
              >
                {isBuffering ? (
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                ) : isPlaying ? (
                  <Pause className="h-4 w-4 fill-current" />
                ) : (
                  <Play className="ml-0.5 h-4 w-4 fill-current" />
                )}
              </motion.button>

              <motion.button
                whileTap={{ scale: 0.88 }}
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
              <div className="relative flex flex-1 items-center">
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
                  className="liquid-range absolute inset-0 h-5 w-full"
                />
              </div>
              <span className="w-9 text-[11px] font-medium tabular-nums text-slate-500 dark:text-slate-400">
                {formatTime(safeDuration)}
              </span>
            </div>
          </div>

          {/* Right: Quick controls */}
          <div className="flex shrink-0 items-center gap-0.5 md:w-[30%] md:justify-end md:gap-1">
            <motion.button
              whileTap={{ scale: 0.85 }}
              type="button"
              onClick={onToggleLike}
              className="flex h-10 w-10 items-center justify-center rounded-full text-slate-700 transition-colors hover:bg-slate-900/6 dark:text-slate-300 dark:hover:bg-white/10"
              aria-label={isLiked ? `Remove ${track.title} from liked songs` : `Like ${track.title}`}
            >
              <Heart
                className={`h-[18px] w-[18px] transition-transform ${
                  isLiked ? 'scale-110 fill-rose-600 text-rose-600 dark:fill-rose-400 dark:text-rose-400' : ''
                }`}
              />
            </motion.button>

            {/* Mobile play + next */}
            <motion.button
              whileTap={{ scale: 0.9 }}
              type="button"
              onClick={onTogglePlay}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-900 text-white dark:bg-white dark:text-slate-950 md:hidden"
              aria-label={isPlaying ? 'Pause' : 'Play'}
            >
              {isPlaying ? <Pause className="h-4 w-4 fill-current" /> : <Play className="ml-0.5 h-4 w-4 fill-current" />}
            </motion.button>
            <motion.button
              whileTap={{ scale: 0.88 }}
              type="button"
              onClick={onNext}
              className="flex h-10 w-10 items-center justify-center rounded-full text-slate-700 dark:text-slate-300 md:hidden"
              aria-label="Next track"
            >
              <SkipForward className="h-4 w-4 fill-current" />
            </motion.button>

            {/* Desktop utility icons */}
            <motion.button
              whileTap={{ scale: 0.88 }}
              type="button"
              onClick={onToggleVideo}
              className={`hidden h-9 w-9 items-center justify-center rounded-full transition-colors md:flex ${
                showVideo
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                  : 'text-slate-700 hover:bg-slate-900/6 dark:text-slate-300 dark:hover:bg-white/10'
              }`}
              aria-label={showVideo ? 'Hide video window' : 'Show video window'}
            >
              <Tv2 className="h-4 w-4" />
            </motion.button>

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
              <div className="relative flex w-20 items-center">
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
                  className="liquid-range absolute inset-0 h-5 w-full"
                />
              </div>
            </div>
          </div>
        </div>
      </LiquidSurface>
    </motion.div>
  );
}
