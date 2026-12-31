import { motion } from 'framer-motion';
import { Play, Heart, Shuffle, MoreVertical } from 'lucide-react';
import type { MusicTrack } from '../types/music';
import { SmartArtwork } from './SmartArtwork';
import { LiquidSurface } from './LiquidSurface';

interface QuickPicksSectionProps {
  tracks: MusicTrack[];
  currentTrackId: string | null;
  isPlaying: boolean;
  likedIds: Set<string>;
  onPlayTrack: (track: MusicTrack, queue: MusicTrack[]) => void;
  onToggleLike: (track: MusicTrack) => void;
  onOpenMenu?: (track: MusicTrack) => void;
  onPlayAll: () => void;
  onShufflePlay: () => void;
}

/**
 * YouTube Music-inspired "Quick picks" homepage shelf crafted in tactile
 * liquid glass: 3-row horizontal snap columns with water ripples & HD covers.
 */
export function QuickPicksSection({
  tracks,
  currentTrackId,
  isPlaying,
  likedIds,
  onPlayTrack,
  onToggleLike,
  onOpenMenu,
  onPlayAll,
  onShufflePlay,
}: QuickPicksSectionProps) {
  if (!tracks || tracks.length === 0) return null;

  const limited = tracks.slice(0, 12);
  const columns: MusicTrack[][] = [];
  for (let i = 0; i < limited.length; i += 3) {
    columns.push(limited.slice(i, i + 3));
  }

  return (
    <section aria-label="Quick picks">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[12px] font-medium text-slate-500 dark:text-slate-400">
            Start listening
          </p>
          <h2 className="font-display text-xl font-semibold tracking-tight text-slate-900 dark:text-white md:text-2xl">
            Quick picks
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <motion.button
            whileTap={{ scale: 0.93 }}
            type="button"
            onClick={onShufflePlay}
            className="liquid-glass-subtle inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium text-slate-800 whitespace-nowrap shrink-0 transition-colors hover:bg-white/60 dark:text-slate-100 dark:hover:bg-white/10"
            aria-label="Shuffle quick picks"
          >
            <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
            Shuffle
          </motion.button>
          <motion.button
            whileTap={{ scale: 0.93 }}
            type="button"
            onClick={onPlayAll}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-slate-900 px-4 text-[13px] font-medium text-white whitespace-nowrap shrink-0 transition-transform hover:scale-[1.02] dark:bg-white dark:text-slate-950"
          >
            <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            Play all
          </motion.button>
        </div>
      </div>

      {/* Horizontal snap columns of liquid-touch quick pick cards */}
      <div className="clean-scroll -mx-4 flex snap-x snap-mandatory gap-3.5 overflow-x-auto px-4 pb-3 md:mx-0 md:px-0">
        {columns.map((col, colIdx) => (
          <div
            key={colIdx}
            className="flex w-[86vw] max-w-[360px] shrink-0 snap-start flex-col gap-2.5 sm:w-[340px]"
          >
            {col.map((track) => {
              const isCurrent = currentTrackId === track.id;
              const isLiked = likedIds.has(track.id);
              return (
                <motion.div
                  key={track.id}
                  whileTap={{ scale: 0.975 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 26 }}
                  className="group"
                >
                  <LiquidSurface
                    className={`flex items-center gap-3 rounded-[20px] p-2 transition-transform duration-200 hover:-translate-y-[1px] ${
                      isCurrent ? 'liquid-glass-strong' : 'liquid-glass'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onPlayTrack(track, limited)}
                      className="relative z-10 flex min-w-0 flex-1 items-center gap-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 dark:focus-visible:outline-white"
                      aria-label={`Play quick pick ${track.title} by ${track.artist}`}
                    >
                      <div className="relative h-14 w-14 shrink-0">
                        <SmartArtwork
                          src={track.thumbnail}
                          fallbackSrc={track.thumbnailFallback}
                          seed={track.id}
                          alt={track.title}
                          rounded="rounded-[14px]"
                          className="h-14 w-14 shadow-sm"
                        />
                        <div
                          className={`absolute inset-0 flex items-center justify-center rounded-[14px] bg-slate-950/38 text-white transition-opacity duration-150 ${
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
                        <div className="truncate font-display text-[15px] font-semibold tracking-tight text-slate-900 dark:text-white">
                          {track.title}
                        </div>
                        <div className="mt-0.5 truncate text-[12.5px] text-slate-600 dark:text-slate-400">
                          {track.artist}
                          {track.duration ? ` · ${track.duration}` : ''}
                        </div>
                      </div>
                    </button>

                    <div className="relative z-10 flex shrink-0 items-center">
                      <motion.button
                        whileTap={{ scale: 0.82 }}
                        type="button"
                        onClick={() => onToggleLike(track)}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-900/6 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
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
                          whileTap={{ scale: 0.82 }}
                          type="button"
                          onClick={() => onOpenMenu(track)}
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-900/6 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
                          aria-label={`More options for ${track.title}`}
                        >
                          <MoreVertical className="h-4 w-4" />
                        </motion.button>
                      )}
                    </div>
                  </LiquidSurface>
                </motion.div>
              );
            })}
          </div>
        ))}
      </div>
    </section>
  );
}
