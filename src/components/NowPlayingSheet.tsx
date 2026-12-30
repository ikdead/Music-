import { useEffect, useRef, useState } from 'react';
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
} from 'lucide-react';
import type { MusicTrack, RepeatMode } from '../types/music';
import { formatTime } from '../utils/musicHelpers';
import { SmartArtwork } from './SmartArtwork';
import { LiquidSurface } from './LiquidSurface';
import { SyncedLyricsView } from './SyncedLyricsView';
import type { VideoSlotRect } from './YouTubeAudioEngine';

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
}: NowPlayingSheetProps) {
  const [panelTab, setPanelTab] = useState<'queue' | 'lyrics'>(initialTab);
  const [lyrics, setLyrics] = useState<string | null>(null);
  const [syncedLyrics, setSyncedLyrics] = useState<string | null>(null);
  const [lyricsSource, setLyricsSource] = useState<string | undefined>(undefined);
  const [lyricsLoading, setLyricsLoading] = useState(false);
  const videoSlotRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setPanelTab(initialTab);
  }, [initialTab, open]);

  // Report inline video slot bounding rect so the persistent YouTube iframe docks inside it seamlessly
  useEffect(() => {
    if (!onVideoSlotChange) return;
    if (!open || !showVideo) {
      onVideoSlotChange(null);
      return;
    }

    const measure = () => {
      const el = videoSlotRef.current;
      if (!el) {
        onVideoSlotChange(null);
        return;
      }
      const rect = el.getBoundingClientRect();
      if (rect.width > 40 && rect.height > 40) {
        onVideoSlotChange({
          top: rect.top,
          left: rect.left,
          width: rect.width,
          height: rect.height,
        });
      }
    };

    // Measure immediately and track during the sheet spring entrance animation
    const timers = [
      window.setTimeout(measure, 40),
      window.setTimeout(measure, 180),
      window.setTimeout(measure, 360),
      window.setTimeout(measure, 520),
    ];
    measure();

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    if (ro && videoSlotRef.current) ro.observe(videoSlotRef.current);

    const scroller = scrollContainerRef.current;
    scroller?.addEventListener('scroll', measure, { passive: true });
    window.addEventListener('resize', measure, { passive: true });

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      ro?.disconnect();
      scroller?.removeEventListener('scroll', measure);
      window.removeEventListener('resize', measure);
      onVideoSlotChange(null);
    };
  }, [open, showVideo, onVideoSlotChange]);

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
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const safeDuration = duration > 0 ? duration : track.durationSeconds || 0;
  const progressPct = safeDuration > 0 ? Math.min(100, (currentTime / safeDuration) * 100) : 0;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 40 }}
          transition={{ type: 'spring', stiffness: 280, damping: 30 }}
          className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-[#eef1f5]/95 backdrop-blur-3xl dark:bg-[#0e1116]/95"
          role="dialog"
          aria-modal="true"
          aria-label="Now Playing"
        >
          {/* Subtle desaturated album tint behind frosted glass — zero neon glow */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-25 dark:opacity-20" aria-hidden="true">
            <img
              src={track.thumbnailHd || track.thumbnail}
              alt=""
              referrerPolicy="no-referrer"
              className="h-full w-full scale-125 object-cover blur-3xl saturate-[0.65]"
            />
          </div>

          {/* Top Bar */}
          <div className="relative z-10 flex items-center justify-between px-4 py-4 md:px-10 md:py-6">
            <motion.button
              whileTap={{ scale: 0.9 }}
              type="button"
              onClick={onClose}
              className="liquid-glass flex h-11 w-11 items-center justify-center rounded-full text-slate-900 dark:text-slate-100"
              aria-label="Close now playing"
            >
              <ChevronDown className="h-5 w-5" />
            </motion.button>

            <div className="text-center">
              <div className="text-[12px] font-medium tracking-wide text-slate-600 dark:text-slate-400">
                Now Playing
              </div>
              {track.album && (
                <div className="max-w-[220px] truncate text-[13px] font-semibold text-slate-900 dark:text-slate-100 md:max-w-sm">
                  {track.album}
                </div>
              )}
            </div>

            {/* Song / Video liquid toggle pill */}
            <div className="liquid-glass-subtle relative inline-flex items-center rounded-full p-1" role="tablist" aria-label="Playback mode">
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
                    className={`relative z-10 flex h-8 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-medium whitespace-nowrap transition-colors ${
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

          {/* Main Split Content */}
          <div
            ref={scrollContainerRef}
            className="relative z-10 mx-auto grid w-full max-w-6xl flex-1 grid-cols-1 gap-6 overflow-y-auto px-5 pb-10 pt-2 md:grid-cols-12 md:items-center md:gap-12 md:overflow-hidden md:px-10 md:pb-10"
          >
            {/* Left: Crisp HD artwork OR inline docked Video stage + Liquid Controls */}
            <div className="flex flex-col items-center md:col-span-6">
              {showVideo ? (
                <div className="w-full max-w-[440px]">
                  <LiquidSurface className="liquid-glass rounded-[28px] p-2">
                    <div
                      ref={videoSlotRef}
                      data-video-slot="true"
                      className="aspect-video w-full overflow-hidden rounded-[22px] bg-slate-950"
                      aria-label={`Video player for ${track.title}`}
                    />
                  </LiquidSurface>
                </div>
              ) : (
                <motion.div
                  animate={{ scale: isPlaying ? 1 : 0.94 }}
                  transition={{ type: 'spring', stiffness: 220, damping: 24 }}
                  className="w-full max-w-[340px] md:max-w-[400px]"
                >
                  <LiquidSurface className="liquid-glass rounded-[28px] p-2">
                    <SmartArtwork
                      src={track.thumbnailHd || track.thumbnail}
                      fallbackSrc={track.thumbnailFallback || track.thumbnail}
                      seed={track.id}
                      alt={track.title}
                      loading="eager"
                      rounded="rounded-[22px]"
                      className="aspect-square w-full shadow-md"
                    />
                  </LiquidSurface>
                </motion.div>
              )}

              {/* Title & Actions */}
              <div className="mt-6 flex w-full max-w-[400px] items-center justify-between gap-4">
                <div className="min-w-0">
                  <h2 className="truncate font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
                    {track.title}
                  </h2>
                  <p className="mt-0.5 truncate text-[15px] text-slate-600 dark:text-slate-300">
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
                </div>
              </div>

              {/* Liquid Scrubber */}
              <div className="mt-5 w-full max-w-[400px]">
                <div className="relative flex h-6 items-center">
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
                    className="liquid-range absolute inset-0 h-6 w-full"
                  />
                </div>
                <div className="mt-1 flex justify-between text-[12px] font-medium tabular-nums text-slate-600 dark:text-slate-400">
                  <span>{formatTime(currentTime)}</span>
                  <span>{formatTime(safeDuration)}</span>
                </div>
              </div>

              {/* Transport */}
              <div className="mt-4 flex w-full max-w-[400px] items-center justify-between px-2">
                <motion.button
                  whileTap={{ scale: 0.88 }}
                  type="button"
                  onClick={onToggleShuffle}
                  className={`flex h-11 w-11 items-center justify-center rounded-full transition-colors ${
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
                  className="flex h-12 w-12 items-center justify-center rounded-full text-slate-900 hover:bg-slate-900/5 dark:text-white dark:hover:bg-white/10"
                  aria-label="Previous track"
                >
                  <SkipBack className="h-6 w-6 fill-current" />
                </motion.button>

                <motion.button
                  whileTap={{ scale: 0.9 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                  type="button"
                  onClick={onTogglePlay}
                  className="flex h-16 w-16 items-center justify-center rounded-full bg-slate-900 text-white shadow-md transition-transform hover:scale-[1.03] dark:bg-white dark:text-slate-950"
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                >
                  {isBuffering ? (
                    <span className="h-6 w-6 animate-spin rounded-full border-2 border-current border-t-transparent" />
                  ) : isPlaying ? (
                    <Pause className="h-6 w-6 fill-current" />
                  ) : (
                    <Play className="ml-0.5 h-6 w-6 fill-current" />
                  )}
                </motion.button>

                <motion.button
                  whileTap={{ scale: 0.88 }}
                  type="button"
                  onClick={onNext}
                  className="flex h-12 w-12 items-center justify-center rounded-full text-slate-900 hover:bg-slate-900/5 dark:text-white dark:hover:bg-white/10"
                  aria-label="Next track"
                >
                  <SkipForward className="h-6 w-6 fill-current" />
                </motion.button>

                <motion.button
                  whileTap={{ scale: 0.88 }}
                  type="button"
                  onClick={onCycleRepeat}
                  className={`flex h-11 w-11 items-center justify-center rounded-full transition-colors ${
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

              {/* Volume */}
              <div className="mt-5 flex w-full max-w-[300px] items-center gap-3">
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

            {/* Right: Liquid Glass Queue & Lyrics Panel */}
            <div className="liquid-glass flex h-[420px] flex-col rounded-[28px] p-4 md:col-span-6 md:h-[min(72vh,600px)] md:p-6">
              {/* Segmented sliding glass tab selector */}
              <div className="liquid-glass-subtle relative mb-4 inline-flex self-start rounded-full p-1">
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

              <div className="clean-scroll flex-1 overflow-y-auto pr-1">
                {panelTab === 'queue' ? (
                  queue.length === 0 ? (
                    <div className="flex h-full items-center justify-center text-sm text-slate-500 dark:text-slate-400">
                      Your queue is empty.
                    </div>
                  ) : (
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
                  )
                ) : (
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
                )}
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
