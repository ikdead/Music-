import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Play } from 'lucide-react';
import type { AlbumDetailData, MusicAlbum, MusicTrack } from '../types/music';
import { SmartArtwork } from './SmartArtwork';
import { TrackRow } from './TrackRow';

interface AlbumModalProps {
  album: MusicAlbum | null;
  currentTrackId: string | null;
  isPlaying: boolean;
  likedIds: Set<string>;
  onClose: () => void;
  onPlayTrack: (track: MusicTrack, queue: MusicTrack[]) => void;
  onToggleLike: (track: MusicTrack) => void;
  onAddToPlaylist: (track: MusicTrack) => void;
}

export function AlbumModal({
  album,
  currentTrackId,
  isPlaying,
  likedIds,
  onClose,
  onPlayTrack,
  onToggleLike,
  onAddToPlaylist,
}: AlbumModalProps) {
  const [detail, setDetail] = useState<AlbumDetailData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!album) {
      setDetail(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);

    fetch(`/api/ytmusic/album/${encodeURIComponent(album.id)}`)
      .then(async (res) => {
        if (!res.ok) throw new Error('Could not load album');
        return res.json();
      })
      .then((data: AlbumDetailData) => {
        if (!cancelled) setDetail(data);
      })
      .catch(() => {
        if (!cancelled) setError('Unable to load album tracks right now.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [album]);

  useEffect(() => {
    if (!album) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [album, onClose]);

  return (
    <AnimatePresence>
      {album && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/35 p-0 backdrop-blur-sm sm:items-center sm:p-6"
          onClick={onClose}
        >
          <motion.div
            initial={{ y: 40, opacity: 0, scale: 0.97 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 30, opacity: 0, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 320, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className="liquid-glass-strong flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-[28px] sm:rounded-[28px]"
            role="dialog"
            aria-modal="true"
            aria-label={album.title}
          >
            <div className="flex items-start gap-4 border-b border-slate-900/8 p-5 dark:border-white/10 sm:gap-5 sm:p-6">
              <SmartArtwork
                src={detail?.thumbnailHd || album.thumbnailHd || album.thumbnail}
                fallbackSrc={album.thumbnailFallback}
                seed={album.id}
                alt={album.title}
                loading="eager"
                rounded="rounded-2xl"
                className="h-24 w-24 shrink-0 shadow-md sm:h-32 sm:w-32"
              />
              <div className="min-w-0 flex-1 pt-1">
                <h3 className="font-display text-xl font-semibold leading-tight text-slate-900 dark:text-white sm:text-2xl">
                  {detail?.title || album.title}
                </h3>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                  {detail?.artist || album.artist}
                  {(detail?.year || album.year) ? ` · ${detail?.year || album.year}` : ''}
                  {detail?.trackCount ? ` · ${detail.trackCount}` : ''}
                </p>

                {detail && detail.tracks.length > 0 && (
                  <motion.button
                    whileTap={{ scale: 0.95 }}
                    type="button"
                    onClick={() => onPlayTrack(detail.tracks[0], detail.tracks)}
                    className="mt-4 inline-flex items-center gap-2 rounded-full bg-slate-900 px-5 py-2 text-[13px] font-medium text-white whitespace-nowrap shrink-0 dark:bg-white dark:text-slate-950"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    Play Album
                  </motion.button>
                )}
              </div>

              <button
                type="button"
                onClick={onClose}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-600 hover:bg-slate-900/6 dark:text-slate-300 dark:hover:bg-white/10"
                aria-label="Close album"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="clean-scroll flex-1 overflow-y-auto p-3 sm:p-4">
              {loading ? (
                <div className="space-y-2 p-2">
                  {[0, 1, 2, 3, 4].map((i) => (
                    <div key={i} className="h-14 animate-pulse rounded-2xl bg-slate-900/6 dark:bg-white/8" />
                  ))}
                </div>
              ) : error ? (
                <div className="p-8 text-center text-sm text-slate-600 dark:text-slate-400">{error}</div>
              ) : detail && detail.tracks.length > 0 ? (
                <div className="space-y-0.5">
                  {detail.tracks.map((t, idx) => (
                    <TrackRow
                      key={t.id}
                      track={t}
                      index={idx}
                      isCurrent={t.id === currentTrackId}
                      isPlaying={isPlaying}
                      isLiked={likedIds.has(t.id)}
                      onPlay={() => onPlayTrack(t, detail.tracks)}
                      onToggleLike={() => onToggleLike(t)}
                      onAddToPlaylist={() => onAddToPlaylist(t)}
                    />
                  ))}
                </div>
              ) : (
                <div className="p-8 text-center text-sm text-slate-500">No playable tracks found.</div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
