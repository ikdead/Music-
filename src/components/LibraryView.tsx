import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Heart,
  Music2,
  Download,
  Users,
  Disc3,
  Clock,
  Play,
  Trash2,
  Share2,
  Upload,
  Plus,
  ChevronRight,
  ChevronDown,
} from 'lucide-react';
import type { LibraryTab, MusicTrack, UserPlaylist } from '../types/music';
import type { TranslationStrings } from '../i18n/translations';
import { dedupeTracks } from '../utils/musicHelpers';
import { TrackRow } from './TrackRow';
import { SmartArtwork } from './SmartArtwork';
import { TAB_VIEW_MOTION } from '../utils/motionPresets';

interface LibraryViewProps {
  t: TranslationStrings;
  activeTab: LibraryTab;
  likedTracks: MusicTrack[];
  savedTracks: MusicTrack[];
  recentTracks: MusicTrack[];
  playlists: UserPlaylist[];
  currentTrackId: string | null;
  isPlaying: boolean;
  likedIds: Set<string>;
  onSelectTab: (tab: LibraryTab) => void;
  onPlayTrack: (track: MusicTrack, queue: MusicTrack[]) => void;
  onToggleLike: (track: MusicTrack) => void;
  onAddToPlaylist: (track: MusicTrack) => void;
  onOpenMenu: (track: MusicTrack) => void;
  onCreatePlaylist: (name: string) => void;
  onDeletePlaylist: (id: string) => void;
  onSharePlaylist: (pl: UserPlaylist) => void;
  onOpenImporter: () => void;
  onSearchArtist: (artistName: string) => void;
}

/**
 * Classic clean Lyra Library view:
 * - Simple horizontal underline tabs (Liked, Songs, Saved, Artists, Playlists, History)
 * - Clean single-column list rows for songs, artists, and playlists
 * - Saved/Downloaded tracks remain completely independent from Liked tracks
 *   so unliking a song NEVER removes it from Saved
 */
