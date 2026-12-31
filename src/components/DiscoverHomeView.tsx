import { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Play,
  Heart,
  MoreVertical,
  Shuffle,
  AlertCircle,
  Plus,
} from 'lucide-react';
import type {
  MusicAlbum,
  MusicHomeData,
  MusicTrack,
  PlayEvent,
} from '../types/music';
import type { TranslationStrings } from '../i18n/translations';
import { computeMostPlayedTracks } from '../utils/lyraLogic';
import { SmartArtwork } from './SmartArtwork';
import { TiltGlassCard } from './TiltGlassCard';
import { QuickPicksSection } from './QuickPicksSection';
import { TrackRow } from './TrackRow';
import { TAB_VIEW_MOTION, PANEL_SWITCH_MOTION } from '../utils/motionPresets';

type HomeShowcaseTab = 'most-played' | 'indian' | 'phonk';

interface DiscoverHomeViewProps {
  t: TranslationStrings;
  homeLoading: boolean;
  homeError: string | null;
  visibleHome: MusicHomeData | null;
  heroTrack: MusicTrack | null;
  heroQueue: MusicTrack[];
  quickPickTracks: MusicTrack[];
  knownTracks: MusicTrack[];
  playHistory: PlayEvent[];
  currentTrackId: string | null;
  isPlaying: boolean;
  likedIds: Set<string>;
  onRetry: () => void;
  onPlayTrack: (track: MusicTrack, queue: MusicTrack[]) => void;
  onToggleLike: (track: MusicTrack) => void;
  onAddToPlaylist: (track: MusicTrack) => void;
  onOpenMenu: (track: MusicTrack) => void;
  onSelectAlbum: (album: MusicAlbum) => void;
  onPlayVideo: (video: MusicTrack, queue: MusicTrack[]) => void;
  onSetShuffle: (shuffle: boolean) => void;
}

/**
 * 3D Liquid-Touched Glass Homepage (Discover):
 * - Pointer-reactive 3D tilted hero stage with floating artwork depth
 * - Interactive Most Played / Indian music / Phonk showcase (defaults to Most Played)
 *   displaying real high-resolution song thumbnails and real artist names
 * - Quick Picks, 3D-tilt New Releases album shelf, Trending, and Featured Videos
 * - Zero neon glow, zero emojis, no Speed dial
 */
