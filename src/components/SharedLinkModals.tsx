import { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Play, Plus, Clock, Disc3, Heart, User } from 'lucide-react';
import type { MusicTrack, SharedInsightPayload, UserPlaylist } from '../types/music';
import { SmartArtwork } from './SmartArtwork';

interface SharedPlaylistModalProps {
  playlist: UserPlaylist | null;
  onClose: () => void;
  onSaveToLibrary: (playlist: UserPlaylist) => void;
  onPlayNow: (track: MusicTrack, queue: MusicTrack[]) => void;
}

export function SharedPlaylistModal({
  playlist,
  onClose,
  onSaveToLibrary,
  onPlayNow,
}: SharedPlaylistModalProps) {
  useEffect(() => {
    if (!playlist) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [playlist, onClose]);

  return (
    <AnimatePresence>
      {playlist && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[75] flex items-end justify-center bg-slate-950/42 p-3 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ y: 36, opacity: 0, scale: 0.96 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 24, opacity: 0, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 360, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className="liquid-glass-strong flex max-h-[84vh] w-full max-w-md flex-col overflow-hidden rounded-[28px] p-5"
            role="dialog"
            aria-modal="true"
            aria-label={`Shared playlist ${playlist.name}`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[12px] font-medium text-slate-500 dark:text-slate-400">
                  Shared Lyra playlist
                </p>
                <h3 className="truncate font-display text-xl font-semibold text-slate-900 dark:text-white">
                  {playlist.name}
                </h3>
                <p className="text-[12.5px] text-slate-600 dark:text-slate-400 tabular-nums">
                  {playlist.tracks.length} {playlist.tracks.length === 1 ? 'track' : 'tracks'}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-600 hover:bg-slate-900/6 dark:text-slate-300 dark:hover:bg-white/10"
                aria-label="Close shared playlist"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => {
                  onSaveToLibrary(playlist);
                  onClose();
                }}
                className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-slate-900 text-[13.5px] font-medium text-white dark:bg-white dark:text-slate-950"
              >
                <Plus className="h-4 w-4" />
                Add to Library
              </button>
              {playlist.tracks[0] && (
                <button
                  type="button"
                  onClick={() => {
                    onPlayNow(playlist.tracks[0], playlist.tracks);
                    onClose();
                  }}
                  className="liquid-glass-subtle inline-flex h-11 items-center justify-center gap-2 rounded-xl px-4 text-[13.5px] font-medium text-slate-900 dark:text-white"
                >
                  <Play className="h-4 w-4 fill-current" />
                  Play
                </button>
              )}
            </div>

            <div className="clean-scroll mt-4 flex-1 space-y-1 overflow-y-auto pr-1">
              {playlist.tracks.map((track) => (
                <button
                  key={track.id}
                  type="button"
                  onClick={() => {
                    onPlayNow(track, playlist.tracks);
                    onClose();
                  }}
                  className="flex w-full items-center gap-3 rounded-xl p-2 text-left transition-colors hover:bg-slate-900/5 dark:hover:bg-white/8"
                >
                  <SmartArtwork
                    src={track.thumbnail}
                    fallbackSrc={track.thumbnailFallback}
                    seed={track.id}
                    alt={track.title}
                    rounded="rounded-lg"
                    className="h-10 w-10 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13.5px] font-medium text-slate-900 dark:text-white">
                      {track.title}
                    </div>
                    <div className="truncate text-[12px] text-slate-500 dark:text-slate-400">
                      {track.artist}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

interface SharedInsightModalProps {
  insight: SharedInsightPayload | null;
  onClose: () => void;
}

export function SharedInsightModal({ insight, onClose }: SharedInsightModalProps) {
  useEffect(() => {
    if (!insight) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [insight, onClose]);

  return (
    <AnimatePresence>
      {insight && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[75] flex items-end justify-center bg-slate-950/42 p-3 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ y: 36, opacity: 0, scale: 0.96 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 24, opacity: 0, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 360, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className="liquid-glass-strong w-full max-w-md rounded-[28px] p-5"
            role="dialog"
            aria-modal="true"
            aria-label="Shared listening insight"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[12px] font-medium text-slate-500 dark:text-slate-400">
                  Shared Lyra insight
                </p>
                <h3 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                  Listening snapshot
                </h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-600 hover:bg-slate-900/6 dark:text-slate-300 dark:hover:bg-white/10"
                aria-label="Close shared insight"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2.5">
              <div className="liquid-glass-subtle rounded-2xl p-3">
                <Clock className="h-4 w-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                <div className="mt-2 font-display text-xl font-semibold tabular-nums text-slate-900 dark:text-white">
                  {insight.totalMinutes}
                </div>
                <div className="text-[11.5px] text-slate-500 dark:text-slate-400">Minutes</div>
              </div>
              <div className="liquid-glass-subtle rounded-2xl p-3">
                <Disc3 className="h-4 w-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                <div className="mt-2 font-display text-xl font-semibold tabular-nums text-slate-900 dark:text-white">
                  {insight.totalPlays}
                </div>
                <div className="text-[11.5px] text-slate-500 dark:text-slate-400">Plays</div>
              </div>
              <div className="liquid-glass-subtle rounded-2xl p-3">
                <Heart className="h-4 w-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                <div className="mt-2 font-display text-xl font-semibold tabular-nums text-slate-900 dark:text-white">
                  {insight.likedCount}
                </div>
                <div className="text-[11.5px] text-slate-500 dark:text-slate-400">Liked</div>
              </div>
            </div>

            {insight.topArtists.length > 0 && (
              <div className="mt-4 border-t border-slate-900/8 pt-4 dark:border-white/10">
                <div className="mb-2 flex items-center gap-1.5 text-[12.5px] font-medium text-slate-600 dark:text-slate-400">
                  <User className="h-3.5 w-3.5" aria-hidden="true" />
                  Top artists · Peak {insight.peakLabel}
                </div>
                <div className="space-y-1.5">
                  {insight.topArtists.slice(0, 4).map((artist, i) => (
                    <div key={artist.name} className="flex items-center justify-between text-[13.5px]">
                      <span className="truncate text-slate-900 dark:text-white">
                        {i + 1}. {artist.name}
                      </span>
                      <span className="shrink-0 pl-2 text-[12px] tabular-nums text-slate-500 dark:text-slate-400">
                        {artist.count} plays
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