export function LibraryView({
  t,
  activeTab,
  likedTracks,
  savedTracks,
  recentTracks,
  playlists,
  currentTrackId,
  isPlaying,
  likedIds,
  onSelectTab,
  onPlayTrack,
  onToggleLike,
  onAddToPlaylist,
  onOpenMenu,
  onCreatePlaylist,
  onDeletePlaylist,
  onSharePlaylist,
  onOpenImporter,
  onSearchArtist,
}: LibraryViewProps) {
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [expandedPlaylistId, setExpandedPlaylistId] = useState<string | null>(null);

  const allSongs = useMemo(
    () =>
      dedupeTracks([
        ...savedTracks,
        ...likedTracks,
        ...recentTracks,
        ...playlists.flatMap((pl) => pl.tracks),
      ]),
    [savedTracks, likedTracks, recentTracks, playlists]
  );

  const libraryArtists = useMemo(() => {
    const map = new Map<string, { name: string; count: number; thumb: string }>();
    for (const track of allSongs) {
      const primary = track.artist.split(',')[0]?.trim();
      if (!primary) continue;
      const existing = map.get(primary);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(primary, {
          name: primary,
          count: 1,
          thumb: track.thumbnail || track.thumbnailFallback,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [allSongs]);

  const tabs: Array<{ id: LibraryTab; label: string; count?: number }> = [
    { id: 'liked', label: t.liked, count: likedTracks.length },
    { id: 'songs', label: t.songs, count: allSongs.length },
    { id: 'saved', label: t.saved, count: savedTracks.length },
    { id: 'artists', label: t.artists, count: libraryArtists.length },
    { id: 'playlists', label: t.playlists, count: playlists.length },
    { id: 'history', label: t.history, count: recentTracks.length },
  ];

  const renderTrackList = (tracks: MusicTrack[], emptyIcon: typeof Heart, emptyMessage: string) => {
    const Icon = emptyIcon;
    if (tracks.length === 0) {
      return (
        <div className="border-t border-slate-900/8 py-14 text-center dark:border-white/10">
          <Icon className="mx-auto h-6 w-6 text-slate-400" aria-hidden="true" />
          <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">{emptyMessage}</p>
        </div>
      );
    }
    return (
      <div className="divide-y divide-slate-900/8 dark:divide-white/8">
        {tracks.map((track, idx) => (
          <TrackRow
            key={track.id}
            track={track}
            index={idx}
            isCurrent={currentTrackId === track.id}
            isPlaying={isPlaying}
            isLiked={likedIds.has(track.id)}
            onPlay={() => onPlayTrack(track, tracks)}
            onToggleLike={() => onToggleLike(track)}
            onAddToPlaylist={() => onAddToPlaylist(track)}
            onOpenMenu={() => onOpenMenu(track)}
          />
        ))}
      </div>
    );
  };

  return (
    <motion.section
      key="library"
      {...TAB_VIEW_MOTION}
      className="space-y-6"
    >
      {/* Classic clean header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-slate-900 dark:text-white">
            {t.library}
          </h1>
          <p className="mt-1 text-sm tabular-nums text-slate-600 dark:text-slate-400">
            {likedTracks.length} {t.liked.toLowerCase()} · {savedTracks.length} {t.saved.toLowerCase()} · {playlists.length} {t.playlists.toLowerCase()}
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenImporter}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-slate-900/12 px-3.5 text-[13px] font-medium text-slate-900 whitespace-nowrap transition-colors hover:bg-slate-900/5 dark:border-white/15 dark:text-white dark:hover:bg-white/10"
        >
          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
          {t.importPlaylist}
        </button>
      </div>

      {/* Classic horizontal underline tab bar */}
      <div className="clean-scroll -mx-4 overflow-x-auto border-b border-slate-900/10 px-4 dark:border-white/10 md:mx-0 md:px-0">
        <div
          className="flex min-w-max items-center gap-4 sm:gap-6"
          role="tablist"
          aria-label="Library sections"
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSelectTab(tab.id)}
                className={`relative inline-flex shrink-0 items-center gap-1 pb-3 text-[13px] font-medium whitespace-nowrap transition-colors sm:gap-1.5 sm:text-[14px] ${
                  active
                    ? 'text-slate-900 dark:text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <span>{tab.label}</span>
                {typeof tab.count === 'number' && tab.count > 0 && (
                  <span className="text-[12px] tabular-nums text-slate-400 dark:text-slate-500">
                    {tab.count}
                  </span>
                )}
                {active && (
                  <motion.span
                    layoutId="library-classic-underline"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    className="absolute bottom-0 left-0 right-0 h-[2px] rounded-full bg-slate-900 dark:bg-white"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab Content */}
      {activeTab === 'liked' &&
        renderTrackList(likedTracks, Heart, 'Tap the heart on any track to keep it here.')}

      {activeTab === 'songs' &&
        renderTrackList(allSongs, Music2, 'Songs you like, save, play, or add to playlists will show up here.')}

      {activeTab === 'saved' &&
        renderTrackList(
          savedTracks,
          Download,
          'Tap the 3-dot menu on any track and choose Save to LyraMusic. Unliking a song will never remove it here.'
        )}

      {activeTab === 'history' &&
        renderTrackList(recentTracks, Clock, 'Tracks you listen to will appear here.')}

      {/* Classic single-column Artists list */}
      {activeTab === 'artists' &&
        (libraryArtists.length === 0 ? (
          <div className="py-14 text-center">
            <Users className="mx-auto h-6 w-6 text-slate-400" aria-hidden="true" />
            <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">
              Artists from your saved and liked tracks will appear here.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-900/8 dark:divide-white/8">
            {libraryArtists.map((artist) => (
              <li key={artist.name}>
                <button
                  type="button"
                  onClick={() => onSearchArtist(artist.name)}
                  className="flex w-full items-center justify-between gap-3 rounded-xl px-2 py-3 text-left transition-colors hover:bg-slate-900/5 dark:hover:bg-white/6"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <SmartArtwork
                      src={artist.thumb}
                      seed={artist.name}
                      alt={artist.name}
                      rounded="rounded-full"
                      className="h-12 w-12 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="truncate text-[15px] font-medium text-slate-900 dark:text-white">
                        {artist.name}
                      </div>
                      <div className="text-[12.5px] tabular-nums text-slate-500 dark:text-slate-400">
                        {artist.count} {artist.count === 1 ? 'track' : 'tracks'}
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        ))}

      {/* Classic single-column Playlists list */}
      {activeTab === 'playlists' && (
        <div className="space-y-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newPlaylistName.trim()) return;
              onCreatePlaylist(newPlaylistName);
              setNewPlaylistName('');
            }}
            className="flex items-center gap-2 border-b border-slate-900/12 pb-3 dark:border-white/12"
          >
            <label htmlFor="new-playlist-input" className="sr-only">
              Create new playlist
            </label>
            <input
              id="new-playlist-input"
              type="text"
              value={newPlaylistName}
              onChange={(e) => setNewPlaylistName(e.target.value)}
              placeholder="New playlist name"
              maxLength={60}
              className="min-w-0 flex-1 bg-transparent py-1.5 text-[15px] text-slate-900 placeholder:text-slate-500 focus:outline-none dark:text-white dark:placeholder:text-slate-400"
            />
            <button
              type="submit"
              disabled={!newPlaylistName.trim()}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-[13px] font-medium text-white transition-opacity disabled:opacity-40 dark:bg-white dark:text-slate-950"
            >
              <Plus className="h-4 w-4" />
              Create
            </button>
          </form>

          {playlists.length === 0 ? (
            <div className="py-14 text-center">
              <Disc3 className="mx-auto h-6 w-6 text-slate-400" aria-hidden="true" />
              <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">
                No playlists yet. Create one above or import a Spotify playlist.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-900/8 dark:divide-white/8">
              {playlists.map((pl) => {
                const expanded = expandedPlaylistId === pl.id;
                return (
                  <li key={pl.id} className="py-2">
                    <div className="flex items-center justify-between gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-slate-900/4 dark:hover:bg-white/5">
                      <button
                        type="button"
                        onClick={() => setExpandedPlaylistId(expanded ? null : pl.id)}
                        className="flex min-w-0 flex-1 items-center gap-3.5 text-left"
                        aria-expanded={expanded}
                      >
                        {pl.coverImage ? (
                          <img
                            src={pl.coverImage}
                            alt={pl.name}
                            className="h-12 w-12 shrink-0 rounded-lg object-cover"
                          />
                        ) : (
                          <SmartArtwork
                            src={pl.tracks[0]?.thumbnail}
                            fallbackSrc={pl.tracks[0]?.thumbnailFallback}
                            seed={pl.id}
                            alt={pl.name}
                            rounded="rounded-lg"
                            className="h-12 w-12 shrink-0"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[15px] font-medium text-slate-900 dark:text-white">
                            {pl.name}
                          </div>
                          <div className="text-[12.5px] tabular-nums text-slate-500 dark:text-slate-400">
                            {pl.tracks.length} {pl.tracks.length === 1 ? 'track' : 'tracks'}
                          </div>
                        </div>
                        {pl.tracks.length > 0 &&
                          (expanded ? (
                            <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                          ) : (
                            <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                          ))}
                      </button>

                      <div className="flex shrink-0 items-center gap-1">
                        {pl.tracks.length > 0 && (
                          <>
                            <button
                              type="button"
                              onClick={() => onPlayTrack(pl.tracks[0], pl.tracks)}
                              className="flex h-9 w-9 items-center justify-center rounded-full text-slate-900 transition-colors hover:bg-slate-900/8 dark:text-white dark:hover:bg-white/10"
                              aria-label={`Play playlist ${pl.name}`}
                            >
                              <Play className="ml-0.5 h-4 w-4 fill-current" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onSharePlaylist(pl)}
                              className="flex h-9 w-9 items-center justify-center rounded-full text-slate-600 transition-colors hover:bg-slate-900/8 dark:text-slate-300 dark:hover:bg-white/10"
                              aria-label={`Share playlist ${pl.name}`}
                            >
                              <Share2 className="h-4 w-4" />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => onDeletePlaylist(pl.id)}
                          className="flex h-9 w-9 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-900/8 hover:text-rose-600 dark:hover:bg-white/10"
                          aria-label={`Delete playlist ${pl.name}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {expanded && pl.tracks.length > 0 && (
                      <div className="mt-1 divide-y divide-slate-900/6 pl-4 dark:divide-white/6 sm:pl-14">
                        {pl.tracks.map((track, idx) => (
                          <TrackRow
                            key={track.id}
                            track={track}
                            index={idx}
                            isCurrent={currentTrackId === track.id}
                            isPlaying={isPlaying}
                            isLiked={likedIds.has(track.id)}
                            onPlay={() => onPlayTrack(track, pl.tracks)}
                            onToggleLike={() => onToggleLike(track)}
                            onAddToPlaylist={() => onAddToPlaylist(track)}
                            onOpenMenu={() => onOpenMenu(track)}
                          />
                        ))}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </motion.section>
  );
}