export function DiscoverHomeView({
  t,
  homeLoading,
  homeError,
  visibleHome,
  heroTrack,
  heroQueue,
  quickPickTracks,
  knownTracks,
  playHistory,
  currentTrackId,
  isPlaying,
  likedIds,
  onRetry,
  onPlayTrack,
  onToggleLike,
  onAddToPlaylist,
  onOpenMenu,
  onSelectAlbum,
  onPlayVideo,
  onSetShuffle,
}: DiscoverHomeViewProps) {
  const [showcaseTab, setShowcaseTab] = useState<HomeShowcaseTab>('most-played');

  const mostPlayedEntries = useMemo(
    () =>
      computeMostPlayedTracks({
        playHistory,
        knownTracks,
        fallbackTracks: [
          ...(visibleHome?.trending || []),
          ...(visibleHome?.featured || []),
          ...(visibleHome?.indianMusic || []),
        ],
        limit: 10,
      }),
    [playHistory, knownTracks, visibleHome]
  );

  const hasPersonalHistory = mostPlayedEntries.some((entry) => entry.isFromHistory);
  const mostPlayedQueue = useMemo(
    () => mostPlayedEntries.map((entry) => entry.track),
    [mostPlayedEntries]
  );

  const showcaseTabs: Array<{ id: HomeShowcaseTab; label: string }> = [
    { id: 'most-played', label: 'Most played' },
    { id: 'indian', label: t.indianMusic },
    { id: 'phonk', label: t.phonk },
  ];

  const activeShowcaseQueue =
    showcaseTab === 'most-played'
      ? mostPlayedQueue
      : showcaseTab === 'indian'
        ? visibleHome?.indianMusic || []
        : visibleHome?.phonk || [];

  return (
    <motion.section
      key="discover"
      {...TAB_VIEW_MOTION}
      className="space-y-10"
    >
      {/* 3D Liquid-Touched Glass Hero Stage */}
      {homeLoading ? (
        <div className="liquid-glass-3d h-[280px] animate-pulse rounded-[32px] md:h-[340px]" />
      ) : homeError ? (
        <div className="liquid-glass-3d flex flex-col items-center justify-center gap-3 rounded-[30px] px-6 py-14 text-center">
          <AlertCircle className="h-7 w-7 text-slate-600 dark:text-slate-400" />
          <p className="text-sm text-slate-700 dark:text-slate-300">{homeError}</p>
          <button
            type="button"
            onClick={onRetry}
            className="mt-1 rounded-full bg-slate-900 px-5 py-2 text-[13px] font-medium text-white dark:bg-white dark:text-slate-950"
          >
            Try again
          </button>
        </div>
      ) : heroTrack ? (
        <div className="perspective-stage">
          <TiltGlassCard
            maxTilt={4.5}
            className="liquid-glass-3d rounded-[34px] p-5 sm:p-7 md:p-9"
          >
            {/* Layered depth background reflection plate */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-white/40 blur-3xl dark:bg-white/6"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-28 left-1/3 h-64 w-64 rounded-full bg-slate-300/35 blur-3xl dark:bg-slate-600/12"
            />

            <div className="preserve-3d relative z-20 grid grid-cols-1 items-center gap-7 md:grid-cols-12 md:gap-10">
              {/* Floating 3D Album Sleeve */}
              <div className="flex justify-center md:col-span-5 lg:col-span-4">
                <button
                  type="button"
                  onClick={() => onPlayTrack(heroTrack, heroQueue)}
                  style={{ transform: 'translateZ(34px)' }}
                  className="group relative block w-full max-w-[260px] rounded-[26px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-slate-900 dark:focus-visible:outline-white sm:max-w-[290px] md:max-w-none"
                  aria-label={`Play featured track ${heroTrack.title}`}
                >
                  <div className="rounded-[26px] bg-white/45 p-1.5 shadow-[0_28px_46px_-14px_rgba(15,23,42,0.28)] ring-1 ring-white/80 backdrop-blur-sm transition-transform duration-500 ease-out group-hover:scale-[1.03] dark:bg-white/10 dark:shadow-[0_30px_54px_-14px_rgba(0,0,0,0.65)] dark:ring-white/20">
                    <SmartArtwork
                      src={heroTrack.thumbnailHd || heroTrack.thumbnail}
                      fallbackSrc={heroTrack.thumbnailFallback}
                      seed={heroTrack.id}
                      alt={heroTrack.title}
                      loading="eager"
                      rounded="rounded-[21px]"
                      className="aspect-square w-full"
                    />
                  </div>
                </button>
              </div>

              {/* Hero Meta & Floating Glass Actions */}
              <div className="preserve-3d md:col-span-7 lg:col-span-8">
                <p
                  style={{ transform: 'translateZ(14px)' }}
                  className="text-[13px] font-medium text-slate-600 dark:text-slate-400"
                >
                  Featured listen
                </p>
                <h1
                  style={{ transform: 'translateZ(26px)' }}
                  className="mt-2 font-display text-3xl font-semibold tracking-tight text-slate-900 text-balance dark:text-white md:text-5xl"
                >
                  {heroTrack.title}
                </h1>
                <p
                  style={{ transform: 'translateZ(18px)' }}
                  className="mt-3 text-[15px] text-slate-700 dark:text-slate-300 md:text-base"
                >
                  {heroTrack.artist}
                  {heroTrack.album ? ` · ${heroTrack.album}` : ''}
                  {heroTrack.duration ? ` · ${heroTrack.duration}` : ''}
                </p>

                <div
                  style={{ transform: 'translateZ(24px)' }}
                  className="mt-7 flex flex-wrap items-center gap-3"
                >
                  <motion.button
                    whileTap={{ scale: 0.94 }}
                    type="button"
                    onClick={() => onPlayTrack(heroTrack, heroQueue)}
                    className="inline-flex h-12 items-center gap-2 rounded-full bg-slate-900 px-6 text-[14px] font-medium text-white shadow-[0_12px_24px_-8px_rgba(15,23,42,0.45)] whitespace-nowrap shrink-0 transition-transform hover:scale-[1.03] dark:bg-white dark:text-slate-950 dark:shadow-[0_12px_26px_-8px_rgba(0,0,0,0.55)]"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    {t.playNow}
                  </motion.button>
                  <motion.button
                    whileTap={{ scale: 0.94 }}
                    type="button"
                    onClick={() => onToggleLike(heroTrack)}
                    className="liquid-glass-subtle inline-flex h-12 items-center gap-2 rounded-full px-5 text-[14px] font-medium text-slate-900 whitespace-nowrap shrink-0 transition-colors hover:bg-white/70 dark:text-slate-100 dark:hover:bg-white/12"
                  >
                    <Heart
                      className={`h-4 w-4 ${
                        likedIds.has(heroTrack.id)
                          ? 'fill-rose-600 text-rose-600 dark:fill-rose-400 dark:text-rose-400'
                          : ''
                      }`}
                    />
                    {likedIds.has(heroTrack.id) ? t.saved : t.save}
                  </motion.button>
                  <motion.button
                    whileTap={{ scale: 0.94 }}
                    type="button"
                    onClick={() => onOpenMenu(heroTrack)}
                    className="liquid-glass-subtle flex h-12 w-12 items-center justify-center rounded-full text-slate-800 transition-colors hover:bg-white/70 dark:text-slate-200 dark:hover:bg-white/12"
                    aria-label={`More options for ${heroTrack.title}`}
                  >
                    <MoreVertical className="h-4 w-4" />
                  </motion.button>
                </div>
              </div>
            </div>
          </TiltGlassCard>
        </div>
      ) : null}

      {/* Interactive Most Played / Indian Music / Phonk 3D Showcase */}
      {mostPlayedEntries.length > 0 && (
        <section aria-label="Most played and curated mixes" className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-900/10 pb-0 dark:border-white/10">
            <div
              className="clean-scroll flex items-center gap-6 overflow-x-auto"
              role="tablist"
              aria-label="Homepage showcase tabs"
            >
              {showcaseTabs.map((tab) => {
                const active = showcaseTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setShowcaseTab(tab.id)}
                    className={`relative shrink-0 pb-3.5 font-display text-[17px] font-semibold tracking-tight whitespace-nowrap transition-colors md:text-[19px] ${
                      active
                        ? 'text-slate-900 dark:text-white'
                        : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    {tab.label}
                    {active && (
                      <motion.span
                        layoutId="home-showcase-underline"
                        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                        className="absolute bottom-0 left-0 right-0 h-[2.5px] rounded-full bg-slate-900 dark:bg-white"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {activeShowcaseQueue.length > 0 && (
              <div className="flex items-center gap-2 pb-2.5">
                <motion.button
                  whileTap={{ scale: 0.94 }}
                  type="button"
                  onClick={() => {
                    const idx = Math.floor(Math.random() * activeShowcaseQueue.length);
                    onSetShuffle(true);
                    onPlayTrack(activeShowcaseQueue[idx], activeShowcaseQueue);
                  }}
                  className="liquid-glass-subtle inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium text-slate-800 whitespace-nowrap shrink-0 dark:text-slate-100"
                >
                  <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
                  {t.shuffle}
                </motion.button>
                <motion.button
                  whileTap={{ scale: 0.94 }}
                  type="button"
                  onClick={() => {
                    onSetShuffle(false);
                    onPlayTrack(activeShowcaseQueue[0], activeShowcaseQueue);
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-slate-900 px-4 text-[13px] font-medium text-white whitespace-nowrap shrink-0 dark:bg-white dark:text-slate-950"
                >
                  <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  {t.playAll}
                </motion.button>
              </div>
            )}
          </div>

          <AnimatePresence mode="wait">
            {showcaseTab === 'most-played' ? (
              <motion.div key="tab-most-played" {...PANEL_SWITCH_MOTION} className="space-y-3">
                <p className="text-[12.5px] text-slate-500 dark:text-slate-400">
                  {hasPersonalHistory
                    ? 'Ranked by your listening activity with real artwork and artist info'
                    : 'Top songs right now — your personal plays automatically rank here'}
                </p>

                <div className="liquid-glass-3d rounded-[28px] p-2 sm:p-3">
                  <div className="grid grid-cols-1 gap-1 lg:grid-cols-2 lg:gap-x-4">
                    {mostPlayedEntries.map((entry, idx) => {
                      const track = entry.track;
                      const isCurrent = currentTrackId === track.id;
                      const isLiked = likedIds.has(track.id);
                      return (
                        <div
                          key={track.id}
                          className={`group flex items-center gap-3 rounded-2xl px-2.5 py-2 transition-colors ${
                            isCurrent
                              ? 'bg-slate-900/8 dark:bg-white/10'
                              : 'hover:bg-slate-900/5 dark:hover:bg-white/6'
                          }`}
                        >
                          <span className="w-6 shrink-0 text-center font-display text-[13px] font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                            {String(idx + 1).padStart(2, '0')}
                          </span>

                          <button
                            type="button"
                            onClick={() => onPlayTrack(track, mostPlayedQueue)}
                            className="flex min-w-0 flex-1 items-center gap-3 text-left"
                            aria-label={`Play ${track.title} by ${track.artist}`}
                          >
                            <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl shadow-sm">
                              <SmartArtwork
                                src={track.thumbnailHd || track.thumbnail}
                                fallbackSrc={track.thumbnailFallback}
                                seed={track.id}
                                alt={track.title}
                                rounded="rounded-xl"
                                className="h-full w-full"
                              />
                              <span className="absolute inset-0 flex items-center justify-center bg-slate-950/35 opacity-0 transition-opacity group-hover:opacity-100">
                                <Play className="h-4 w-4 fill-white text-white" />
                              </span>
                            </div>

                            <div className="min-w-0 flex-1">
                              <div
                                className={`truncate text-[14.5px] font-semibold ${
                                  isCurrent ? 'text-slate-950 dark:text-white' : 'text-slate-900 dark:text-slate-100'
                                }`}
                              >
                                {track.title}
                              </div>
                              <div className="truncate text-[12.5px] text-slate-600 dark:text-slate-400">
                                {track.artist}
                                {entry.isFromHistory
                                  ? ` · ${entry.playCount} ${entry.playCount === 1 ? 'play' : 'plays'}`
                                  : track.duration
                                    ? ` · ${track.duration}`
                                    : ''}
                              </div>
                            </div>
                          </button>

                          <div className="flex shrink-0 items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => onToggleLike(track)}
                              className="flex h-9 w-9 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-900/6 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
                              aria-label={isLiked ? `Unlike ${track.title}` : `Like ${track.title}`}
                            >
                              <Heart
                                className={`h-4 w-4 ${
                                  isLiked ? 'fill-rose-600 text-rose-600 dark:fill-rose-400 dark:text-rose-400' : ''
                                }`}
                              />
                            </button>
                            <button
                              type="button"
                              onClick={() => onAddToPlaylist(track)}
                              className="hidden h-9 w-9 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-900/6 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white sm:flex"
                              aria-label={`Add ${track.title} to playlist`}
                            >
                              <Plus className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenMenu(track)}
                              className="flex h-9 w-9 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-900/6 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
                              aria-label={`More options for ${track.title}`}
                            >
                              <MoreVertical className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key={`tab-${showcaseTab}`}
                {...PANEL_SWITCH_MOTION}
                className="liquid-glass-3d rounded-[28px] p-2 sm:p-3"
              >
                <div className="grid grid-cols-1 gap-0.5 lg:grid-cols-2 lg:gap-x-4">
                  {activeShowcaseQueue.slice(0, 10).map((track, idx) => (
                    <TrackRow
                      key={track.id}
                      track={track}
                      index={idx}
                      isCurrent={currentTrackId === track.id}
                      isPlaying={isPlaying}
                      isLiked={likedIds.has(track.id)}
                      onPlay={() => onPlayTrack(track, activeShowcaseQueue)}
                      onToggleLike={() => onToggleLike(track)}
                      onAddToPlaylist={() => onAddToPlaylist(track)}
                      onOpenMenu={() => onOpenMenu(track)}
                    />
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>
      )}

      {/* Quick Picks */}
      {quickPickTracks.length > 0 && (
        <QuickPicksSection
          tracks={quickPickTracks}
          currentTrackId={currentTrackId}
          isPlaying={isPlaying}
          likedIds={likedIds}
          onPlayTrack={onPlayTrack}
          onToggleLike={onToggleLike}
          onOpenMenu={onOpenMenu}
          onPlayAll={() => {
            if (quickPickTracks[0]) {
              onSetShuffle(false);
              onPlayTrack(quickPickTracks[0], quickPickTracks);
            }
          }}
          onShufflePlay={() => {
            const idx = Math.floor(Math.random() * quickPickTracks.length);
            onSetShuffle(true);
            onPlayTrack(quickPickTracks[idx], quickPickTracks);
          }}
        />
      )}

      {/* 3D Tilt Albums Shelf */}
      {visibleHome && visibleHome.newAlbums.length > 0 && (
        <div>
          <div className="mb-4 flex items-baseline justify-between">
            <h2 className="font-display text-xl font-semibold tracking-tight text-slate-900 dark:text-white md:text-2xl">
              {t.newReleases}
            </h2>
            <span className="text-[13px] text-slate-500 dark:text-slate-400">
              Albums and singles
            </span>
          </div>
          <div className="perspective-stage clean-scroll -mx-4 flex gap-4 overflow-x-auto px-4 pb-4 md:mx-0 md:px-0">
            {visibleHome.newAlbums.map((album) => (
              <button
                key={album.id}
                type="button"
                onClick={() => onSelectAlbum(album)}
                className="group w-[170px] shrink-0 text-left sm:w-[192px]"
              >
                <TiltGlassCard
                  maxTilt={7}
                  className="liquid-glass-3d rounded-[24px] p-2.5"
                >
                  <SmartArtwork
                    src={album.thumbnailHd || album.thumbnail}
                    fallbackSrc={album.thumbnailFallback}
                    seed={album.id}
                    alt={album.title}
                    rounded="rounded-[16px]"
                    className="aspect-square w-full"
                  />
                </TiltGlassCard>
                <div className="mt-2.5 truncate px-1 font-display text-[14px] font-semibold text-slate-900 dark:text-white">
                  {album.title}
                </div>
                <div className="truncate px-1 text-[13px] text-slate-600 dark:text-slate-400">
                  {album.artist}
                  {album.year ? ` · ${album.year}` : ''}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 3D Featured Videos */}
      {visibleHome && visibleHome.newVideos.length > 0 && (
        <div>
          <div className="mb-4 flex items-baseline justify-between">
            <h2 className="font-display text-xl font-semibold tracking-tight text-slate-900 dark:text-white md:text-2xl">
              {t.featuredVideos}
            </h2>
            <span className="text-[13px] text-slate-500 dark:text-slate-400">
              High-resolution video
            </span>
          </div>
          <div className="perspective-stage grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {visibleHome.newVideos.slice(0, 6).map((video) => (
              <button
                key={video.id}
                type="button"
                onClick={() => onPlayVideo(video, visibleHome.newVideos)}
                className="group text-left"
              >
                <TiltGlassCard
                  maxTilt={6}
                  className="liquid-glass-3d rounded-[24px] p-2"
                >
                  <div className="relative">
                    <SmartArtwork
                      src={video.thumbnailHd || video.thumbnail}
                      fallbackSrc={video.thumbnailFallback}
                      seed={video.id}
                      alt={video.title}
                      rounded="rounded-[16px]"
                      className="aspect-video w-full"
                    />
                    <div className="absolute inset-0 flex items-center justify-center rounded-[16px] bg-slate-950/20 opacity-0 transition-opacity group-hover:opacity-100">
                      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white/92 text-slate-950 shadow-md">
                        <Play className="ml-0.5 h-5 w-5 fill-current" />
                      </span>
                    </div>
                  </div>
                </TiltGlassCard>
                <div className="mt-2.5 truncate px-1 font-display text-[15px] font-semibold text-slate-900 dark:text-white">
                  {video.title}
                </div>
                <div className="truncate px-1 text-[13px] text-slate-600 dark:text-slate-400">
                  {video.artist}
                  {video.views ? ` · ${video.views}` : ''}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </motion.section>
  );
}
