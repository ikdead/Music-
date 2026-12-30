import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search,
  Compass,
  Library,
  Play,
  Heart,
  Sun,
  Moon,
  X,
  Trash2,
  Plus,
  Clock,
  Disc3,
  AlertCircle,
  Shuffle,
  WifiOff,
} from 'lucide-react';
import type {
  MusicTrack,
  MusicAlbum,
  MusicHomeData,
  SearchResultsData,
  SearchFilter,
  NavTab,
  RepeatMode,
  UserPlaylist,
} from './types/music';
import { dedupeTracks, getNextTrackIndex, getPrevTrackIndex } from './utils/musicHelpers';
import { SmartArtwork } from './components/SmartArtwork';
import { LiquidSurface } from './components/LiquidSurface';
import { TrackRow } from './components/TrackRow';
import { MiniPlayerBar } from './components/MiniPlayerBar';
import { NowPlayingSheet } from './components/NowPlayingSheet';
import { AlbumModal } from './components/AlbumModal';
import { PlaylistPickerModal } from './components/PlaylistPickerModal';
import { YouTubeAudioEngine, type AudioEngineHandle, type VideoSlotRect } from './components/YouTubeAudioEngine';
import { MobileLiquidNav } from './components/MobileLiquidNav';
import { QuickPicksSection } from './components/QuickPicksSection';
import { MusicCardShelf } from './components/MusicCardShelf';
import { PWAInstallButton } from './components/PWAInstallButton';
import { useMediaSession } from './hooks/useMediaSession';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { clampResumeSeconds, primeBackgroundAudio } from './utils/backgroundAudio';

const BACKDROP_URL = '/src/assets/images/pearl_glass_backdrop_1798658198563.jpg';

const STORAGE_KEYS = {
  liked: 'clair_liked_tracks_v1',
  recent: 'clair_recent_tracks_v1',
  playlists: 'clair_playlists_v1',
  theme: 'clair_theme_v1',
  volume: 'clair_volume_v1',
  lastTrack: 'clair_last_track_v1',
  lastPosition: 'clair_last_position_v1',
};

const QUICK_SEARCHES = [
  'Arijit Singh',
  'Punjabi hits',
  'Anirudh',
  'Drift phonk',
  'Brazilian phonk',
  'Kordhell',
];
const FILTER_OPTIONS: Array<{ value: SearchFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'song', label: 'Songs' },
  { value: 'video', label: 'Videos' },
  { value: 'album', label: 'Albums' },
  { value: 'artist', label: 'Artists' },
];

function readJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [navTab, setNavTab] = useState<NavTab>('discover');
  const [libraryTab, setLibraryTab] = useState<'liked' | 'recent' | 'playlists'>('liked');
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(STORAGE_KEYS.theme) === 'dark';
    } catch {
      return false;
    }
  });

  // Home feed state
  const [homeData, setHomeData] = useState<MusicHomeData | null>(null);
  const [homeLoading, setHomeLoading] = useState(true);
  const [homeError, setHomeError] = useState<string | null>(null);

  // Search state
  const [searchInput, setSearchInput] = useState('');
  const [activeQuery, setActiveQuery] = useState('');
  const [searchFilter, setSearchFilter] = useState<SearchFilter>('all');
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [searchResults, setSearchResults] = useState<SearchResultsData | null>(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Player state (restore last played track quietly paused so users can resume in one tap)
  const [currentTrack, setCurrentTrack] = useState<MusicTrack | null>(() => {
    const saved = readJsonStorage<MusicTrack | null>(STORAGE_KEYS.lastTrack, null);
    return saved && saved.id && saved.title ? saved : null;
  });
  const [queue, setQueue] = useState<MusicTrack[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [duration, setDuration] = useState(() => {
    const saved = readJsonStorage<MusicTrack | null>(STORAGE_KEYS.lastTrack, null);
    return saved?.durationSeconds || 0;
  });
  const [currentTime, setCurrentTime] = useState(() => {
    const saved = readJsonStorage<MusicTrack | null>(STORAGE_KEYS.lastTrack, null);
    if (!saved?.id) return 0;
    const savedPos = readJsonStorage<{ trackId?: string; position?: number } | null>(
      STORAGE_KEYS.lastPosition,
      null
    );
    if (savedPos?.trackId !== saved.id || typeof savedPos.position !== 'number') return 0;
    return clampResumeSeconds(savedPos.position, saved.durationSeconds || 0);
  });
  const isOnline = useOnlineStatus();
  const [volume, setVolume] = useState<number>(() => {
    const saved = readJsonStorage<number>(STORAGE_KEYS.volume, 0.8);
    return Number.isFinite(saved) ? Math.max(0, Math.min(1, saved)) : 0.8;
  });
  const [muted, setMuted] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('off');
  const [nowPlayingOpen, setNowPlayingOpen] = useState(false);
  const [nowPlayingInitialTab, setNowPlayingInitialTab] = useState<'queue' | 'lyrics'>('queue');
  const [showVideo, setShowVideo] = useState(false);
  const [videoSlotRect, setVideoSlotRect] = useState<VideoSlotRect | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Modals
  const [selectedAlbum, setSelectedAlbum] = useState<MusicAlbum | null>(null);
  const [playlistTargetTrack, setPlaylistTargetTrack] = useState<MusicTrack | null>(null);
  const [newPlaylistName, setNewPlaylistName] = useState('');

  // Persisted library
  const [likedTracks, setLikedTracks] = useState<MusicTrack[]>(() =>
    readJsonStorage<MusicTrack[]>(STORAGE_KEYS.liked, [])
  );
  const [recentTracks, setRecentTracks] = useState<MusicTrack[]>(() =>
    readJsonStorage<MusicTrack[]>(STORAGE_KEYS.recent, [])
  );
  const [playlists, setPlaylists] = useState<UserPlaylist[]>(() =>
    readJsonStorage<UserPlaylist[]>(STORAGE_KEYS.playlists, [])
  );

  const engineRef = useRef<AudioEngineHandle | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const autoSkipCountRef = useRef(0);
  const initialResumePosRef = useRef(currentTime);
  const latestPositionRef = useRef({ trackId: currentTrack?.id || null, time: currentTime, duration });
  latestPositionRef.current = { trackId: currentTrack?.id || null, time: currentTime, duration };
  const lastSavedPosAtRef = useRef(0);

  const likedIds = useMemo(() => new Set(likedTracks.map((t) => t.id)), [likedTracks]);

  const showToast = useCallback((message: string) => {
    setToastMsg(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 2600);
  }, []);

  // Theme sync
  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      window.localStorage.setItem(STORAGE_KEYS.theme, darkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage errors
    }
  }, [darkMode]);

  // Persist library
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.liked, JSON.stringify(likedTracks));
    } catch {
      // Ignore
    }
  }, [likedTracks]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.recent, JSON.stringify(recentTracks.slice(0, 40)));
    } catch {
      // Ignore
    }
  }, [recentTracks]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.playlists, JSON.stringify(playlists));
    } catch {
      // Ignore
    }
  }, [playlists]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.volume, JSON.stringify(volume));
    } catch {
      // Ignore
    }
  }, [volume]);

  // Fetch Discover feed
  const loadHomeFeed = useCallback(() => {
    setHomeLoading(true);
    setHomeError(null);
    fetch('/api/ytmusic/home')
      .then(async (res) => {
        if (!res.ok) throw new Error('Failed to load');
        return res.json();
      })
      .then((data: MusicHomeData) => {
        setHomeData(data);
        setQueue((prev) => (prev.length > 0 ? prev : data.featured || data.trending || []));
      })
      .catch(() => {
        setHomeError('Unable to reach YouTube Music right now. Please try again.');
      })
      .finally(() => {
        setHomeLoading(false);
      });
  }, []);

  useEffect(() => {
    loadHomeFeed();
  }, [loadHomeFeed]);

  // Debounced search suggestions
  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed.length < 2 || navTab !== 'search') {
      setSuggestions([]);
      return;
    }
    const timer = window.setTimeout(() => {
      fetch(`/api/ytmusic/suggestions?q=${encodeURIComponent(trimmed)}`)
        .then((res) => (res.ok ? res.json() : { suggestions: [] }))
        .then((data) => {
          setSuggestions(Array.isArray(data.suggestions) ? data.suggestions : []);
        })
        .catch(() => setSuggestions([]));
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchInput, navTab]);

  // Execute search
  const executeSearch = useCallback(async (queryText: string, filter: SearchFilter) => {
    const trimmed = queryText.trim();
    if (!trimmed) return;
    setActiveQuery(trimmed);
    setSearchInput(trimmed);
    setSearchFilter(filter);
    setShowSuggestions(false);
    setNavTab('search');
    setSearchLoading(true);
    setSearchError(null);

    try {
      const res = await fetch(
        `/api/ytmusic/search?q=${encodeURIComponent(trimmed)}&type=${encodeURIComponent(filter)}`
      );
      if (!res.ok) throw new Error('Search failed');
      const data = (await res.json()) as SearchResultsData;
      setSearchResults(data);
    } catch {
      setSearchError('Search could not be completed. Please try again.');
    } finally {
      setSearchLoading(false);
    }
  }, []);

  // Play track + fetch live Up Next queue in background
  const playTrack = useCallback((track: MusicTrack, contextQueue?: MusicTrack[], isAutoSkip = false) => {
    if (!isAutoSkip) autoSkipCountRef.current = 0;
    primeBackgroundAudio();
    initialResumePosRef.current = 0;
    setCurrentTrack(track);
    setCurrentTime(0);
    setDuration(track.durationSeconds || 0);
    setIsPlaying(true);
    setIsBuffering(true);
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.lastPosition,
        JSON.stringify({ trackId: track.id, position: 0 })
      );
    } catch {
      // Ignore storage errors
    }

    setRecentTracks((prev) => dedupeTracks([track, ...prev]).slice(0, 40));

    if (contextQueue && contextQueue.length > 0) {
      setQueue(dedupeTracks(contextQueue));
    } else {
      setQueue((prev) => {
        if (prev.some((t) => t.id === track.id)) return prev;
        return [track, ...prev];
      });
    }

    // Fetch live YouTube Music Up Next suggestions silently
    fetch(`/api/ytmusic/upnext/${encodeURIComponent(track.id)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data || !Array.isArray(data.tracks) || data.tracks.length === 0) return;
        setQueue((prev) => {
          // Keep current context if user launched a full album with >1 track
          if (contextQueue && contextQueue.length > 2) return prev;
          return dedupeTracks([track, ...data.tracks]);
        });
      })
      .catch(() => {
        // Keep existing queue
      });
  }, []);

  const handleTogglePlay = useCallback(() => {
    if (!currentTrack) {
      const starter = homeData?.featured?.[0] || homeData?.trending?.[0];
      if (starter) playTrack(starter, homeData?.featured || homeData?.trending);
      return;
    }
    if (!isPlaying) {
      primeBackgroundAudio();
    }
    setIsPlaying((prev) => !prev);
  }, [currentTrack, homeData, isPlaying, playTrack]);

  const handleNext = useCallback(() => {
    if (!currentTrack || queue.length === 0) return;
    const idx = queue.findIndex((t) => t.id === currentTrack.id);
    const nextIdx = getNextTrackIndex({
      currentIndex: idx,
      queueLength: queue.length,
      repeatMode,
      shuffle,
    });
    if (nextIdx >= 0 && queue[nextIdx]) {
      playTrack(queue[nextIdx], queue);
    } else {
      setIsPlaying(false);
    }
  }, [currentTrack, queue, repeatMode, shuffle, playTrack]);

  const handlePrev = useCallback(() => {
    if (!currentTrack || queue.length === 0) return;
    const idx = queue.findIndex((t) => t.id === currentTrack.id);
    const prevIdx = getPrevTrackIndex({
      currentIndex: idx,
      queueLength: queue.length,
      currentTime,
      repeatMode,
    });
    if (prevIdx === idx) {
      engineRef.current?.seekTo(0);
      setCurrentTime(0);
      return;
    }
    if (prevIdx >= 0 && queue[prevIdx]) {
      playTrack(queue[prevIdx], queue);
    }
  }, [currentTrack, queue, currentTime, repeatMode, playTrack]);

  const handleSeek = useCallback((seconds: number) => {
    setCurrentTime(seconds);
    engineRef.current?.seekTo(seconds);
  }, []);

  // Persist last active track & playback position for seamless background resume
  useEffect(() => {
    try {
      if (currentTrack) {
        window.localStorage.setItem(STORAGE_KEYS.lastTrack, JSON.stringify(currentTrack));
      }
    } catch {
      // Ignore storage errors
    }
  }, [currentTrack]);

  useEffect(() => {
    const persistPosition = (force = false) => {
      const { trackId, time, duration: dur } = latestPositionRef.current;
      if (!trackId) return;
      const now = Date.now();
      if (!force && now - lastSavedPosAtRef.current < 5000) return;
      lastSavedPosAtRef.current = now;
      try {
        window.localStorage.setItem(
          STORAGE_KEYS.lastPosition,
          JSON.stringify({ trackId, position: clampResumeSeconds(time, dur) })
        );
      } catch {
        // Ignore storage errors
      }
    };

    if (!isPlaying) {
      persistPosition(true);
    } else {
      persistPosition(false);
    }

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') persistPosition(true);
    };
    const onPageHide = () => persistPosition(true);

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [currentTrack, currentTime, isPlaying]);

  // OS Media Session API (lock screen, notification controls, Bluetooth, media keys)
  useMediaSession({
    track: currentTrack,
    isPlaying,
    currentTime,
    duration,
    onPlay: () => {
      if (!currentTrack) return;
      setIsPlaying(true);
      engineRef.current?.play();
    },
    onPause: () => {
      setIsPlaying(false);
      engineRef.current?.pause();
    },
    onPrev: handlePrev,
    onNext: handleNext,
    onSeek: handleSeek,
    onStop: () => {
      setIsPlaying(false);
      engineRef.current?.pause();
      setCurrentTime(0);
      engineRef.current?.seekTo(0);
    },
  });

  const handleToggleLike = useCallback(
    (track: MusicTrack) => {
      setLikedTracks((prev) => {
        const exists = prev.some((t) => t.id === track.id);
        if (exists) {
          showToast(`Removed "${track.title}" from Liked`);
          return prev.filter((t) => t.id !== track.id);
        }
        showToast(`Saved "${track.title}" to Liked`);
        return [track, ...prev];
      });
    },
    [showToast]
  );

  const handleAddTrackToPlaylist = useCallback(
    (playlistId: string, track: MusicTrack) => {
      setPlaylists((prev) =>
        prev.map((pl) => {
          if (pl.id !== playlistId) return pl;
          if (pl.tracks.some((t) => t.id === track.id)) return pl;
          showToast(`Added to "${pl.name}"`);
          return { ...pl, tracks: [...pl.tracks, track] };
        })
      );
    },
    [showToast]
  );

  const handleCreatePlaylist = useCallback(
    (name: string, initialTrack?: MusicTrack) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const newPl: UserPlaylist = {
        id: `pl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: trimmed,
        createdAt: Date.now(),
        tracks: initialTrack ? [initialTrack] : [],
      };
      setPlaylists((prev) => [newPl, ...prev]);
      showToast(`Created playlist "${trimmed}"`);
    },
    [showToast]
  );

  const handleDeletePlaylist = useCallback(
    (playlistId: string) => {
      setPlaylists((prev) => prev.filter((p) => p.id !== playlistId));
      showToast('Playlist removed');
    },
    [showToast]
  );

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable;
      if (typing) return;

      if (e.code === 'Space' && currentTrack) {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === '/') {
        e.preventDefault();
        setNavTab('search');
        window.setTimeout(() => searchInputRef.current?.focus(), 60);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [currentTrack, handleTogglePlay]);

  const heroTrack = homeData?.featured?.[0] || homeData?.trending?.[0] || null;
  const heroQueue = homeData?.featured || homeData?.trending || [];
  const quickPickTracks = useMemo(() => {
    if (!homeData) return [];
    const mixed: MusicTrack[] = [];
    const a = homeData.indianMusic || [];
    const b = homeData.phonk || [];
    const c = homeData.trending || [];
    const maxLen = Math.max(a.length, b.length, c.length);
    for (let i = 0; i < maxLen; i += 1) {
      if (a[i]) mixed.push(a[i]);
      if (b[i]) mixed.push(b[i]);
      if (c[i]) mixed.push(c[i]);
    }
    return dedupeTracks(mixed);
  }, [homeData]);

  const handleEngineError = useCallback(
    (code: number) => {
      // YouTube error 101 / 150 means owner disallowed embed — skip up to 2 times then pause gently
      if (code === 101 || code === 150 || code === 100) {
        if (autoSkipCountRef.current < 2) {
          autoSkipCountRef.current += 1;
          showToast('Track unavailable here — skipping next');
          if (currentTrack && queue.length > 0) {
            const idx = queue.findIndex((t) => t.id === currentTrack.id);
            const nextIdx = getNextTrackIndex({
              currentIndex: idx,
              queueLength: queue.length,
              repeatMode,
              shuffle,
            });
            if (nextIdx >= 0 && queue[nextIdx]) {
              playTrack(queue[nextIdx], queue, true);
              return;
            }
          }
        }
        setIsPlaying(false);
        setIsBuffering(false);
        showToast('Playback restricted on this track');
      }
    },
    [currentTrack, queue, repeatMode, shuffle, playTrack, showToast]
  );

  const navItems: Array<{ id: NavTab; label: string; icon: typeof Compass }> = [
    { id: 'discover', label: 'Discover', icon: Compass },
    { id: 'search', label: 'Search', icon: Search },
    { id: 'library', label: 'Library', icon: Library },
  ];

  const showSongs = searchFilter === 'all' || searchFilter === 'song';
  const showVideos = searchFilter === 'all' || searchFilter === 'video';
  const showAlbums = searchFilter === 'all' || searchFilter === 'album';
  const showArtists = searchFilter === 'all' || searchFilter === 'artist';

  return (
    <div className="relative min-h-screen overflow-x-hidden text-slate-900 transition-colors duration-300 dark:text-slate-100">
      {/* Optical architectural backdrop (static, zero neon glow) */}
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
        <img
          src={BACKDROP_URL}
          alt=""
          className="h-full w-full object-cover object-center opacity-90 transition-opacity duration-500 dark:opacity-35"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#eef1f5]/24 via-[#eef1f5]/42 to-[#e7ecf2]/66 dark:from-[#0c0f14]/65 dark:via-[#0c0f14]/76 dark:to-[#090c10]/90" />
      </div>

      {/* Hidden background audio engine — docks inline inside NowPlayingSheet when Video tab is active */}
      <YouTubeAudioEngine
        videoId={currentTrack?.id || null}
        initialPosition={initialResumePosRef.current}
        isPlaying={isPlaying}
        volume={volume}
        muted={muted}
        dockRect={nowPlayingOpen && showVideo ? videoSlotRect : null}
        engineRef={engineRef}
        onTimeUpdate={(cur, dur) => {
          setCurrentTime(cur);
          setDuration(dur);
        }}
        onPlayStateChange={(playing, buffering) => {
          setIsPlaying(playing);
          setIsBuffering(buffering);
        }}
        onEnded={handleNext}
        onError={handleEngineError}
      />

      {/* Top Bar Contract: 3 clean zones (Brand — Nav — Single Action) */}
      <header className="sticky top-0 z-30 border-b border-slate-900/6 bg-[#eef1f5]/60 backdrop-blur-2xl dark:border-white/8 dark:bg-[#0e1116]/65">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-8 px-4 md:h-16 md:px-6">
          {/* Zone 1: Single wordmark */}
          <button
            type="button"
            onClick={() => setNavTab('discover')}
            className="font-display text-xl font-semibold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-slate-900 dark:text-white dark:focus-visible:outline-white"
          >
            Clair
          </button>

          {/* Zone 2: Primary nav with sliding liquid capsule */}
          <nav
            className="liquid-glass-subtle hidden items-center gap-1 rounded-full p-1 md:flex"
            aria-label="Primary"
          >
            {navItems.map((item) => {
              const active = navTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setNavTab(item.id);
                    if (item.id === 'search') {
                      window.setTimeout(() => searchInputRef.current?.focus(), 80);
                    }
                  }}
                  className={`relative z-10 flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[14px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'text-slate-900 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="top-nav-lens"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 -z-10 rounded-full bg-white shadow-sm dark:bg-slate-800"
                    />
                  )}
                  <item.icon className="h-4 w-4" aria-hidden="true" />
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Install (when eligible) + theme action */}
          <div className="flex shrink-0 items-center gap-2">
            <PWAInstallButton />
            <motion.button
              whileTap={{ scale: 0.9 }}
              type="button"
              onClick={() => setDarkMode((prev) => !prev)}
              className="liquid-glass-subtle flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-800 transition-colors hover:bg-white/60 dark:text-slate-200 dark:hover:bg-white/10"
              aria-label={darkMode ? 'Switch to light glass theme' : 'Switch to dark glass theme'}
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </motion.button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main
        className={`mx-auto max-w-6xl px-4 pt-6 md:px-6 md:pt-8 ${
          currentTrack ? 'pb-44 md:pb-36' : 'pb-28 md:pb-16'
        }`}
      >
        <AnimatePresence mode="wait">
          {/* DISCOVER VIEW */}
          {navTab === 'discover' && (
            <motion.section
              key="discover"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-10"
            >
              {/* Dominant Hero Card */}
              {homeLoading ? (
                <div className="liquid-glass h-[260px] animate-pulse rounded-[28px] md:h-[300px]" />
              ) : homeError ? (
                <LiquidSurface className="liquid-glass flex flex-col items-center justify-center gap-3 rounded-[28px] px-6 py-14 text-center">
                  <AlertCircle className="h-7 w-7 text-slate-600 dark:text-slate-400" />
                  <p className="text-sm text-slate-700 dark:text-slate-300">{homeError}</p>
                  <button
                    type="button"
                    onClick={loadHomeFeed}
                    className="mt-1 rounded-full bg-slate-900 px-5 py-2 text-[13px] font-medium text-white dark:bg-white dark:text-slate-950"
                  >
                    Try again
                  </button>
                </LiquidSurface>
              ) : heroTrack ? (
                <LiquidSurface className="liquid-glass rounded-[30px] p-5 md:p-8">
                  <div className="relative z-10 grid grid-cols-1 items-center gap-6 md:grid-cols-12 md:gap-10">
                    <div className="flex justify-center md:col-span-4 md:block">
                      <button
                        type="button"
                        onClick={() => playTrack(heroTrack, heroQueue)}
                        className="group relative block w-full max-w-[260px] overflow-hidden rounded-[24px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-slate-900 dark:focus-visible:outline-white sm:max-w-[280px] md:max-w-none"
                        aria-label={`Play featured track ${heroTrack.title}`}
                      >
                        <SmartArtwork
                          src={heroTrack.thumbnailHd || heroTrack.thumbnail}
                          fallbackSrc={heroTrack.thumbnailFallback}
                          seed={heroTrack.id}
                          alt={heroTrack.title}
                          loading="eager"
                          rounded="rounded-[24px]"
                          className="aspect-square w-full shadow-lg transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                        />
                      </button>
                    </div>

                    <div className="md:col-span-8">
                      <p className="text-[13px] font-medium text-slate-600 dark:text-slate-400">
                        Featured listen
                      </p>
                      <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-slate-900 text-balance dark:text-white md:text-5xl">
                        {heroTrack.title}
                      </h1>
                      <p className="mt-2.5 text-[15px] text-slate-600 dark:text-slate-300 md:text-base">
                        {heroTrack.artist}
                        {heroTrack.album ? ` · ${heroTrack.album}` : ''}
                        {heroTrack.duration ? ` · ${heroTrack.duration}` : ''}
                      </p>

                      <div className="mt-6 flex flex-wrap items-center gap-3">
                        <motion.button
                          whileTap={{ scale: 0.94 }}
                          transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                          type="button"
                          onClick={() => playTrack(heroTrack, heroQueue)}
                          className="inline-flex h-12 items-center gap-2 rounded-full bg-slate-900 px-6 text-[14px] font-medium text-white shadow-sm whitespace-nowrap shrink-0 transition-transform hover:scale-[1.02] dark:bg-white dark:text-slate-950"
                        >
                          <Play className="h-4 w-4 fill-current" />
                          Play now
                        </motion.button>
                        <motion.button
                          whileTap={{ scale: 0.94 }}
                          type="button"
                          onClick={() => handleToggleLike(heroTrack)}
                          className="liquid-glass-subtle inline-flex h-12 items-center gap-2 rounded-full px-5 text-[14px] font-medium text-slate-800 whitespace-nowrap shrink-0 hover:bg-white/60 dark:text-slate-100 dark:hover:bg-white/10"
                        >
                          <Heart
                            className={`h-4 w-4 ${
                              likedIds.has(heroTrack.id)
                                ? 'fill-rose-600 text-rose-600 dark:fill-rose-400 dark:text-rose-400'
                                : ''
                            }`}
                          />
                          {likedIds.has(heroTrack.id) ? 'Saved' : 'Save'}
                        </motion.button>
                        <motion.button
                          whileTap={{ scale: 0.94 }}
                          type="button"
                          onClick={() => {
                            setNavTab('search');
                            window.setTimeout(() => searchInputRef.current?.focus(), 80);
                          }}
                          className="inline-flex h-12 items-center gap-2 rounded-full px-4 text-[14px] font-medium text-slate-700 whitespace-nowrap shrink-0 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white"
                        >
                          <Search className="h-4 w-4" />
                          Search catalog
                        </motion.button>
                      </div>
                    </div>
                  </div>
                </LiquidSurface>
              ) : null}

              {/* Liquid-Touch Quick Picks Shelf */}
              {quickPickTracks.length > 0 && (
                <QuickPicksSection
                  tracks={quickPickTracks}
                  currentTrackId={currentTrack?.id || null}
                  isPlaying={isPlaying}
                  likedIds={likedIds}
                  onPlayTrack={(t, q) => playTrack(t, q)}
                  onToggleLike={handleToggleLike}
                  onPlayAll={() => {
                    if (quickPickTracks[0]) {
                      setShuffle(false);
                      playTrack(quickPickTracks[0], quickPickTracks);
                    }
                  }}
                  onShufflePlay={() => {
                    if (quickPickTracks.length === 0) return;
                    const randomIdx = Math.floor(Math.random() * quickPickTracks.length);
                    setShuffle(true);
                    playTrack(quickPickTracks[randomIdx], quickPickTracks);
                  }}
                />
              )}

              {/* Indian Music Shelf */}
              {homeData && homeData.indianMusic && homeData.indianMusic.length > 0 && (
                <section aria-label="Indian music">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-[12px] font-medium text-slate-500 dark:text-slate-400">
                        Hindi and Punjabi hits
                      </p>
                      <h2 className="font-display text-xl font-semibold tracking-tight text-slate-900 dark:text-white md:text-2xl">
                        Indian music
                      </h2>
                    </div>
                    <div className="flex items-center gap-2">
                      <motion.button
                        whileTap={{ scale: 0.93 }}
                        type="button"
                        onClick={() => {
                          const list = homeData.indianMusic;
                          if (!list.length) return;
                          const idx = Math.floor(Math.random() * list.length);
                          setShuffle(true);
                          playTrack(list[idx], list);
                        }}
                        className="liquid-glass-subtle inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium text-slate-800 whitespace-nowrap shrink-0 transition-colors hover:bg-white/60 dark:text-slate-100 dark:hover:bg-white/10"
                        aria-label="Shuffle Indian music"
                      >
                        <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
                        Shuffle
                      </motion.button>
                      <motion.button
                        whileTap={{ scale: 0.93 }}
                        type="button"
                        onClick={() => {
                          if (homeData.indianMusic[0]) {
                            setShuffle(false);
                            playTrack(homeData.indianMusic[0], homeData.indianMusic);
                          }
                        }}
                        className="inline-flex h-9 items-center gap-1.5 rounded-full bg-slate-900 px-4 text-[13px] font-medium text-white whitespace-nowrap shrink-0 transition-transform hover:scale-[1.02] dark:bg-white dark:text-slate-950"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                        Play all
                      </motion.button>
                    </div>
                  </div>
                  <div className="liquid-glass rounded-[26px] p-2 sm:p-3">
                    <div className="grid grid-cols-1 gap-0.5 lg:grid-cols-2 lg:gap-x-4">
                      {homeData.indianMusic.slice(0, 10).map((track, idx) => (
                        <TrackRow
                          key={track.id}
                          track={track}
                          index={idx}
                          isCurrent={currentTrack?.id === track.id}
                          isPlaying={isPlaying}
                          isLiked={likedIds.has(track.id)}
                          onPlay={() => playTrack(track, homeData.indianMusic)}
                          onToggleLike={() => handleToggleLike(track)}
                          onAddToPlaylist={() => setPlaylistTargetTrack(track)}
                        />
                      ))}
                    </div>
                  </div>
                </section>
              )}

              {/* Phonk HD Card Shelf */}
              {homeData && homeData.phonk && homeData.phonk.length > 0 && (
                <MusicCardShelf
                  eyebrow="Drift and Brazilian phonk"
                  title="Phonk"
                  tracks={homeData.phonk}
                  currentTrackId={currentTrack?.id || null}
                  isPlaying={isPlaying}
                  likedIds={likedIds}
                  onPlayTrack={(t, q) => playTrack(t, q)}
                  onToggleLike={handleToggleLike}
                  onPlayAll={() => {
                    if (homeData.phonk[0]) {
                      setShuffle(false);
                      playTrack(homeData.phonk[0], homeData.phonk);
                    }
                  }}
                  onShufflePlay={() => {
                    const list = homeData.phonk;
                    if (!list.length) return;
                    const idx = Math.floor(Math.random() * list.length);
                    setShuffle(true);
                    playTrack(list[idx], list);
                  }}
                />
              )}

              {/* New Albums & Singles Shelf */}
              {homeData && homeData.newAlbums.length > 0 && (
                <div>
                  <div className="mb-4 flex items-baseline justify-between">
                    <h2 className="font-display text-xl font-semibold tracking-tight text-slate-900 dark:text-white md:text-2xl">
                      New releases
                    </h2>
                    <span className="text-[13px] text-slate-500 dark:text-slate-400">
                      Albums and singles
                    </span>
                  </div>
                  <div className="clean-scroll -mx-4 flex gap-4 overflow-x-auto px-4 pb-3 md:mx-0 md:px-0">
                    {homeData.newAlbums.map((album) => (
                      <motion.button
                        key={album.id}
                        whileTap={{ scale: 0.96 }}
                        type="button"
                        onClick={() => setSelectedAlbum(album)}
                        className="group w-[164px] shrink-0 text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-slate-900 dark:focus-visible:outline-white sm:w-[186px]"
                      >
                        <LiquidSurface className="liquid-glass rounded-[22px] p-2 transition-transform duration-300 ease-out group-hover:-translate-y-1">
                          <SmartArtwork
                            src={album.thumbnailHd || album.thumbnail}
                            fallbackSrc={album.thumbnailFallback}
                            seed={album.id}
                            alt={album.title}
                            rounded="rounded-[16px]"
                            className="aspect-square w-full"
                          />
                        </LiquidSurface>
                        <div className="mt-2.5 truncate px-1 font-display text-[14px] font-semibold text-slate-900 dark:text-white">
                          {album.title}
                        </div>
                        <div className="truncate px-1 text-[13px] text-slate-600 dark:text-slate-400">
                          {album.artist}
                          {album.year ? ` · ${album.year}` : ''}
                        </div>
                      </motion.button>
                    ))}
                  </div>
                </div>
              )}

              {/* Trending Songs List */}
              {homeData && homeData.trending.length > 0 && (
                <div>
                  <div className="mb-4 flex items-baseline justify-between">
                    <h2 className="font-display text-xl font-semibold tracking-tight text-slate-900 dark:text-white md:text-2xl">
                      Trending now
                    </h2>
                    <span className="text-[13px] text-slate-500 dark:text-slate-400">
                      Updated from YouTube Music
                    </span>
                  </div>
                  <div className="liquid-glass rounded-[26px] p-2 sm:p-3">
                    <div className="grid grid-cols-1 gap-0.5 lg:grid-cols-2 lg:gap-x-4">
                      {homeData.trending.slice(0, 10).map((track, idx) => (
                        <TrackRow
                          key={track.id}
                          track={track}
                          index={idx}
                          isCurrent={currentTrack?.id === track.id}
                          isPlaying={isPlaying}
                          isLiked={likedIds.has(track.id)}
                          onPlay={() => playTrack(track, homeData.trending)}
                          onToggleLike={() => handleToggleLike(track)}
                          onAddToPlaylist={() => setPlaylistTargetTrack(track)}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Music Videos HD Grid */}
              {homeData && homeData.newVideos.length > 0 && (
                <div>
                  <div className="mb-4 flex items-baseline justify-between">
                    <h2 className="font-display text-xl font-semibold tracking-tight text-slate-900 dark:text-white md:text-2xl">
                      Featured videos
                    </h2>
                    <span className="text-[13px] text-slate-500 dark:text-slate-400">
                      High-resolution artwork
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {homeData.newVideos.slice(0, 6).map((video) => (
                      <motion.button
                        key={video.id}
                        whileTap={{ scale: 0.97 }}
                        type="button"
                        onClick={() => {
                          playTrack(video, homeData.newVideos);
                          setShowVideo(true);
                          setNowPlayingInitialTab('queue');
                          setNowPlayingOpen(true);
                        }}
                        className="group text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-slate-900 dark:focus-visible:outline-white"
                      >
                        <LiquidSurface className="liquid-glass rounded-[22px] p-2 transition-transform duration-300 ease-out group-hover:-translate-y-1">
                          <div className="relative">
                            <SmartArtwork
                              src={video.thumbnailHd || video.thumbnail}
                              fallbackSrc={video.thumbnailFallback}
                              seed={video.id}
                              alt={video.title}
                              rounded="rounded-[16px]"
                              className="aspect-video w-full"
                            />
                            <div className="absolute inset-0 flex items-center justify-center rounded-[16px] bg-slate-950/20 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
                              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white/90 text-slate-950 shadow-md">
                                <Play className="ml-0.5 h-5 w-5 fill-current" />
                              </span>
                            </div>
                          </div>
                        </LiquidSurface>
                        <div className="mt-2.5 truncate px-1 font-display text-[15px] font-semibold text-slate-900 dark:text-white">
                          {video.title}
                        </div>
                        <div className="truncate px-1 text-[13px] text-slate-600 dark:text-slate-400">
                          {video.artist}
                          {video.views ? ` · ${video.views}` : ''}
                        </div>
                      </motion.button>
                    ))}
                  </div>
                </div>
              )}
            </motion.section>
          )}

          {/* SEARCH VIEW */}
          {navTab === 'search' && (
            <motion.section
              key="search"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-6"
            >
              <div>
                <h1 className="font-display text-3xl font-semibold tracking-tight text-slate-900 dark:text-white">
                  Search
                </h1>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  Songs, albums, artists, and videos directly from YouTube Music
                </p>
              </div>

              {/* Liquid Glass Search Input */}
              <div className="relative">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    executeSearch(searchInput, searchFilter);
                  }}
                  className="liquid-glass-strong flex items-center gap-3 rounded-2xl px-4 py-2.5"
                >
                  <Search className="h-5 w-5 shrink-0 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                  <label htmlFor="ytmusic-search" className="sr-only">
                    Search YouTube Music
                  </label>
                  <input
                    id="ytmusic-search"
                    ref={searchInputRef}
                    type="text"
                    inputMode="search"
                    enterKeyHint="search"
                    value={searchInput}
                    onFocus={() => setShowSuggestions(true)}
                    onBlur={() => window.setTimeout(() => setShowSuggestions(false), 160)}
                    onChange={(e) => {
                      setSearchInput(e.target.value);
                      setShowSuggestions(true);
                    }}
                    placeholder="Search tracks, albums, or artists"
                    className="min-w-0 flex-1 bg-transparent text-[15px] text-slate-900 placeholder:text-slate-500 focus:outline-none dark:text-white dark:placeholder:text-slate-400"
                  />
                  {searchInput && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchInput('');
                        setSuggestions([]);
                        searchInputRef.current?.focus();
                      }}
                      className="flex h-8 w-8 items-center justify-center rounded-full text-slate-500 hover:bg-slate-900/6 dark:hover:bg-white/10"
                      aria-label="Clear search"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                  <motion.button
                    whileTap={{ scale: 0.94 }}
                    type="submit"
                    className="h-9 shrink-0 rounded-xl bg-slate-900 px-4 text-[13px] font-medium text-white whitespace-nowrap dark:bg-white dark:text-slate-950"
                  >
                    Search
                  </motion.button>
                </form>

                {/* Live suggestions dropdown */}
                <AnimatePresence>
                  {showSuggestions && suggestions.length > 0 && (
                    <motion.ul
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 4 }}
                      transition={{ duration: 0.16 }}
                      className="liquid-glass-strong absolute left-0 right-0 top-[calc(100%+8px)] z-30 overflow-hidden rounded-2xl p-1.5"
                      role="listbox"
                      aria-label="Search suggestions"
                    >
                      {suggestions.map((sug) => (
                        <li key={sug}>
                          <button
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              executeSearch(sug, searchFilter);
                            }}
                            className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm text-slate-800 hover:bg-slate-900/6 dark:text-slate-200 dark:hover:bg-white/10"
                          >
                            <Search className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                            <span className="truncate">{sug}</span>
                          </button>
                        </li>
                      ))}
                    </motion.ul>
                  )}
                </AnimatePresence>
              </div>

              {/* Filter Tabs with sliding liquid pill */}
              <div className="clean-scroll flex items-center gap-2 overflow-x-auto pb-1">
                <div className="liquid-glass-subtle inline-flex items-center gap-1 rounded-full p-1">
                  {FILTER_OPTIONS.map((opt) => {
                    const active = searchFilter === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          setSearchFilter(opt.value);
                          if (activeQuery) executeSearch(activeQuery, opt.value);
                        }}
                        className={`relative z-10 rounded-full px-4 py-1.5 text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                          active ? 'text-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="search-filter-lens"
                            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                            className="absolute inset-0 -z-10 rounded-full bg-white shadow-sm dark:bg-slate-800"
                          />
                        )}
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Empty state with quick suggestions */}
              {!activeQuery && !searchLoading && (
                <div className="liquid-glass rounded-[26px] p-6">
                  <p className="text-[13px] font-medium text-slate-600 dark:text-slate-400">
                    Quick searches
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {QUICK_SEARCHES.map((term) => (
                      <motion.button
                        key={term}
                        whileTap={{ scale: 0.94 }}
                        type="button"
                        onClick={() => executeSearch(term, searchFilter)}
                        className="liquid-glass-subtle rounded-full px-4 py-2 text-[13px] font-medium text-slate-800 transition-colors hover:bg-white/60 dark:text-slate-200 dark:hover:bg-white/10"
                      >
                        {term}
                      </motion.button>
                    ))}
                  </div>
                </div>
              )}

              {/* Loading skeleton */}
              {searchLoading && (
                <div className="space-y-3">
                  {[0, 1, 2, 3, 4, 5].map((i) => (
                    <div key={i} className="liquid-glass h-16 animate-pulse rounded-2xl" />
                  ))}
                </div>
              )}

              {/* Error */}
              {searchError && !searchLoading && (
                <div className="liquid-glass flex flex-col items-center gap-3 rounded-[26px] p-10 text-center">
                  <AlertCircle className="h-6 w-6 text-slate-500" />
                  <p className="text-sm text-slate-700 dark:text-slate-300">{searchError}</p>
                  <button
                    type="button"
                    onClick={() => executeSearch(activeQuery || searchInput, searchFilter)}
                    className="rounded-full bg-slate-900 px-5 py-2 text-[13px] font-medium text-white dark:bg-white dark:text-slate-950"
                  >
                    Retry
                  </button>
                </div>
              )}

              {/* Search Results */}
              {!searchLoading && !searchError && searchResults && (
                <div className="space-y-8">
                  {showSongs && searchResults.songs.length > 0 && (
                    <div>
                      <h2 className="mb-3 font-display text-lg font-semibold text-slate-900 dark:text-white">
                        Songs
                      </h2>
                      <div className="liquid-glass rounded-[26px] p-2 sm:p-3">
                        <div className="space-y-0.5">
                          {searchResults.songs.map((song, idx) => (
                            <TrackRow
                              key={song.id}
                              track={song}
                              index={idx}
                              isCurrent={currentTrack?.id === song.id}
                              isPlaying={isPlaying}
                              isLiked={likedIds.has(song.id)}
                              onPlay={() => playTrack(song, searchResults.songs)}
                              onToggleLike={() => handleToggleLike(song)}
                              onAddToPlaylist={() => setPlaylistTargetTrack(song)}
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {showAlbums && searchResults.albums.length > 0 && (
                    <div>
                      <h2 className="mb-3 font-display text-lg font-semibold text-slate-900 dark:text-white">
                        Albums
                      </h2>
                      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
                        {searchResults.albums.map((album) => (
                          <motion.button
                            key={album.id}
                            whileTap={{ scale: 0.96 }}
                            type="button"
                            onClick={() => setSelectedAlbum(album)}
                            className="group text-left"
                          >
                            <LiquidSurface className="liquid-glass rounded-[22px] p-2 transition-transform duration-300 group-hover:-translate-y-1">
                              <SmartArtwork
                                src={album.thumbnailHd || album.thumbnail}
                                fallbackSrc={album.thumbnailFallback}
                                seed={album.id}
                                alt={album.title}
                                rounded="rounded-[16px]"
                                className="aspect-square w-full"
                              />
                            </LiquidSurface>
                            <div className="mt-2 truncate px-1 font-display text-[14px] font-semibold text-slate-900 dark:text-white">
                              {album.title}
                            </div>
                            <div className="truncate px-1 text-[13px] text-slate-600 dark:text-slate-400">
                              {album.artist}
                              {album.year ? ` · ${album.year}` : ''}
                            </div>
                          </motion.button>
                        ))}
                      </div>
                    </div>
                  )}

                  {showVideos && searchResults.videos.length > 0 && (
                    <div>
                      <h2 className="mb-3 font-display text-lg font-semibold text-slate-900 dark:text-white">
                        Videos
                      </h2>
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        {searchResults.videos.map((video) => (
                          <motion.button
                            key={video.id}
                            whileTap={{ scale: 0.97 }}
                            type="button"
                            onClick={() => {
                              playTrack(video, searchResults.videos);
                              setShowVideo(true);
                              setNowPlayingInitialTab('queue');
                              setNowPlayingOpen(true);
                            }}
                            className="group text-left"
                          >
                            <LiquidSurface className="liquid-glass rounded-[22px] p-2 transition-transform duration-300 group-hover:-translate-y-1">
                              <SmartArtwork
                                src={video.thumbnailHd || video.thumbnail}
                                fallbackSrc={video.thumbnailFallback}
                                seed={video.id}
                                alt={video.title}
                                rounded="rounded-[16px]"
                                className="aspect-video w-full"
                              />
                            </LiquidSurface>
                            <div className="mt-2 truncate px-1 font-display text-[14px] font-semibold text-slate-900 dark:text-white">
                              {video.title}
                            </div>
                            <div className="truncate px-1 text-[13px] text-slate-600 dark:text-slate-400">
                              {video.artist}
                              {video.duration ? ` · ${video.duration}` : ''}
                            </div>
                          </motion.button>
                        ))}
                      </div>
                    </div>
                  )}

                  {showArtists && searchResults.artists.length > 0 && (
                    <div>
                      <h2 className="mb-3 font-display text-lg font-semibold text-slate-900 dark:text-white">
                        Artists
                      </h2>
                      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                        {searchResults.artists.map((artist) => (
                          <motion.button
                            key={artist.id}
                            whileTap={{ scale: 0.96 }}
                            type="button"
                            onClick={() => executeSearch(artist.name, 'song')}
                            className="group flex flex-col items-center text-center"
                          >
                            <LiquidSurface className="liquid-glass w-full rounded-full p-2 transition-transform duration-300 group-hover:-translate-y-1">
                              <SmartArtwork
                                src={artist.thumbnailHd || artist.thumbnail}
                                seed={artist.id}
                                alt={artist.name}
                                rounded="rounded-full"
                                className="aspect-square w-full"
                              />
                            </LiquidSurface>
                            <div className="mt-2.5 w-full truncate font-display text-[14px] font-semibold text-slate-900 dark:text-white">
                              {artist.name}
                            </div>
                            {artist.subscribers && (
                              <div className="w-full truncate text-[12px] text-slate-500 dark:text-slate-400">
                                {artist.subscribers}
                              </div>
                            )}
                          </motion.button>
                        ))}
                      </div>
                    </div>
                  )}

                  {searchResults.songs.length === 0 &&
                    searchResults.albums.length === 0 &&
                    searchResults.videos.length === 0 &&
                    searchResults.artists.length === 0 && (
                      <div className="liquid-glass rounded-[26px] p-12 text-center">
                        <p className="text-sm text-slate-600 dark:text-slate-400">
                          No results found for “{activeQuery}”. Try a different search.
                        </p>
                      </div>
                    )}
                </div>
              )}
            </motion.section>
          )}

          {/* LIBRARY VIEW */}
          {navTab === 'library' && (
            <motion.section
              key="library"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-6"
            >
              <div>
                <h1 className="font-display text-3xl font-semibold tracking-tight text-slate-900 dark:text-white">
                  Library
                </h1>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  {likedTracks.length} liked · {recentTracks.length} played · {playlists.length} playlists
                </p>
              </div>

              <div className="liquid-glass-subtle inline-flex items-center gap-1 rounded-full p-1">
                {(
                  [
                    { id: 'liked', label: 'Liked', icon: Heart },
                    { id: 'recent', label: 'History', icon: Clock },
                    { id: 'playlists', label: 'Playlists', icon: Disc3 },
                  ] as const
                ).map((tab) => {
                  const active = libraryTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setLibraryTab(tab.id)}
                      className={`relative z-10 flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                        active ? 'text-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="library-tab-lens"
                          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                          className="absolute inset-0 -z-10 rounded-full bg-white shadow-sm dark:bg-slate-800"
                        />
                      )}
                      <tab.icon className="h-3.5 w-3.5" aria-hidden="true" />
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {libraryTab === 'liked' && (
                likedTracks.length === 0 ? (
                  <div className="liquid-glass rounded-[26px] p-12 text-center">
                    <Heart className="mx-auto h-7 w-7 text-slate-400" />
                    <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">
                      Tap the heart on any track to keep it here.
                    </p>
                  </div>
                ) : (
                  <div className="liquid-glass rounded-[26px] p-2 sm:p-3">
                    {likedTracks.map((track, idx) => (
                      <TrackRow
                        key={track.id}
                        track={track}
                        index={idx}
                        isCurrent={currentTrack?.id === track.id}
                        isPlaying={isPlaying}
                        isLiked={true}
                        onPlay={() => playTrack(track, likedTracks)}
                        onToggleLike={() => handleToggleLike(track)}
                        onAddToPlaylist={() => setPlaylistTargetTrack(track)}
                      />
                    ))}
                  </div>
                )
              )}

              {libraryTab === 'recent' && (
                recentTracks.length === 0 ? (
                  <div className="liquid-glass rounded-[26px] p-12 text-center">
                    <Clock className="mx-auto h-7 w-7 text-slate-400" />
                    <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">
                      Tracks you listen to will appear here.
                    </p>
                  </div>
                ) : (
                  <div className="liquid-glass rounded-[26px] p-2 sm:p-3">
                    {recentTracks.map((track, idx) => (
                      <TrackRow
                        key={track.id}
                        track={track}
                        index={idx}
                        isCurrent={currentTrack?.id === track.id}
                        isPlaying={isPlaying}
                        isLiked={likedIds.has(track.id)}
                        onPlay={() => playTrack(track, recentTracks)}
                        onToggleLike={() => handleToggleLike(track)}
                        onAddToPlaylist={() => setPlaylistTargetTrack(track)}
                      />
                    ))}
                  </div>
                )
              )}

              {libraryTab === 'playlists' && (
                <div className="space-y-4">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleCreatePlaylist(newPlaylistName);
                      setNewPlaylistName('');
                    }}
                    className="liquid-glass flex items-center gap-2 rounded-2xl p-2"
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
                      className="min-w-0 flex-1 bg-transparent px-3 py-2 text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none dark:text-white dark:placeholder:text-slate-400"
                    />
                    <motion.button
                      whileTap={{ scale: 0.94 }}
                      type="submit"
                      disabled={!newPlaylistName.trim()}
                      className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-slate-900 px-4 text-[13px] font-medium text-white disabled:opacity-40 dark:bg-white dark:text-slate-950"
                    >
                      <Plus className="h-4 w-4" />
                      Create
                    </motion.button>
                  </form>

                  {playlists.length === 0 ? (
                    <div className="liquid-glass rounded-[26px] p-12 text-center text-sm text-slate-600 dark:text-slate-400">
                      No playlists yet. Create one above or tap + on any track.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      {playlists.map((pl) => (
                        <div key={pl.id} className="liquid-glass rounded-[24px] p-4">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <h3 className="truncate font-display text-lg font-semibold text-slate-900 dark:text-white">
                                {pl.name}
                              </h3>
                              <p className="text-[13px] text-slate-600 dark:text-slate-400">
                                {pl.tracks.length} {pl.tracks.length === 1 ? 'track' : 'tracks'}
                              </p>
                            </div>
                            <div className="flex items-center gap-1">
                              {pl.tracks.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => playTrack(pl.tracks[0], pl.tracks)}
                                  className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-900 text-white dark:bg-white dark:text-slate-950"
                                  aria-label={`Play playlist ${pl.name}`}
                                >
                                  <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleDeletePlaylist(pl.id)}
                                className="flex h-9 w-9 items-center justify-center rounded-full text-slate-500 hover:bg-slate-900/6 hover:text-rose-600 dark:hover:bg-white/10"
                                aria-label={`Delete playlist ${pl.name}`}
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </div>
                          {pl.tracks.length > 0 && (
                            <div className="mt-3 space-y-1 border-t border-slate-900/8 pt-3 dark:border-white/10">
                              {pl.tracks.slice(0, 4).map((t) => (
                                <button
                                  key={t.id}
                                  type="button"
                                  onClick={() => playTrack(t, pl.tracks)}
                                  className="flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left text-[13px] hover:bg-slate-900/5 dark:hover:bg-white/8"
                                >
                                  <SmartArtwork
                                    src={t.thumbnail}
                                    fallbackSrc={t.thumbnailFallback}
                                    seed={t.id}
                                    alt={t.title}
                                    rounded="rounded-lg"
                                    className="h-8 w-8 shrink-0"
                                  />
                                  <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                                    {t.title}
                                  </span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </motion.section>
          )}
        </AnimatePresence>
      </main>

      {/* Floating Mini Player */}
      <AnimatePresence>
        {currentTrack && (
          <MiniPlayerBar
            track={currentTrack}
            isPlaying={isPlaying}
            isBuffering={isBuffering}
            currentTime={currentTime}
            duration={duration}
            volume={volume}
            muted={muted}
            isLiked={likedIds.has(currentTrack.id)}
            showVideo={showVideo}
            onTogglePlay={handleTogglePlay}
            onPrev={handlePrev}
            onNext={handleNext}
            onSeek={handleSeek}
            onVolumeChange={(v) => {
              setVolume(v);
              if (muted && v > 0) setMuted(false);
            }}
            onToggleMute={() => setMuted((m) => !m)}
            onToggleLike={() => handleToggleLike(currentTrack)}
            onToggleVideo={() => {
              setShowVideo(true);
              setNowPlayingInitialTab('queue');
              setNowPlayingOpen(true);
            }}
            onExpand={() => {
              setShowVideo(currentTrack.kind === 'video');
              setNowPlayingInitialTab('queue');
              setNowPlayingOpen(true);
            }}
            onOpenQueue={() => {
              setNowPlayingInitialTab('queue');
              setNowPlayingOpen(true);
            }}
          />
        )}
      </AnimatePresence>

      {/* Floating Mobile Liquid-Touch Navigation Dock */}
      <MobileLiquidNav
        items={navItems}
        activeTab={navTab}
        onSelect={(tab) => {
          setNavTab(tab);
          if (tab === 'search') {
            window.setTimeout(() => searchInputRef.current?.focus(), 80);
          }
        }}
      />

      {/* Expandable Full-Screen Now Playing Sheet */}
      {currentTrack && (
        <NowPlayingSheet
          open={nowPlayingOpen}
          initialTab={nowPlayingInitialTab}
          track={currentTrack}
          queue={queue}
          isPlaying={isPlaying}
          isBuffering={isBuffering}
          currentTime={currentTime}
          duration={duration}
          volume={volume}
          muted={muted}
          shuffle={shuffle}
          repeatMode={repeatMode}
          isLiked={likedIds.has(currentTrack.id)}
          showVideo={showVideo}
          onClose={() => setNowPlayingOpen(false)}
          onTogglePlay={handleTogglePlay}
          onPrev={handlePrev}
          onNext={handleNext}
          onSeek={handleSeek}
          onVolumeChange={(v) => {
            setVolume(v);
            if (muted && v > 0) setMuted(false);
          }}
          onToggleMute={() => setMuted((m) => !m)}
          onToggleShuffle={() => setShuffle((s) => !s)}
          onCycleRepeat={() =>
            setRepeatMode((m) => (m === 'off' ? 'all' : m === 'all' ? 'one' : 'off'))
          }
          onToggleLike={() => handleToggleLike(currentTrack)}
          onToggleVideo={(next) =>
            setShowVideo((prev) => (typeof next === 'boolean' ? next : !prev))
          }
          onVideoSlotChange={setVideoSlotRect}
          onSelectQueueTrack={(t) => playTrack(t, queue)}
          onAddToPlaylist={(t) => setPlaylistTargetTrack(t)}
        />
      )}

      {/* Album Tracklist Modal */}
      <AlbumModal
        album={selectedAlbum}
        currentTrackId={currentTrack?.id || null}
        isPlaying={isPlaying}
        likedIds={likedIds}
        onClose={() => setSelectedAlbum(null)}
        onPlayTrack={(t, q) => {
          playTrack(t, q);
          setSelectedAlbum(null);
        }}
        onToggleLike={handleToggleLike}
        onAddToPlaylist={(t) => setPlaylistTargetTrack(t)}
      />

      {/* Playlist Picker Modal */}
      <PlaylistPickerModal
        track={playlistTargetTrack}
        playlists={playlists}
        onClose={() => setPlaylistTargetTrack(null)}
        onAddTrack={handleAddTrackToPlaylist}
        onCreatePlaylist={(name, t) => handleCreatePlaylist(name, t)}
      />

      {/* Quiet Offline Indicator */}
      <AnimatePresence>
        {!isOnline && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            className="liquid-glass-strong pointer-events-none fixed left-1/2 top-20 z-[72] flex -translate-x-1/2 items-center gap-2 rounded-full px-4 py-1.5 text-[12.5px] font-medium text-slate-900 whitespace-nowrap dark:text-white"
            role="status"
            aria-live="polite"
          >
            <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
            Offline — showing cached music
          </motion.div>
        )}
      </AnimatePresence>

      {/* Quiet Toast Feedback */}
      <AnimatePresence>
        {toastMsg && (
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            className="liquid-glass-strong pointer-events-none fixed left-1/2 top-20 z-[70] -translate-x-1/2 rounded-full px-5 py-2 text-[13px] font-medium text-slate-900 whitespace-nowrap dark:text-white"
            role="status"
            aria-live="polite"
          >
            {toastMsg}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
