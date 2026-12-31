import { motion } from 'framer-motion';
import { Heart, Play, Plus, MoreVertical } from 'lucide-react';
import type { MusicTrack } from '../types/music';
import { SmartArtwork } from './SmartArtwork';
import { LiquidSurface } from './LiquidSurface';

interface TrackRowProps {
  track: MusicTrack;
  isCurrent: boolean;
  isPlaying: boolean;
  isLiked: boolean;
  index?: number;
  onPlay: () => void;
  onToggleLike: () => void;
  onAddToPlaylist: () => void;
  onOpenMenu?: () => void;
}

export function TrackRow({
  track,
  isCurrent,
  isPlaying,
  isLiked,
  index,
  onPlay,
  onToggleLike,
  onAddToPlaylist,
  onOpenMenu,
}: TrackRowProps) {
  return (
    <motion.div
      whileTap={{ scale: 0.992 }}
      transition={{ duration: 0.14 }}
      className="group"
    >
      <LiquidSurface
        className={`flex items-center gap-3 rounded-2xl px-2.5 py-2 transition-colors ${
          isCurrent
            ? 'liquid-glass'
            : 'hover:bg-white/45 dark:hover:bg-white/[0.06]'
        }`}
      >
        <button
          type="button"
          onClick={onPlay}
          className="relative z-10 flex min-w-0 flex-1 items-center gap-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 dark:focus-visible:outline-white"
          aria-label={`Play ${track.title} by ${track.artist}`}
        >
          {typeof index === 'number' && (
            <span className="hidden w-5 shrink-0 text-center text-[12px] font-medium tabular-nums text-slate-400 sm:block">
              {index + 1}
            </span>
          )}
          <div className="relative h-12 w-12 shrink-0">
            <SmartArtwork
              src={track.thumbnail}
              fallbackSrc={track.thumbnailFallback}
              seed={track.id}
              alt={track.title}
              rounded="rounded-xl"
              className="h-12 w-12"
            />
            <div
              className={`absolute inset-0 flex items-center justify-center rounded-xl bg-slate-950/40 text-white transition-opacity duration-150 ${
                isCurrent ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
              }`}
              aria-hidden="true"
            >
              {isCurrent && isPlaying ? (
                <div className="flex h-4 items-end gap-[2.5px]">
                  <span className="eq-bar h-3 w-[2.5px] rounded-full bg-white" />
                  <span
                    className="eq-bar h-4 w-[2.5px] rounded-full bg-white"
                    style={{ animationDelay: '180ms' }}
                  />
                  <span
                    className="eq-bar h-2.5 w-[2.5px] rounded-full bg-white"
                    style={{ animationDelay: '360ms' }}
                  />
                </div>
              ) : (
                <Play className="ml-0.5 h-4 w-4 fill-current" />
              )}
            </div>
          </div>

          <div className="min-w-0 flex-1">
            <div className="truncate font-display text-[15px] font-medium tracking-tight text-slate-900 dark:text-slate-100">
              {track.title}
            </div>
            <div className="mt-0.5 flex items-center gap-1.5 truncate text-[13px] text-slate-600 dark:text-slate-400">
              <span className="truncate">{track.artist}</span>
              {track.album && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="hidden truncate sm:inline">{track.album}</span>
                </>
              )}
              {track.explicit && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-slate-500 dark:text-slate-400">E</span>
                </>
              )}
            </div>
          </div>
        </button>

        <div className="relative z-10 flex shrink-0 items-center gap-1">
          <span className="hidden pr-1 text-[12px] font-medium tabular-nums text-slate-500 dark:text-slate-400 sm:inline">
            {track.duration || ''}
          </span>
          <motion.button
            whileTap={{ scale: 0.84 }}
            type="button"
            onClick={onAddToPlaylist}
            className="flex h-10 w-10 items-center justify-center rounded-full text-slate-500 opacity-100 transition-colors hover:bg-slate-900/6 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100"
            aria-label={`Add ${track.title} to playlist`}
          >
            <Plus className="h-4 w-4" />
          </motion.button>
          <motion.button
            whileTap={{ scale: 0.84 }}
            type="button"
            onClick={onToggleLike}
            className="flex h-10 w-10 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-900/6 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
            aria-label={isLiked ? `Unlike ${track.title}` : `Like ${track.title}`}
          >
            <Heart
              className={`h-4 w-4 ${
                isLiked ? 'fill-rose-600 text-rose-600 dark:fill-rose-400 dark:text-rose-400' : ''
              }`}
            />
          </motion.button>
          {onOpenMenu && (
            <motion.button
              whileTap={{ scale: 0.84 }}
              type="button"
              onClick={onOpenMenu}
              className="flex h-10 w-10 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-900/6 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
              aria-label={`More options for ${track.title}`}
            >
              <MoreVertical className="h-4 w-4" />
            </motion.button>
          )}
        </div>
      </LiquidSurface>
    </motion.div>
  );
}
