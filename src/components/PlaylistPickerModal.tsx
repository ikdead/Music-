import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Plus, Check } from 'lucide-react';
import type { MusicTrack, UserPlaylist } from '../types/music';

interface PlaylistPickerModalProps {
  track: MusicTrack | null;
  playlists: UserPlaylist[];
  onClose: () => void;
  onAddTrack: (playlistId: string, track: MusicTrack) => void;
  onCreatePlaylist: (name: string, initialTrack: MusicTrack) => void;
}

export function PlaylistPickerModal({
  track,
  playlists,
  onClose,
  onAddTrack,
  onCreatePlaylist,
}: PlaylistPickerModalProps) {
  const [name, setName] = useState('');

  useEffect(() => {
    setName('');
  }, [track]);

  useEffect(() => {
    if (!track) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [track, onClose]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || !track) return;
    onCreatePlaylist(trimmed, track);
    setName('');
    onClose();
  };

  return (
    <AnimatePresence>
      {track && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/35 p-4 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            initial={{ scale: 0.94, opacity: 0, y: 16 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.94, opacity: 0, y: 12 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="liquid-glass-strong w-full max-w-sm rounded-[26px] p-5"
            role="dialog"
            aria-modal="true"
            aria-label="Add to playlist"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  Add to playlist
                </h3>
                <p className="mt-0.5 truncate text-[13px] text-slate-600 dark:text-slate-400">
                  {track.title}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="flex h-9 w-9 items-center justify-center rounded-full text-slate-600 hover:bg-slate-900/6 dark:text-slate-300 dark:hover:bg-white/10"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 flex gap-2">
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="New playlist name"
                maxLength={60}
                className="liquid-glass-subtle min-w-0 flex-1 rounded-xl px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-900/20 dark:text-white dark:placeholder:text-slate-400 dark:focus:ring-white/25"
              />
              <motion.button
                whileTap={{ scale: 0.94 }}
                type="submit"
                disabled={!name.trim()}
                className="inline-flex h-10 shrink-0 items-center gap-1 rounded-xl bg-slate-900 px-3.5 text-[13px] font-medium text-white disabled:opacity-40 dark:bg-white dark:text-slate-950"
              >
                <Plus className="h-4 w-4" />
                Create
              </motion.button>
            </form>

            <div className="mt-4 max-h-56 space-y-1 overflow-y-auto">
              {playlists.length === 0 ? (
                <p className="py-4 text-center text-[13px] text-slate-500 dark:text-slate-400">
                  Create your first playlist above.
                </p>
              ) : (
                playlists.map((pl) => {
                  const exists = pl.tracks.some((t) => t.id === track.id);
                  return (
                    <button
                      key={pl.id}
                      type="button"
                      onClick={() => {
                        if (!exists) onAddTrack(pl.id, track);
                        onClose();
                      }}
                      className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm transition-colors hover:bg-slate-900/6 dark:hover:bg-white/10"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-medium text-slate-900 dark:text-white">{pl.name}</div>
                        <div className="text-[12px] text-slate-500 dark:text-slate-400">
                          {pl.tracks.length} {pl.tracks.length === 1 ? 'track' : 'tracks'}
                        </div>
                      </div>
                      {exists && <Check className="h-4 w-4 shrink-0 text-slate-700 dark:text-slate-200" />}
                    </button>
                  );
                })
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
