import { motion } from 'framer-motion';
import { Play, Heart, Shuffle } from 'lucide-react';
import type { MusicTrack } from '../types/music';
import { SmartArtwork } from './SmartArtwork';
import { LiquidSurface } from './LiquidSurface';

interface MusicCardShelfProps {
  eyebrow: string;
  title: string;
  tracks: MusicTrack[];
  currentTrackId: string | null;
  isPlaying: boolean;
  likedIds: Set<string>;
  onPlayTrack: (track: MusicTrack, queue: MusicTrack[]) => void;
  onToggleLike: (track: MusicTrack) => void;
  onPlayAll: () => void;
  onShufflePlay: () => void;
}

/**
 * Horizontal liquid-glass HD artwork card shelf with floating play states,
 * spring touch feedback, and quick shuffle/play-all controls.
 */
export function MusicCardShelf({
  eyebrow,
  title,
  tracks,
  currentTrackId,
  isPlaying,
  likedIds,
  onPlayTrack,
  onToggleLike,
  onPlayAll,
  onShufflePlay,
}: MusicCardShelfProps) {
  if (!tracks || tracks.length === 0) return null;

  const list = tracks.slice(0, 12);

  return (
    <section aria-label={title}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[12px] font-medium text-slate-500 dark:text-slate-400">
            {eyebrow}
          </p>
          <h2 className="font-display text-xl font-semibold tracking-tight text-slate-900 dark:text-white md:text-2xl">
            {title}
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <motion.button
            whileTap={{ scale: 0.93 }}
            type="button"
            onClick={onShufflePlay}
            className="liquid-glass-subtle inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium text-slate-800 whitespace-nowrap shrink-0 transition-colors hover:bg-white/60 dark:text-slate-100 dark:hover:bg-white/10"
            aria-label={`Shuffle ${title}`}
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

      <div className="clean-scroll -mx-4 flex snap-x snap-mandatory gap-3.5 overflow-x-auto px-4 pb-3 md:mx-0 md:px-0">
        {list.map((track) => {
          const isCurrent = currentTrackId === track.id;
          const isLiked = likedIds.has(track.id);

          return (
            <div
              key={track.id}
              className="group w-[168px] shrink-0 snap-start sm:w-[190px]"
            >
              <motion.div
                whileTap={{ scale: 0.96 }}
                transition={{ type: 'spring', stiffness: 420, damping: 26 }}
              >
                <LiquidSurface
                  className={`rounded-[22px] p-2 transition-transform duration-300 ease-out group-hover:-translate-y-1 ${
                    isCurrent ? 'liquid-glass-strong' : 'liquid-glass'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onPlayTrack(track, list)}
                    className="relative z-10 block w-full overflow-hidden rounded-[16px] text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 dark:focus-visible:outline-white"
                    aria-label={`Play ${track.title} by ${track.artist}`}
                  >
                    <SmartArtwork
                      src={track.thumbnailHd || track.thumbnail}
                      fallbackSrc={track.thumbnailFallback}
                      seed={track.id}
                      alt={track.title}
                      rounded="rounded-[16px]"
                      className="aspect-square w-full"
                    />
                    <div
                      className={`absolute inset-0 flex items-center justify-center rounded-[16px] bg-slate-950/28 transition-opacity duration-200 ${
                        isCurrent ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                      }`}
                      aria-hidden="true"
                    >
                      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white/92 text-slate-950 shadow-md">
                        {isCurrent && isPlaying ? (
                          <span className="flex h-4 items-end gap-[2.5px]">
                            <span className="eq-bar h-3 w-[2.5px] rounded-full bg-slate-950" />
                            <span
                              className="eq-bar h-4 w-[2.5px] rounded-full bg-slate-950"
                              style={{ animationDelay: '180ms' }}
                            />
                            <span
                              className="eq-bar h-2.5 w-[2.5px] rounded-full bg-slate-950"
                              style={{ animationDelay: '360ms' }}
                            />
                          </span>
                        ) : (
                          <Play className="ml-0.5 h-4 w-4 fill-current" />
                        )}
                      </span>
                    </div>
                  </button>
                </LiquidSurface>
              </motion.div>

              <div className="mt-2.5 flex items-start justify-between gap-1.5 px-1">
                <button
                  type="button"
                  onClick={() => onPlayTrack(track, list)}
                  className="min-w-0 flex-1 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 dark:focus-visible:outline-white"
                >
                  <div className="truncate font-display text-[14px] font-semibold text-slate-900 dark:text-white">
                    {track.title}
                  </div>
                  <div className="truncate text-[12.5px] text-slate-600 dark:text-slate-400">
                    {track.artist}
                    {track.duration ? ` · ${track.duration}` : ''}
                  </div>
                </button>
                <motion.button
                  whileTap={{ scale: 0.8 }}
                  type="button"
                  onClick={() => onToggleLike(track)}
                  className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-900/6 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
                  aria-label={isLiked ? `Unlike ${track.title}` : `Like ${track.title}`}
                >
                  <Heart
                    className={`h-3.5 w-3.5 ${
                      isLiked ? 'fill-rose-600 text-rose-600 dark:fill-rose-400 dark:text-rose-400' : ''
                    }`}
                  />
                </motion.button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
