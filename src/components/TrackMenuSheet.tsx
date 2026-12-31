import { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  Heart,
  Plus,
  Download,
  Check,
  Sliders,
  Moon,
  Share2,
  Ban,
  ShieldCheck,
} from 'lucide-react';
import type { MusicTrack } from '../types/music';
import { SmartArtwork } from './SmartArtwork';

interface TrackMenuSheetProps {
  track: MusicTrack | null;
  isLiked: boolean;
  isSaved: boolean;
  isBlocked: boolean;
  onClose: () => void;
  onToggleLike: (track: MusicTrack) => void;
  onAddToPlaylist: (track: MusicTrack) => void;
  onToggleSaveLocal: (track: MusicTrack) => void;
  onOpenEffects: () => void;
  onOpenSleepTimer: () => void;
  onShareTrack: (track: MusicTrack) => void;
  onBlockTrack: (track: MusicTrack) => void;
  onUnblockTrack: (track: MusicTrack) => void;
}

/**
 * Unified 3-dot liquid-glass action sheet.
 * When opened for a blocked song, displays ONLY "Unblock song" per user specification.
 */
export function TrackMenuSheet({
  track,
  isLiked,
  isSaved,
  isBlocked,
  onClose,
  onToggleLike,
  onAddToPlaylist,
  onToggleSaveLocal,
  onOpenEffects,
  onOpenSleepTimer,
  onShareTrack,
  onBlockTrack,
  onUnblockTrack,
}: TrackMenuSheetProps) {
  useEffect(() => {
    if (!track) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [track, onClose]);

  return (
    <AnimatePresence>
      {track && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[72] flex items-end justify-center bg-slate-950/38 p-3 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ y: 40, opacity: 0, scale: 0.96 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 28, opacity: 0, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 380, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className="liquid-glass-strong w-full max-w-sm overflow-hidden rounded-[26px] p-4"
            role="dialog"
            aria-modal="true"
            aria-label={`Options for ${track.title}`}
          >
            {/* Header */}
            <div className="flex items-center gap-3 border-b border-slate-900/8 pb-3 dark:border-white/10">
              <SmartArtwork
                src={track.thumbnail}
                fallbackSrc={track.thumbnailFallback}
                seed={track.id}
                alt={track.title}
                rounded="rounded-xl"
                className="h-12 w-12 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div className="truncate font-display text-[15px] font-semibold text-slate-900 dark:text-white">
                  {track.title}
                </div>
                <div className="truncate text-[12.5px] text-slate-600 dark:text-slate-400">
                  {track.artist}
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-600 hover:bg-slate-900/6 dark:text-slate-300 dark:hover:bg-white/10"
                aria-label="Close menu"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Blocked songs show ONLY the Unblock option */}
            {isBlocked ? (
              <div className="mt-2 space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    onUnblockTrack(track);
                    onClose();
                  }}
                  className="flex h-12 w-full items-center gap-3 rounded-2xl px-3.5 text-left text-[14px] font-medium text-slate-900 transition-colors hover:bg-slate-900/6 dark:text-white dark:hover:bg-white/10"
                >
                  <ShieldCheck className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                  <span>Unblock song</span>
                </button>
              </div>
            ) : (
              <div className="mt-2 space-y-0.5">
                <button
                  type="button"
                  onClick={() => {
                    onToggleLike(track);
                    onClose();
                  }}
                  className="flex h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-[14px] font-medium text-slate-800 transition-colors hover:bg-slate-900/6 dark:text-slate-100 dark:hover:bg-white/10"
                >
                  <Heart
                    className={`h-[18px] w-[18px] shrink-0 ${
                      isLiked ? 'fill-rose-600 text-rose-600 dark:fill-rose-400 dark:text-rose-400' : ''
                    }`}
                    aria-hidden="true"
                  />
                  <span>{isLiked ? 'Remove from liked' : 'Like song'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onAddToPlaylist(track);
                  }}
                  className="flex h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-[14px] font-medium text-slate-800 transition-colors hover:bg-slate-900/6 dark:text-slate-100 dark:hover:bg-white/10"
                >
                  <Plus className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                  <span>Add to playlist</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onToggleSaveLocal(track);
                    onClose();
                  }}
                  className="flex h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-[14px] font-medium text-slate-800 transition-colors hover:bg-slate-900/6 dark:text-slate-100 dark:hover:bg-white/10"
                >
                  {isSaved ? (
                    <Check className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                  ) : (
                    <Download className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                  )}
                  <span>{isSaved ? 'Remove from LyraMusic saved' : 'Save to LyraMusic'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenEffects();
                  }}
                  className="flex h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-[14px] font-medium text-slate-800 transition-colors hover:bg-slate-900/6 dark:text-slate-100 dark:hover:bg-white/10"
                >
                  <Sliders className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                  <span>Audio effects (8D / 3D)</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenSleepTimer();
                  }}
                  className="flex h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-[14px] font-medium text-slate-800 transition-colors hover:bg-slate-900/6 dark:text-slate-100 dark:hover:bg-white/10"
                >
                  <Moon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                  <span>Sleep timer</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onShareTrack(track);
                    onClose();
                  }}
                  className="flex h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-[14px] font-medium text-slate-800 transition-colors hover:bg-slate-900/6 dark:text-slate-100 dark:hover:bg-white/10"
                >
                  <Share2 className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                  <span>Share song</span>
                </button>

                <div className="my-1 border-t border-slate-900/8 dark:border-white/10" />

                <button
                  type="button"
                  onClick={() => {
                    onBlockTrack(track);
                    onClose();
                  }}
                  className="flex h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-[14px] font-medium text-rose-700 transition-colors hover:bg-rose-600/8 dark:text-rose-400 dark:hover:bg-rose-500/12"
                >
                  <Ban className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                  <span>Block song</span>
                </button>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
