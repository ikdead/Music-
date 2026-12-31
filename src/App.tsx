import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { motion, AnimatePresence, MotionConfig } from 'framer-motion';
import {
  Search,
  Compass,
  Library,
  BarChart3,
  User as UserIcon,
  Play,
  Heart,
  Sun,
  Moon,
  X,
  AlertCircle,
  Shuffle,
  WifiOff,
  Cloud,
  MoreVertical,
  ArrowUpRight,
  Flame,
  Music2,
  Disc3,
  Radio,
  Headphones,
  Plus,
} from 'lucide-react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import type {
  AppSettings,
  LibraryTab,
  MusicAlbum,
  MusicHomeData,
  MusicTrack,
  NavTab,
  PlayEvent,
  RepeatMode,
  SearchFilter,
  SearchResultsData,
  SharedInsightPayload,
  UserPlaylist,
} from './types/music';
import { dedupeTracks, getNextTrackIndex, getPrevTrackIndex } from './utils/musicHelpers';
import {
  DEFAULT_SETTINGS,
  buildLyraBackupPayload,
  buildPlaylistShareUrl,
  decodeSharedInsight,
  decodeSharedPlaylist,
  filterOutBlockedTracks,
  isTrackBlocked,
  parseLyraBackupJson,
  toggleLikedTrack,
  toggleSavedTrack,
} from './utils/lyraLogic';
import { clampResumeSeconds, primeBackgroundAudio } from './utils/backgroundAudio';
import { downloadJsonFile, saveTrackToLyraMusicFolder } from './utils/localStorageFolder';
import { getLanguageMeta, getTranslations } from './i18n/translations';
import { TAB_VIEW_MOTION } from './utils/motionPresets';
import { SmartArtwork } from './components/SmartArtwork';
import { LiquidSurface } from './components/LiquidSurface';
import { TrackRow } from './components/TrackRow';
import { MiniPlayerBar } from './components/MiniPlayerBar';
import { NowPlayingSheet } from './components/NowPlayingSheet';
import { AlbumModal } from './components/AlbumModal';
import { PlaylistPickerModal } from './components/PlaylistPickerModal';
import {
  YouTubeAudioEngine,
  type AudioEngineHandle,
  type VideoSlotRect,
} from './components/YouTubeAudioEngine';
import { MobileLiquidNav } from './components/MobileLiquidNav';
import { DiscoverHomeView } from './components/DiscoverHomeView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { TrackMenuSheet } from './components/TrackMenuSheet';
import { AudioEffectsModal } from './components/AudioEffectsModal';
import { PlaylistImporterModal } from './components/PlaylistImporterModal';
import { SharedInsightModal, SharedPlaylistModal } from './components/SharedLinkModals';
import { SleepTimerModal } from './components/SleepTimerModal';
import { LibraryView } from './components/LibraryView';
import { InsightsView } from './components/InsightsView';
import { ProfileView } from './components/ProfileView';
import { useMediaSession } from './hooks/useMediaSession';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { auth, googleProvider, testFirestoreConnection } from './firebase/config';
import {
  deletePlaylistFromCloud,
  ensureUserProfile,
  fetchUserCloudLibrary,
  logPlayHistoryToCloud,
  pushFullLibraryToCloud,
  syncPlaylistToCloud,
  syncTrackToggle,
} from './firebase/syncService';

const BACKDROP_URL = '/src/assets/images/pearl_glass_backdrop_1798658198563.jpg';

const STORAGE_KEYS = {
  liked: 'lyra_liked_tracks_v1',
  saved: 'lyra_saved_tracks_v1',
  recent: 'lyra_recent_tracks_v1',
  blocked: 'lyra_blocked_tracks_v1',
  playlists: 'lyra_playlists_v1',
  playHistory: 'lyra_play_history_v1',
  settings: 'lyra_settings_v1',
  theme: 'lyra_theme_v1',
  volume: 'lyra_volume_v1',
  lastTrack: 'lyra_last_track_v1',
  lastPosition: 'lyra_last_position_v1',
};

const LEGACY_KEYS: Partial<Record<keyof typeof STORAGE_KEYS, string>> = {
  liked: 'clair_liked_tracks_v1',
  recent: 'clair_recent_tracks_v1',
  playlists: 'clair_playlists_v1',
  theme: 'clair_theme_v1',
  volume: 'clair_volume_v1',
  lastTrack: 'clair_last_track_v1',
  lastPosition: 'clair_last_position_v1',
};

const QUICK_SEARCHES = [
  { label: 'Arijit Singh', subtitle: 'Soulful vocals & Bollywood', icon: Music2 },
  { label: 'Punjabi hits', subtitle: 'High-energy chart toppers', icon: Flame },
  { label: 'Anirudh', subtitle: 'Cinema scores & mass beats', icon: Disc3 },
  { label: 'Drift phonk', subtitle: 'Night drive bass & cowbell', icon: Radio },
  { label: 'Brazilian phonk', subtitle: 'Club rhythms & viral edits', icon: Headphones },
  { label: 'Kordhell', subtitle: 'Dark electronic anthems', icon: Flame },
];

const FILTER_OPTIONS: Array<{ value: SearchFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'song', label: 'Songs' },
  { value: 'video', label: 'Videos' },
  { value: 'album', label: 'Albums' },
  { value: 'artist', label: 'Artists' },
];

function readJsonStorage<T>(key: string, fallback: T, legacyKey?: string): T {
  try {
    const raw = window.localStorage.getItem(key) ?? (legacyKey ? window.localStorage.getItem(legacyKey) : null);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [navTab, setNavTab] = useState<NavTab>('discover');
  const [libraryTab, setLibraryTab] = useState<LibraryTab>('liked');
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved =
        window.localStorage.getItem(STORAGE_KEYS.theme) ??
        window.localStorage.getItem(LEGACY_KEYS.theme || '');
      return saved === 'dark';
    } catch {
      return false;
    }
  });

  const [settings, setSettings] = useState<AppSettings>(() => {
    const stored = readJsonStorage<Partial<AppSettings>>(STORAGE_KEYS.settings, {});
    return { ...DEFAULT_SETTINGS, ...stored };
  });

  const t = useMemo(() => getTranslations(settings.language), [settings.language]);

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

  // Player state
  const [currentTrack, setCurrentTrack] = useState<MusicTrack | null>(() => {
    const saved = readJsonStorage<MusicTrack | null>(STORAGE_KEYS.lastTrack, null, LEGACY_KEYS.lastTrack);
    return saved && saved.id && saved.title && !saved.isLocalFile ? saved : null;
  });
  const [queue, setQueue] = useState<MusicTrack[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [duration, setDuration] = useState(() => {
    const saved = readJsonStorage<MusicTrack | null>(STORAGE_KEYS.lastTrack, null, LEGACY_KEYS.lastTrack);
    return saved?.durationSeconds || 0;
  });
  const [currentTime, setCurrentTime] = useState(() => {
    const saved = readJsonStorage<MusicTrack | null>(STORAGE_KEYS.lastTrack, null, LEGACY_KEYS.lastTrack);
    if (!saved?.id) return 0;
    const savedPos = readJsonStorage<{ trackId?: string; position?: number } | null>(
      STORAGE_KEYS.lastPosition,
      null,
      LEGACY_KEYS.lastPosition
    );
    if (savedPos?.trackId !== saved.id || typeof savedPos.position !== 'number') return 0;
    return clampResumeSeconds(savedPos.position, saved.durationSeconds || 0);
  });

  const isOnline = useOnlineStatus();
  const [volume, setVolume] = useState<number>(() => {
    const saved = readJsonStorage<number>(STORAGE_KEYS.volume, 0.85, LEGACY_KEYS.volume);
    return Number.isFinite(saved) ? Math.max(0, Math.min(1, saved)) : 0.85;
  });
  const [muted, setMuted] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('off');
  const [nowPlayingOpen, setNowPlayingOpen] = useState(false);
  const [nowPlayingInitialTab, setNowPlayingInitialTab] = useState<'queue' | 'lyrics'>('queue');
  const [showVideo, setShowVideo] = useState(false);
  const [videoSlotRect, setVideoSlotRect] = useState<VideoSlotRect | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Sleep Timer state
  const [sleepDeadlineMs, setSleepDeadlineMs] = useState<number | null>(null);
  const [sleepRemainingMs, setSleepRemainingMs] = useState(0);
  const [sleepEndOfTrack, setSleepEndOfTrack] = useState(false);

  // Modals & sheets
  const [selectedAlbum, setSelectedAlbum] = useState<MusicAlbum | null>(null);
  const [playlistTargetTrack, setPlaylistTargetTrack] = useState<MusicTrack | null>(null);
  const [menuTargetTrack, setMenuTargetTrack] = useState<MusicTrack | null>(null);
  const [effectsOpen, setEffectsOpen] = useState(false);
  const [sleepModalOpen, setSleepModalOpen] = useState(false);
  const [importerOpen, setImporterOpen] = useState(false);
  const [sharedPlaylist, setSharedPlaylist] = useState<UserPlaylist | null>(null);
  const [sharedInsight, setSharedInsight] = useState<SharedInsightPayload | null>(null);

  // Persisted library (Liked & Saved/Downloads are strictly separated!)
  const [likedTracks, setLikedTracks] = useState<MusicTrack[]>(() =>
    readJsonStorage<MusicTrack[]>(STORAGE_KEYS.liked, [], LEGACY_KEYS.liked)
  );
  const [savedTracks, setSavedTracks] = useState<MusicTrack[]>(() =>
    readJsonStorage<MusicTrack[]>(STORAGE_KEYS.saved, [])
  );
  const [recentTracks, setRecentTracks] = useState<MusicTrack[]>(() =>
    readJsonStorage<MusicTrack[]>(STORAGE_KEYS.recent, [], LEGACY_KEYS.recent)
  );
  const [blockedTracks, setBlockedTracks] = useState<MusicTrack[]>(() =>
    readJsonStorage<MusicTrack[]>(STORAGE_KEYS.blocked, [])
  );
  const [playlists, setPlaylists] = useState<UserPlaylist[]>(() =>
    readJsonStorage<UserPlaylist[]>(STORAGE_KEYS.playlists, [], LEGACY_KEYS.playlists)
  );
  const [playHistory, setPlayHistory] = useState<PlayEvent[]>(() =>
    readJsonStorage<PlayEvent[]>(STORAGE_KEYS.playHistory, [])
  );

  const engineRef = useRef<AudioEngineHandle | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const autoSkipCountRef = useRef(0);
  const initialResumePosRef = useRef(currentTime);
  const latestPositionRef = useRef({ trackId: currentTrack?.id || null, time: currentTime, duration });
  latestPositionRef.current = { trackId: currentTrack?.id || null, time: currentTime, duration };
  const lastSavedPosAtRef = useRef(0);
  const lastUpNextReqRef = useRef(0);
  const searchCacheRef = useRef<Map<string, SearchResultsData>>(new Map());
  const upNextCacheRef = useRef<Map<string, MusicTrack[]>>(new Map());
  const [relatedLoading, setRelatedLoading] = useState(false);

  // Firebase Auth & Firestore Cloud Sync state
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<'idle' | 'syncing' | 'synced' | 'error'>('idle');
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [backendHealth, setBackendHealth] = useState<'connected' | 'offline' | 'restricted' | 'checking'>('checking');

  const likedIds = useMemo(() => new Set(likedTracks.map((tr) => tr.id)), [likedTracks]);
  const savedIds = useMemo(() => new Set(savedTracks.map((tr) => tr.id)), [savedTracks]);

  const showToast = useCallback((message: string) => {
    setToastMsg(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 2600);
  }, []);

  const copyOrShareUrl = useCallback(
    async (url: string, label: string) => {
      try {
        if (typeof navigator !== 'undefined' && navigator.share) {
          await navigator.share({ title: label, url });
          return;
        }
      } catch {
        // User cancelled or share unsupported — fall back to clipboard
      }
      try {
        await navigator.clipboard.writeText(url);
        showToast(`${label} copied`);
      } catch {
        showToast('Could not copy link automatically');
      }
    },
    [showToast]
  );

  // Sync deep links (?playlist=... or ?insight=...) on load
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const playlistParam = params.get('playlist');
    const insightParam = params.get('insight');
    let handled = false;
    if (playlistParam) {
      const decoded = decodeSharedPlaylist(playlistParam);
      if (decoded) {
        setSharedPlaylist(decoded);
        handled = true;
      }
    }
    if (insightParam) {
      const decoded = decodeSharedInsight(insightParam);
      if (decoded) {
        setSharedInsight(decoded);
        handled = true;
      }
    }
    if (handled) {
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  // Firebase startup connection check + Auth readiness listener
  useEffect(() => {
    let mounted = true;
    testFirestoreConnection().then((status) => {
      if (mounted) setBackendHealth(status);
    });
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!mounted) return;
      setAuthUser(user);
      setAuthReady(true);
      if (user) {
        setSyncStatus('syncing');
        try {
          await ensureUserProfile(user, settings, darkMode);
          const cloud = await fetchUserCloudLibrary(user.uid);
          if (!mounted) return;
          if (cloud.likedTracks.length > 0) {
            setLikedTracks((prev) => dedupeTracks([...cloud.likedTracks, ...prev]));
          }
          if (cloud.savedTracks.length > 0) {
            setSavedTracks((prev) => dedupeTracks([...cloud.savedTracks, ...prev]));
          }
          if (cloud.blockedTracks.length > 0) {
            setBlockedTracks((prev) => dedupeTracks([...cloud.blockedTracks, ...prev]));
          }
          if (cloud.playlists.length > 0) {
            setPlaylists((prev) => {
              const seen = new Set(cloud.playlists.map((p) => p.id));
              return [...cloud.playlists, ...prev.filter((p) => !seen.has(p.id))];
            });
          }
          if (cloud.playHistory.length > 0) {
            setPlayHistory((prev) => [...cloud.playHistory, ...prev].slice(-1000));
          }
          if (cloud.settings) {
            setSettings((prev) => ({ ...prev, ...cloud.settings }));
          }
          if (typeof cloud.darkMode === 'boolean') {
            setDarkMode(cloud.darkMode);
          }
          setSyncStatus('synced');
          setLastSyncedAt(Date.now());
        } catch {
          if (mounted) setSyncStatus('error');
        }
      } else {
        setSyncStatus('idle');
      }
    });
    return () => {
      mounted = false;
      unsub();
    };
    // Run auth listener once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Theme & Language direction sync
  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      window.localStorage.setItem(STORAGE_KEYS.theme, darkMode ? 'dark' : 'light');
    } catch {
      // Ignore
    }
  }, [darkMode]);

  useEffect(() => {
    const meta = getLanguageMeta(settings.language);
    document.documentElement.lang = meta.code;
    document.documentElement.dir = meta.dir;
    try {
      window.localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
    } catch {
      // Ignore
    }
  }, [settings]);

  // Persist independent library stores
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.liked, JSON.stringify(likedTracks));
    } catch {
      // Ignore
    }
  }, [likedTracks]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.saved,
        JSON.stringify(savedTracks.filter((tr) => !tr.isLocalFile))
      );
    } catch {
      // Ignore
    }
  }, [savedTracks]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.recent, JSON.stringify(recentTracks.slice(0, 60)));
    } catch {
      // Ignore
    }
  }, [recentTracks]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.blocked, JSON.stringify(blockedTracks));
    } catch {
      // Ignore
    }
  }, [blockedTracks]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.playlists, JSON.stringify(playlists));
    } catch {
      // Ignore
    }
  }, [playlists]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.playHistory, JSON.stringify(playHistory.slice(-1000)));
    } catch {
      // Ignore
    }
  }, [playHistory]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.volume, JSON.stringify(volume));
    } catch {
      // Ignore
    }
  }, [volume]);

  // Sleep Timer countdown with smooth 5-second fade-out before pausing
  useEffect(() => {
    if (!sleepDeadlineMs) {
      setSleepRemainingMs(0);
      return;
    }
    const tick = () => {
      const rem = sleepDeadlineMs - Date.now();
      if (rem <= 0) {
        setSleepDeadlineMs(null);
        setSleepRemainingMs(0);
        setIsPlaying(false);
        engineRef.current?.pause();
        engineRef.current?.setEffectiveVolume(volume);
        showToast('Sleep timer paused playback');
        return;
      }
      setSleepRemainingMs(rem);
      if (rem <= 5000) {
        engineRef.current?.setEffectiveVolume(volume * (rem / 5000));
      }
    };
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [sleepDeadlineMs, volume, showToast]);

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

  // Filtered home shelves (blocked tracks never reappear anywhere!)
  const visibleHome = useMemo(() => {
    if (!homeData) return null;
    return {
      featured: filterOutBlockedTracks(homeData.featured || [], blockedTracks),
      indianMusic: filterOutBlockedTracks(homeData.indianMusic || [], blockedTracks),
      phonk: filterOutBlockedTracks(homeData.phonk || [], blockedTracks),
      trending: filterOutBlockedTracks(homeData.trending || [], blockedTracks),
      newVideos: filterOutBlockedTracks(homeData.newVideos || [], blockedTracks),
      newAlbums: homeData.newAlbums || [],
      source: homeData.source,
    };
  }, [homeData, blockedTracks]);

  const quickPickTracks = useMemo(() => {
    if (!visibleHome) return [];
    const mixed: MusicTrack[] = [];
    const a = visibleHome.indianMusic;
    const b = visibleHome.phonk;
    const c = visibleHome.trending;
    const maxLen = Math.max(a.length, b.length, c.length);
    for (let i = 0; i < maxLen; i += 1) {
      if (a[i]) mixed.push(a[i]);
      if (b[i]) mixed.push(b[i]);
      if (c[i]) mixed.push(c[i]);
    }
    return dedupeTracks(mixed);
  }, [visibleHome]);

  // Filtered search results
  const visibleSearchResults = useMemo(() => {
    if (!searchResults) return null;
    return {
      ...searchResults,
      songs: filterOutBlockedTracks(searchResults.songs, blockedTracks),
      videos: filterOutBlockedTracks(searchResults.videos, blockedTracks),
    };
  }, [searchResults, blockedTracks]);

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

  // Execute deep search with instant client cache hit
  const executeSearch = useCallback(async (queryText: string, filter: SearchFilter) => {
    const trimmed = queryText.trim();
    if (!trimmed) return;
    setActiveQuery(trimmed);
    setSearchInput(trimmed);
    setSearchFilter(filter);
    setShowSuggestions(false);
    setNavTab('search');
    setSearchError(null);

    const cacheKey = `${filter}:${trimmed.toLowerCase()}`;
    const cached = searchCacheRef.current.get(cacheKey);
    if (cached) {
      setSearchResults(cached);
      setSearchLoading(false);
      // Silently refresh cache in background without blocking UI
      fetch(`/api/ytmusic/search?q=${encodeURIComponent(trimmed)}&type=${encodeURIComponent(filter)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((fresh: SearchResultsData | null) => {
          if (fresh) {
            searchCacheRef.current.set(cacheKey, fresh);
            setSearchResults(fresh);
          }
        })
        .catch(() => undefined);
      return;
    }

    setSearchLoading(true);
    try {
      const res = await fetch(
        `/api/ytmusic/search?q=${encodeURIComponent(trimmed)}&type=${encodeURIComponent(filter)}`
      );
      if (!res.ok) throw new Error('Search failed');
      const data = (await res.json()) as SearchResultsData;
      searchCacheRef.current.set(cacheKey, data);
      setSearchResults(data);
    } catch {
      setSearchError('Search could not be completed. Please try again.');
    } finally {
      setSearchLoading(false);
    }
  }, []);

  // Instant single-tap play track (fires engine immediately without React render delay)
  const playTrack = useCallback(
    (track: MusicTrack, contextQueue?: MusicTrack[], isAutoSkip = false) => {
      if (!isAutoSkip) autoSkipCountRef.current = 0;
      primeBackgroundAudio();
      initialResumePosRef.current = 0;

      if (!track.isLocalFile) {
        engineRef.current?.playImmediate(track.id, 0);
      }
      engineRef.current?.setEffectiveVolume(volume);

      setCurrentTrack(track);
      setCurrentTime(0);
      setDuration(track.durationSeconds || 0);
      setIsPlaying(true);
      setIsBuffering(true);

      setPlayHistory((prev) => [
        ...prev.slice(-999),
        {
          trackId: track.id,
          title: track.title,
          artist: track.artist,
          durationSeconds: track.durationSeconds || 180,
          timestamp: Date.now(),
        },
      ]);

      if (!track.isLocalFile) {
        try {
          window.localStorage.setItem(
            STORAGE_KEYS.lastPosition,
            JSON.stringify({ trackId: track.id, position: 0 })
          );
        } catch {
          // Ignore
        }
        setRecentTracks((prev) => dedupeTracks([track, ...prev]).slice(0, 60));
      }

      if (contextQueue && contextQueue.length > 0) {
        setQueue(dedupeTracks(filterOutBlockedTracks([track, ...contextQueue], blockedTracks)));
      } else {
        setQueue((prev) => {
          if (prev.some((tr) => tr.id === track.id)) return prev;
          return [track, ...prev];
        });
      }

      if (track.isLocalFile) {
        setRelatedLoading(false);
        return;
      }

      if (authUser) {
        logPlayHistoryToCloud(authUser.uid, {
          trackId: track.id,
          title: track.title,
          artist: track.artist,
          durationSeconds: track.durationSeconds || 180,
          timestamp: Date.now(),
        }).catch(() => undefined);
      }

      // ALWAYS load related Up Next tracks into the queue whenever any song plays!
      const applyRelated = (related: MusicTrack[]) => {
        const cleanRelated = filterOutBlockedTracks(related, blockedTracks);
        if (cleanRelated.length === 0) return;
        setQueue((prev) => dedupeTracks([track, ...cleanRelated, ...prev.filter((tr) => tr.id !== track.id)]));
      };

      const cachedRelated = upNextCacheRef.current.get(track.id);
      if (cachedRelated && cachedRelated.length > 0) {
        setRelatedLoading(false);
        applyRelated(cachedRelated);
        return;
      }

      const reqId = Date.now();
      lastUpNextReqRef.current = reqId;
      setRelatedLoading(true);
      fetch(`/api/ytmusic/upnext/${encodeURIComponent(track.id)}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (lastUpNextReqRef.current !== reqId) return;
          if (!data || !Array.isArray(data.tracks) || data.tracks.length === 0) return;
          const relatedTracks = data.tracks as MusicTrack[];
          upNextCacheRef.current.set(track.id, relatedTracks);
          applyRelated(relatedTracks);
        })
        .catch(() => {
          // Retain current queue cleanly
        })
        .finally(() => {
          if (lastUpNextReqRef.current === reqId) setRelatedLoading(false);
        });
    },
    [blockedTracks, volume, authUser]
  );

  // Instant synchronous Play/Pause toggle (zero late response!)
  const handleTogglePlay = useCallback(() => {
    if (!currentTrack) {
      const starter = visibleHome?.featured?.[0] || visibleHome?.trending?.[0];
      if (starter) playTrack(starter, visibleHome?.featured || visibleHome?.trending);
      return;
    }
    if (!isPlaying) {
      primeBackgroundAudio();
      engineRef.current?.play();
      setIsPlaying(true);
    } else {
      engineRef.current?.pause();
      setIsPlaying(false);
    }
  }, [currentTrack, visibleHome, isPlaying, playTrack]);

  const handleNext = useCallback(
    (fromEnded = false) => {
      if (fromEnded && sleepEndOfTrack) {
        setSleepEndOfTrack(false);
        setIsPlaying(false);
        engineRef.current?.pause();
        showToast('Sleep timer ended after current track');
        return;
      }
      if (!currentTrack || queue.length === 0) return;
      const idx = queue.findIndex((tr) => tr.id === currentTrack.id);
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
    },
    [currentTrack, queue, repeatMode, shuffle, playTrack, sleepEndOfTrack, showToast]
  );

  // forcePrev=true makes single-click Media Session Previous ALWAYS jump straight back
  const handlePrev = useCallback(
    (forcePrev = false) => {
      if (!currentTrack || queue.length === 0) return;
      const idx = queue.findIndex((tr) => tr.id === currentTrack.id);
      if (forcePrev) {
        const target = idx > 0 ? idx - 1 : queue.length - 1;
        if (queue[target]) playTrack(queue[target], queue);
        return;
      }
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
    },
    [currentTrack, queue, currentTime, repeatMode, playTrack]
  );

  const handleSeek = useCallback((seconds: number) => {
    setCurrentTime(seconds);
    engineRef.current?.seekTo(seconds);
  }, []);

  // Persist last active track & position
  useEffect(() => {
    if (!currentTrack || currentTrack.isLocalFile) return;
    try {
      window.localStorage.setItem(STORAGE_KEYS.lastTrack, JSON.stringify(currentTrack));
    } catch {
      // Ignore
    }
  }, [currentTrack]);

  useEffect(() => {
    const persistPosition = (force = false) => {
      const { trackId, time, duration: dur } = latestPositionRef.current;
      if (!trackId || currentTrack?.isLocalFile) return;
      const now = Date.now();
      if (!force && now - lastSavedPosAtRef.current < 5000) return;
      lastSavedPosAtRef.current = now;
      try {
        window.localStorage.setItem(
          STORAGE_KEYS.lastPosition,
          JSON.stringify({ trackId, position: clampResumeSeconds(time, dur) })
        );
      } catch {
        // Ignore
      }
    };

    persistPosition(!isPlaying);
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

  // OS Media Session API — single-click skip for both Next and Previous!
  useMediaSession({
    track: currentTrack,
    isPlaying,
    currentTime,
    duration,
    onPlay: () => {
      if (!currentTrack) return;
      primeBackgroundAudio();
      setIsPlaying(true);
      engineRef.current?.play();
    },
    onPause: () => {
      setIsPlaying(false);
      engineRef.current?.pause();
    },
    onPrev: () => handlePrev(true),
    onNext: () => handleNext(false),
    onSeek: handleSeek,
    onStop: () => {
      setIsPlaying(false);
      engineRef.current?.pause();
      setCurrentTime(0);
      engineRef.current?.seekTo(0);
    },
  });

  // Independent Like toggle (NEVER touches saved/downloaded tracks!)
  const handleToggleLike = useCallback(
    (track: MusicTrack) => {
      setLikedTracks((prev) => {
        const res = toggleLikedTrack(prev, track);
        showToast(res.added ? `Saved "${track.title}" to Liked` : `Removed "${track.title}" from Liked`);
        if (authUser) {
          syncTrackToggle(authUser.uid, 'liked', track, res.added).catch(() => undefined);
        }
        return res.nextLiked;
      });
    },
    [showToast, authUser]
  );

  // Independent Save to LyraMusic toggle (never removes Liked!)
  const handleToggleSaveLocal = useCallback(
    async (track: MusicTrack) => {
      const exists = savedTracks.some((tr) => tr.id === track.id);
      setSavedTracks((prev) => toggleSavedTrack(prev, track).nextSaved);
      if (authUser) {
        syncTrackToggle(authUser.uid, 'saved', track, !exists).catch(() => undefined);
      }
      if (exists) {
        showToast(`Removed "${track.title}" from Saved`);
        return;
      }
      if (settings.saveToLyraMusicFolder) {
        const folderRes = await saveTrackToLyraMusicFolder(track);
        showToast(folderRes.message);
      } else {
        showToast(`Saved "${track.title}" in Lyra library`);
      }
    },
    [savedTracks, settings.saveToLyraMusicFolder, showToast, authUser]
  );

  const handleBlockTrack = useCallback(
    (track: MusicTrack) => {
      setBlockedTracks((prev) => dedupeTracks([track, ...prev]));
      setQueue((prev) => prev.filter((tr) => tr.id !== track.id));
      if (authUser) {
        syncTrackToggle(authUser.uid, 'blocked', track, true).catch(() => undefined);
      }
      if (currentTrack?.id === track.id) {
        handleNext(false);
      }
      showToast(`Blocked "${track.title}"`);
    },
    [currentTrack, handleNext, showToast, authUser]
  );

  const handleUnblockTrack = useCallback(
    (track: MusicTrack) => {
      setBlockedTracks((prev) => prev.filter((tr) => tr.id !== track.id));
      if (authUser) {
        syncTrackToggle(authUser.uid, 'blocked', track, false).catch(() => undefined);
      }
      showToast(`Unblocked "${track.title}"`);
    },
    [showToast, authUser]
  );

  const handleAddTrackToPlaylist = useCallback(
    (playlistId: string, track: MusicTrack) => {
      setPlaylists((prev) =>
        prev.map((pl) => {
          if (pl.id !== playlistId) return pl;
          if (pl.tracks.some((tr) => tr.id === track.id)) return pl;
          const updated = { ...pl, tracks: [...pl.tracks, track] };
          if (authUser) {
            syncPlaylistToCloud(authUser.uid, updated).catch(() => undefined);
          }
          showToast(`Added to "${pl.name}"`);
          return updated;
        })
      );
    },
    [showToast, authUser]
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
      if (authUser) {
        syncPlaylistToCloud(authUser.uid, newPl).catch(() => undefined);
      }
      showToast(`Created playlist "${trimmed}"`);
    },
    [showToast, authUser]
  );

  const handleImportPlaylist = useCallback(
    (playlist: UserPlaylist) => {
      setPlaylists((prev) => [playlist, ...prev]);
      if (authUser) {
        syncPlaylistToCloud(authUser.uid, playlist).catch(() => undefined);
      }
      showToast(`Added "${playlist.name}" (${playlist.tracks.length} tracks)`);
      setNavTab('library');
      setLibraryTab('playlists');
    },
    [showToast, authUser]
  );

  const handleDeletePlaylist = useCallback(
    (playlistId: string) => {
      setPlaylists((prev) => prev.filter((p) => p.id !== playlistId));
      if (authUser) {
        deletePlaylistFromCloud(authUser.uid, playlistId).catch(() => undefined);
      }
      showToast('Playlist removed');
    },
    [showToast, authUser]
  );

  const handleFirebaseSignIn = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Signed in to easy money');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in cancelled or unavailable.';
      setAuthError(
        msg.includes('popup-closed')
          ? 'Sign-in window was closed before completing.'
          : msg.includes('popup-blocked')
            ? 'Your browser blocked the sign-in popup. Allow popups for this site and tap Continue with Google again.'
            : msg.includes('unauthorized-domain')
              ? 'This domain needs to be authorized in Firebase Auth.'
              : 'Could not sign in right now. Please try again.'
      );
    } finally {
      setAuthBusy(false);
    }
  }, [showToast]);

  const handleFirebaseSignOut = useCallback(async () => {
    setAuthBusy(true);
    try {
      await signOut(auth);
      showToast('Signed out');
    } finally {
      setAuthBusy(false);
    }
  }, [showToast]);

  const handleManualCloudSync = useCallback(async () => {
    if (!authUser) return;
    setSyncStatus('syncing');
    try {
      await pushFullLibraryToCloud(authUser.uid, authUser, {
        likedTracks,
        savedTracks,
        blockedTracks,
        playlists,
        settings,
        darkMode,
      });
      setSyncStatus('synced');
      setLastSyncedAt(Date.now());
      showToast('Cloud library synced');
    } catch {
      setSyncStatus('error');
      showToast('Sync failed — local library preserved');
    }
  }, [authUser, likedTracks, savedTracks, blockedTracks, playlists, settings, darkMode, showToast]);

  const handleShareTrack = useCallback(
    (track: MusicTrack) => {
      const url = `https://music.youtube.com/watch?v=${encodeURIComponent(track.id)}`;
      copyOrShareUrl(url, `${track.title}`);
    },
    [copyOrShareUrl]
  );

  const handleSharePlaylist = useCallback(
    (pl: UserPlaylist) => {
      const url = buildPlaylistShareUrl(pl, window.location.origin);
      copyOrShareUrl(url, `Playlist "${pl.name}" link`);
    },
    [copyOrShareUrl]
  );

  const handleExportBackup = useCallback(() => {
    const payload = buildLyraBackupPayload({
      likedTracks,
      savedTracks: savedTracks.filter((tr) => !tr.isLocalFile),
      recentTracks,
      blockedTracks,
      playlists,
      playHistory,
      settings,
      darkMode,
    });
    const dateStamp = new Date().toISOString().slice(0, 10);
    downloadJsonFile(`lyra-backup-${dateStamp}.json`, payload);
    showToast('Downloaded Lyra recovery file');
  }, [likedTracks, savedTracks, recentTracks, blockedTracks, playlists, playHistory, settings, darkMode, showToast]);

  const handleImportBackupFile = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const restored = parseLyraBackupJson(text);
        if (!restored) {
          showToast('Invalid recovery file');
          return;
        }
        setLikedTracks(restored.likedTracks);
        setSavedTracks(restored.savedTracks);
        setRecentTracks(restored.recentTracks);
        setBlockedTracks(restored.blockedTracks);
        setPlaylists(restored.playlists);
        setPlayHistory(restored.playHistory);
        setSettings((prev) => ({ ...prev, ...restored.settings }));
        if (typeof restored.darkMode === 'boolean') setDarkMode(restored.darkMode);
        showToast(
          `Restored ${restored.playlists.length} playlists and ${restored.likedTracks.length} liked songs`
        );
      } catch {
        showToast('Could not read recovery file');
      }
    },
    [showToast]
  );

  const handleImportLocalAudioFiles = useCallback(
    (files: FileList) => {
      const created: MusicTrack[] = Array.from(files).map((file, idx) => {
        const cleanTitle = file.name.replace(/\.[^.]+$/, '');
        return {
          id: `local_${Date.now()}_${idx}`,
          title: cleanTitle,
          artist: 'Local audio (LyraMusic)',
          artists: ['Local audio'],
          duration: '',
          durationSeconds: 0,
          thumbnail: '',
          thumbnailHd: '',
          thumbnailFallback: '',
          kind: 'song',
          localUrl: URL.createObjectURL(file),
          isLocalFile: true,
        };
      });
      if (created.length > 0) {
        setSavedTracks((prev) => [...created, ...prev]);
        playTrack(created[0], created);
        setNavTab('library');
        setLibraryTab('saved');
        showToast(`Opened ${created.length} local audio file${created.length === 1 ? '' : 's'} (8D/3D ready)`);
      }
    },
    [playTrack, showToast]
  );

  const handleEngineError = useCallback(
    (code: number) => {
      if (code === 101 || code === 150 || code === 100) {
        if (autoSkipCountRef.current < 2) {
          autoSkipCountRef.current += 1;
          showToast('Track unavailable — skipping next');
          if (currentTrack && queue.length > 0) {
            const idx = queue.findIndex((tr) => tr.id === currentTrack.id);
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

  const heroTrack = visibleHome?.featured?.[0] || visibleHome?.trending?.[0] || null;
  const heroQueue = visibleHome?.featured || visibleHome?.trending || [];

  const navItems: Array<{ id: NavTab; label: string; icon: typeof Compass }> = [
    { id: 'discover', label: t.discover, icon: Compass },
    { id: 'search', label: t.search, icon: Search },
    { id: 'library', label: t.library, icon: Library },
    { id: 'insights', label: t.insights, icon: BarChart3 },
    { id: 'profile', label: t.profile, icon: UserIcon },
  ];

  const mobileNavItems: Array<{ id: NavTab; label: string; icon: typeof Compass }> = [
    { id: 'discover', label: t.discover, icon: Compass },
    { id: 'search', label: t.search, icon: Search },
    { id: 'library', label: t.library, icon: Library },
    { id: 'insights', label: t.insights, icon: BarChart3 },
    { id: 'profile', label: t.profile, icon: UserIcon },
  ];

  const showSongs = searchFilter === 'all' || searchFilter === 'song';
  const showVideos = searchFilter === 'all' || searchFilter === 'video';
  const showAlbums = searchFilter === 'all' || searchFilter === 'album';
  const showArtists = searchFilter === 'all' || searchFilter === 'artist';

  return (
    <MotionConfig reducedMotion="user">
    <div className="relative min-h-screen overflow-x-hidden text-slate-900 transition-colors duration-300 dark:text-slate-100">
      {/* Optical architectural backdrop */}
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
        <img
          src={BACKDROP_URL}
          alt=""
          className="h-full w-full object-cover object-center opacity-90 transition-opacity duration-500 dark:opacity-35"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#eef1f5]/24 via-[#eef1f5]/42 to-[#e7ecf2]/66 dark:from-[#0c0f14]/65 dark:via-[#0c0f14]/76 dark:to-[#090c10]/90" />
      </div>

      {/* Persistent audio engine (YouTube streams + Web Audio local 8D/3D DSP) */}
      <YouTubeAudioEngine
        videoId={currentTrack?.isLocalFile ? null : currentTrack?.id || null}
        localAudioUrl={currentTrack?.localUrl || null}
        initialPosition={initialResumePosRef.current}
        isPlaying={isPlaying}
        volume={volume}
        muted={muted}
        audioQuality={settings.audioQuality}
        audioEffect={settings.audioEffect}
        effectSpeed={settings.effectSpeed}
        playbackRate={settings.playbackRate}
        dockRect={nowPlayingOpen && showVideo && !currentTrack?.isLocalFile ? videoSlotRect : null}
        engineRef={engineRef}
        onTimeUpdate={(cur, dur) => {
          setCurrentTime(cur);
          setDuration(dur);
        }}
        onPlayStateChange={(playing, buffering) => {
          setIsPlaying(playing);
          setIsBuffering(buffering);
        }}
        onEnded={() => handleNext(true)}
        onError={handleEngineError}
      />

      {/* Top Bar Contract: 3 clean zones (Brand — Nav — Single Action) */}
      <header className="sticky top-0 z-30 border-b border-slate-900/6 bg-[#eef1f5]/60 backdrop-blur-2xl dark:border-white/8 dark:bg-[#0e1116]/65">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-6 px-4 md:h-16 md:gap-8 md:px-6">
          <button
            type="button"
            onClick={() => setNavTab('discover')}
            className="flex shrink-0 items-center gap-2.5 font-display text-xl font-semibold tracking-tight text-slate-900 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-slate-900 dark:text-white dark:focus-visible:outline-white"
          >
            <img src="/icon.svg" alt="" className="h-7 w-7 rounded-lg shadow-sm" aria-hidden="true" />
            <span>Lyra</span>
          </button>

          <nav
            className="liquid-glass-subtle hidden items-center gap-1 rounded-full p-1 md:flex"
            aria-label="Primary"
          >
            {navItems.map((item) => {
              const active = navTab === item.id;
              return (
                <motion.button
                  key={item.id}
                  type="button"
                  whileTap={{ scale: 0.94 }}
                  transition={{ type: 'spring', stiffness: 460, damping: 28 }}
                  onClick={() => {
                    setNavTab(item.id);
                    if (item.id === 'search') {
                      window.setTimeout(() => searchInputRef.current?.focus(), 80);
                    }
                  }}
                  className={`relative z-10 flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13.5px] font-medium whitespace-nowrap shrink-0 transition-colors ${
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
                  <motion.span
                    animate={{ scale: active ? 1.08 : 1 }}
                    transition={{ type: 'spring', stiffness: 460, damping: 26 }}
                    className="flex items-center justify-center"
                  >
                    <item.icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </motion.span>
                  <span>{item.label}</span>
                </motion.button>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <PWAInstallButton />
            <motion.button
              whileTap={{ scale: 0.9 }}
              type="button"
              onClick={() => setNavTab('profile')}
              className={`liquid-glass-subtle relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-white/60 dark:hover:bg-white/10 ${
                authUser
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-slate-800 dark:text-slate-200'
              }`}
              aria-label={authUser ? 'Signed in — open Profile' : 'Open Profile to sign in with Google'}
              title={authUser ? `Signed in as ${authUser.displayName || authUser.email || 'Google'}` : 'Sign in with Google'}
            >
              {authUser?.photoURL ? (
                <img
                  src={authUser.photoURL}
                  alt={authUser.displayName || 'Profile'}
                  referrerPolicy="no-referrer"
                  className="h-8 w-8 rounded-full object-cover"
                />
              ) : (
                <>
                  <Cloud className="h-4 w-4" aria-hidden="true" />
                  {authUser && (
                    <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400" />
                  )}
                </>
              )}
            </motion.button>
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
          {/* DISCOVER VIEW — 3D Liquid-Touched Glass Homepage with Most Played Tab */}
          {navTab === 'discover' && (
            <DiscoverHomeView
              t={t}
              homeLoading={homeLoading}
              homeError={homeError}
              visibleHome={visibleHome}
              heroTrack={heroTrack}
              heroQueue={heroQueue}
              quickPickTracks={quickPickTracks}
              knownTracks={[
                ...recentTracks,
                ...likedTracks,
                ...savedTracks,
                ...playlists.flatMap((pl) => pl.tracks),
                ...(visibleHome?.featured || []),
                ...(visibleHome?.indianMusic || []),
                ...(visibleHome?.phonk || []),
                ...(visibleHome?.trending || []),
                ...(visibleHome?.newVideos || []),
              ]}
              playHistory={playHistory}
              currentTrackId={currentTrack?.id || null}
              isPlaying={isPlaying}
              likedIds={likedIds}
              onRetry={loadHomeFeed}
              onPlayTrack={(tr, q) => playTrack(tr, q)}
              onToggleLike={handleToggleLike}
              onAddToPlaylist={(tr) => setPlaylistTargetTrack(tr)}
              onOpenMenu={(tr) => setMenuTargetTrack(tr)}
              onSelectAlbum={(album) => setSelectedAlbum(album)}
              onPlayVideo={(video, q) => {
                playTrack(video, q);
                setShowVideo(true);
                setNowPlayingInitialTab('queue');
                setNowPlayingOpen(true);
              }}
              onSetShuffle={setShuffle}
            />
          )}

          {/* SEARCH VIEW — High-Impact optical glass layout */}
          {navTab === 'search' && (
            <motion.section
              key="search"
              {...TAB_VIEW_MOTION}
              className="space-y-8"
            >
              {/* Search Hero Header & Prominent Glass Bar */}
              <div className="space-y-5">
                <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <h1 className="font-display text-3xl font-semibold tracking-tight text-slate-900 dark:text-white md:text-4xl">
                      {t.search}
                    </h1>
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                      Find songs, albums, artists, and videos in one place
                    </p>
                  </div>
                  {activeQuery && !searchLoading && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveQuery('');
                        setSearchInput('');
                        setSearchResults(null);
                        setSuggestions([]);
                        searchInputRef.current?.focus();
                      }}
                      className="self-start text-[13px] font-medium text-slate-600 underline-offset-4 hover:text-slate-900 hover:underline dark:text-slate-400 dark:hover:text-white sm:self-auto"
                    >
                      Clear results
                    </button>
                  )}
                </div>

                <div className="relative">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      executeSearch(searchInput, searchFilter);
                    }}
                    className="liquid-glass-strong flex items-center gap-3 rounded-[22px] px-4 py-3 md:px-5"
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
                      placeholder={t.searchPlaceholder}
                      className="min-w-0 flex-1 bg-transparent text-[15px] text-slate-900 placeholder:text-slate-500 focus:outline-none dark:text-white dark:placeholder:text-slate-400 md:text-[16px]"
                    />
                    {searchInput && (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchInput('');
                          setSuggestions([]);
                          searchInputRef.current?.focus();
                        }}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-900/6 dark:hover:bg-white/10"
                        aria-label="Clear search"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                    <motion.button
                      whileTap={{ scale: 0.95 }}
                      type="submit"
                      className="h-10 shrink-0 rounded-xl bg-slate-900 px-5 text-[13.5px] font-medium text-white whitespace-nowrap transition-opacity hover:opacity-90 dark:bg-white dark:text-slate-950"
                    >
                      {t.search}
                    </motion.button>
                  </form>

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
                              className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left text-sm text-slate-800 transition-colors hover:bg-slate-900/6 dark:text-slate-200 dark:hover:bg-white/10"
                            >
                              <span className="flex min-w-0 items-center gap-3">
                                <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                                <span className="truncate">{sug}</span>
                              </span>
                              <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                            </button>
                          </li>
                        ))}
                      </motion.ul>
                    )}
                  </AnimatePresence>
                </div>

                {/* Single-line clean underline filter bar */}
                <div
                  className="clean-scroll flex items-center gap-6 overflow-x-auto border-b border-slate-900/10 dark:border-white/10"
                  role="tablist"
                  aria-label="Search filters"
                >
                  {FILTER_OPTIONS.map((opt) => {
                    const active = searchFilter === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => {
                          setSearchFilter(opt.value);
                          if (activeQuery) executeSearch(activeQuery, opt.value);
                        }}
                        className={`relative shrink-0 pb-3 text-[14px] font-medium whitespace-nowrap transition-colors ${
                          active
                            ? 'text-slate-900 dark:text-white'
                            : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                        }`}
                      >
                        {opt.label}
                        {active && (
                          <motion.span
                            layoutId="search-filter-underline"
                            transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                            className="absolute bottom-0 left-0 right-0 h-[2px] rounded-full bg-slate-900 dark:bg-white"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Idle State: Structured Trending & Explore Grid (no emojis, no neon) */}
              {!activeQuery && !searchLoading && (
                <div className="space-y-8">
                  <div>
                    <h2 className="mb-4 font-display text-lg font-semibold text-slate-900 dark:text-white">
                      Explore trending
                    </h2>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {QUICK_SEARCHES.map((item) => {
                        const Icon = item.icon;
                        return (
                          <motion.button
                            key={item.label}
                            whileTap={{ scale: 0.98 }}
                            type="button"
                            onClick={() => executeSearch(item.label, searchFilter)}
                            className="liquid-glass group flex items-center justify-between gap-4 rounded-[22px] p-4 text-left transition-transform duration-200 hover:-translate-y-0.5"
                          >
                            <div className="flex min-w-0 items-center gap-3.5">
                              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-slate-900/6 text-slate-800 transition-colors group-hover:bg-slate-900 group-hover:text-white dark:bg-white/10 dark:text-slate-100 dark:group-hover:bg-white dark:group-hover:text-slate-950">
                                <Icon className="h-5 w-5" aria-hidden="true" />
                              </span>
                              <div className="min-w-0">
                                <div className="truncate font-display text-[15px] font-semibold text-slate-900 dark:text-white">
                                  {item.label}
                                </div>
                                <div className="truncate text-[12.5px] text-slate-500 dark:text-slate-400">
                                  {item.subtitle}
                                </div>
                              </div>
                            </div>
                            <ArrowUpRight
                              className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-slate-900 dark:group-hover:text-white"
                              aria-hidden="true"
                            />
                          </motion.button>
                        );
                      })}
                    </div>
                  </div>

                  {recentTracks.length > 0 && (
                    <div>
                      <h2 className="mb-3 font-display text-lg font-semibold text-slate-900 dark:text-white">
                        Recently played
                      </h2>
                      <div className="liquid-glass divide-y divide-slate-900/6 rounded-[24px] px-2 dark:divide-white/8 sm:px-3">
                        {recentTracks.slice(0, 5).map((song, idx) => (
                          <TrackRow
                            key={song.id}
                            track={song}
                            index={idx}
                            isCurrent={currentTrack?.id === song.id}
                            isPlaying={isPlaying}
                            isLiked={likedIds.has(song.id)}
                            onPlay={() => playTrack(song, recentTracks)}
                            onToggleLike={() => handleToggleLike(song)}
                            onAddToPlaylist={() => setPlaylistTargetTrack(song)}
                            onOpenMenu={() => setMenuTargetTrack(song)}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Loading Skeleton */}
              {searchLoading && (
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                  <div className="liquid-glass h-64 animate-pulse rounded-[26px] lg:col-span-5" />
                  <div className="space-y-3 lg:col-span-7">
                    {[0, 1, 2, 3].map((i) => (
                      <div key={i} className="liquid-glass h-14 animate-pulse rounded-2xl" />
                    ))}
                  </div>
                </div>
              )}

              {/* Error State */}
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

              {/* Results State */}
              {!searchLoading && !searchError && visibleSearchResults && (
                <div className="space-y-10">
                  {/* High-Impact Top Result + Songs Split on "All" filter */}
                  {searchFilter === 'all' && visibleSearchResults.songs.length > 0 && (() => {
                    const topSong = visibleSearchResults.songs[0];
                    const secondarySongs = visibleSearchResults.songs.slice(1, 6);
                    const remainingSongs = visibleSearchResults.songs.slice(6);
                    const isTopLiked = likedIds.has(topSong.id);
                    const isTopCurrent = currentTrack?.id === topSong.id;

                    return (
                      <>
                        <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
                          {/* Top Result Hero Card */}
                          <div className="flex flex-col lg:col-span-5">
                            <h2 className="mb-3 font-display text-lg font-semibold text-slate-900 dark:text-white">
                              Top result
                            </h2>
                            <div className="liquid-glass flex flex-1 flex-col justify-between rounded-[28px] p-6">
                              <div className="space-y-4">
                                <SmartArtwork
                                  src={topSong.thumbnailHd || topSong.thumbnail}
                                  fallbackSrc={topSong.thumbnailFallback}
                                  seed={topSong.id}
                                  alt={topSong.title}
                                  rounded="rounded-[20px]"
                                  className="h-28 w-28 shadow-md sm:h-32 sm:w-32"
                                />
                                <div>
                                  <h3 className="line-clamp-2 font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
                                    {topSong.title}
                                  </h3>
                                  <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[13.5px] text-slate-600 dark:text-slate-400">
                                    <span>Song</span>
                                    <span aria-hidden="true">·</span>
                                    <span className="truncate">{topSong.artist}</span>
                                    {topSong.duration && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span className="tabular-nums">{topSong.duration}</span>
                                      </>
                                    )}
                                  </p>
                                </div>
                              </div>

                              <div className="mt-6 flex items-center gap-2.5">
                                <motion.button
                                  whileTap={{ scale: 0.95 }}
                                  type="button"
                                  onClick={() => playTrack(topSong, visibleSearchResults.songs)}
                                  className="inline-flex h-11 items-center gap-2 rounded-full bg-slate-900 px-5 text-[13.5px] font-medium text-white whitespace-nowrap transition-opacity hover:opacity-90 dark:bg-white dark:text-slate-950"
                                >
                                  <Play className="h-4 w-4 fill-current" />
                                  {isTopCurrent && isPlaying ? 'Playing' : 'Play'}
                                </motion.button>
                                <button
                                  type="button"
                                  onClick={() => handleToggleLike(topSong)}
                                  className={`flex h-11 w-11 items-center justify-center rounded-full border border-slate-900/10 transition-colors hover:bg-slate-900/5 dark:border-white/12 dark:hover:bg-white/10 ${
                                    isTopLiked ? 'text-rose-500' : 'text-slate-700 dark:text-slate-200'
                                  }`}
                                  aria-label={isTopLiked ? `Unlike ${topSong.title}` : `Like ${topSong.title}`}
                                >
                                  <Heart className={`h-4 w-4 ${isTopLiked ? 'fill-current' : ''}`} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setPlaylistTargetTrack(topSong)}
                                  className="flex h-11 w-11 items-center justify-center rounded-full border border-slate-900/10 text-slate-700 transition-colors hover:bg-slate-900/5 dark:border-white/12 dark:text-slate-200 dark:hover:bg-white/10"
                                  aria-label={`Add ${topSong.title} to playlist`}
                                >
                                  <Plus className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setMenuTargetTrack(topSong)}
                                  className="flex h-11 w-11 items-center justify-center rounded-full border border-slate-900/10 text-slate-700 transition-colors hover:bg-slate-900/5 dark:border-white/12 dark:text-slate-200 dark:hover:bg-white/10"
                                  aria-label={`More options for ${topSong.title}`}
                                >
                                  <MoreVertical className="h-4 w-4" />
                                </button>
                              </div>
                            </div>
                          </div>

                          {/* Adjacent Top Songs List */}
                          {secondarySongs.length > 0 && (
                            <div className="flex flex-col lg:col-span-7">
                              <h2 className="mb-3 font-display text-lg font-semibold text-slate-900 dark:text-white">
                                {t.songs}
                              </h2>
                              <div className="liquid-glass flex-1 divide-y divide-slate-900/6 rounded-[28px] p-2 dark:divide-white/8 sm:p-3">
                                {secondarySongs.map((song, idx) => (
                                  <TrackRow
                                    key={song.id}
                                    track={song}
                                    index={idx}
                                    isCurrent={currentTrack?.id === song.id}
                                    isPlaying={isPlaying}
                                    isLiked={likedIds.has(song.id)}
                                    onPlay={() => playTrack(song, visibleSearchResults.songs)}
                                    onToggleLike={() => handleToggleLike(song)}
                                    onAddToPlaylist={() => setPlaylistTargetTrack(song)}
                                    onOpenMenu={() => setMenuTargetTrack(song)}
                                  />
                                ))}
                              </div>
                            </div>
                          )}
                        </div>

                        {remainingSongs.length > 0 && (
                          <div>
                            <h2 className="mb-3 font-display text-lg font-semibold text-slate-900 dark:text-white">
                              More songs
                            </h2>
                            <div className="liquid-glass divide-y divide-slate-900/6 rounded-[26px] p-2 dark:divide-white/8 sm:p-3">
                              {remainingSongs.map((song, idx) => (
                                <TrackRow
                                  key={song.id}
                                  track={song}
                                  index={idx + 5}
                                  isCurrent={currentTrack?.id === song.id}
                                  isPlaying={isPlaying}
                                  isLiked={likedIds.has(song.id)}
                                  onPlay={() => playTrack(song, visibleSearchResults.songs)}
                                  onToggleLike={() => handleToggleLike(song)}
                                  onAddToPlaylist={() => setPlaylistTargetTrack(song)}
                                  onOpenMenu={() => setMenuTargetTrack(song)}
                                />
                              ))}
                            </div>
                          </div>
                        )}
                      </>
                    );
                  })()}

                  {/* Songs-only filter full list */}
                  {searchFilter === 'song' && showSongs && visibleSearchResults.songs.length > 0 && (
                    <div>
                      <h2 className="mb-3 font-display text-lg font-semibold text-slate-900 dark:text-white">
                        {t.songs}
                      </h2>
                      <div className="liquid-glass divide-y divide-slate-900/6 rounded-[26px] p-2 dark:divide-white/8 sm:p-3">
                        {visibleSearchResults.songs.map((song, idx) => (
                          <TrackRow
                            key={song.id}
                            track={song}
                            index={idx}
                            isCurrent={currentTrack?.id === song.id}
                            isPlaying={isPlaying}
                            isLiked={likedIds.has(song.id)}
                            onPlay={() => playTrack(song, visibleSearchResults.songs)}
                            onToggleLike={() => handleToggleLike(song)}
                            onAddToPlaylist={() => setPlaylistTargetTrack(song)}
                            onOpenMenu={() => setMenuTargetTrack(song)}
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  {showAlbums && visibleSearchResults.albums.length > 0 && (
                    <div>
                      <h2 className="mb-3 font-display text-lg font-semibold text-slate-900 dark:text-white">
                        Albums
                      </h2>
                      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
                        {visibleSearchResults.albums.map((album) => (
                          <motion.button
                            key={album.id}
                            whileTap={{ scale: 0.97 }}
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

                  {showVideos && visibleSearchResults.videos.length > 0 && (
                    <div>
                      <h2 className="mb-3 font-display text-lg font-semibold text-slate-900 dark:text-white">
                        Videos
                      </h2>
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        {visibleSearchResults.videos.map((video) => (
                          <motion.button
                            key={video.id}
                            whileTap={{ scale: 0.97 }}
                            type="button"
                            onClick={() => {
                              playTrack(video, visibleSearchResults.videos);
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

                  {showArtists && visibleSearchResults.artists.length > 0 && (
                    <div>
                      <h2 className="mb-3 font-display text-lg font-semibold text-slate-900 dark:text-white">
                        {t.artists}
                      </h2>
                      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                        {visibleSearchResults.artists.map((artist) => (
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

                  {visibleSearchResults.songs.length === 0 &&
                    visibleSearchResults.albums.length === 0 &&
                    visibleSearchResults.videos.length === 0 &&
                    visibleSearchResults.artists.length === 0 && (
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
            <LibraryView
              t={t}
              activeTab={libraryTab}
              likedTracks={likedTracks}
              savedTracks={savedTracks}
              recentTracks={recentTracks}
              playlists={playlists}
              currentTrackId={currentTrack?.id || null}
              isPlaying={isPlaying}
              likedIds={likedIds}
              onSelectTab={setLibraryTab}
              onPlayTrack={(tr, q) => playTrack(tr, q)}
              onToggleLike={handleToggleLike}
              onAddToPlaylist={(tr) => setPlaylistTargetTrack(tr)}
              onOpenMenu={(tr) => setMenuTargetTrack(tr)}
              onCreatePlaylist={(name) => handleCreatePlaylist(name)}
              onDeletePlaylist={handleDeletePlaylist}
              onSharePlaylist={handleSharePlaylist}
              onOpenImporter={() => setImporterOpen(true)}
              onSearchArtist={(name) => executeSearch(name, 'song')}
            />
          )}

          {/* INSIGHTS VIEW (Zero emoji, shareable deep link) */}
          {navTab === 'insights' && (
            <InsightsView
              key="insights"
              playHistory={playHistory}
              likedCount={likedTracks.length}
              onShareUrl={copyOrShareUrl}
            />
          )}

          {/* PROFILE VIEW — Clean Google Account Profile only (no settings shown here) */}
          {navTab === 'profile' && (
            <ProfileView
              title={t.profile}
              user={authUser}
              authReady={authReady}
              authBusy={authBusy}
              authError={authError}
              syncStatus={syncStatus}
              lastSyncedAt={lastSyncedAt}
              backendHealth={backendHealth}
              counts={{
                liked: likedTracks.length,
                saved: savedTracks.length,
                playlists: playlists.length,
                blocked: blockedTracks.length,
                history: playHistory.length,
              }}
              onSignIn={handleFirebaseSignIn}
              onSignOut={handleFirebaseSignOut}
              onSyncNow={handleManualCloudSync}
              onOpenInsights={() => setNavTab('insights')}
            />
          )}
        </AnimatePresence>
      </main>

      {/* Persistent Floating Liquid Glass MiniPlayerBar */}
      <AnimatePresence>
        {currentTrack && !nowPlayingOpen && (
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
            onPrev={() => handlePrev(true)}
            onNext={() => handleNext(false)}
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
              setShowVideo(currentTrack.kind === 'video' && !currentTrack.isLocalFile);
              setNowPlayingInitialTab('queue');
              setNowPlayingOpen(true);
            }}
            onOpenQueue={() => {
              setShowVideo(false);
              setNowPlayingInitialTab('queue');
              setNowPlayingOpen(true);
            }}
            onOpenMenu={() => setMenuTargetTrack(currentTrack)}
          />
        )}
      </AnimatePresence>

      {/* Mobile Floating Liquid Navigation Dock */}
      <MobileLiquidNav
        items={mobileNavItems}
        activeTab={navTab}
        onSelect={(tab) => {
          setNavTab(tab);
          if (tab === 'search') {
            window.setTimeout(() => searchInputRef.current?.focus(), 80);
          }
        }}
      />

      {/* Full-Screen Now Playing Sheet */}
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
          onPrev={() => handlePrev(true)}
          onNext={() => handleNext(false)}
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
          onSelectQueueTrack={(tr) => playTrack(tr, queue)}
          onAddToPlaylist={(tr) => setPlaylistTargetTrack(tr)}
          onOpenMenu={(tr) => setMenuTargetTrack(tr)}
          relatedLoading={relatedLoading}
          audioEffect={settings.audioEffect}
          sleepRemainingMs={sleepRemainingMs}
          onOpenEffects={() => setEffectsOpen(true)}
          onOpenSleepTimer={() => setSleepModalOpen(true)}
        />
      )}

      {/* Modals & Action Sheets */}
      <AlbumModal
        album={selectedAlbum}
        currentTrackId={currentTrack?.id || null}
        isPlaying={isPlaying}
        likedIds={likedIds}
        onClose={() => setSelectedAlbum(null)}
        onPlayTrack={(tr, q) => {
          playTrack(tr, q);
          setSelectedAlbum(null);
        }}
        onToggleLike={handleToggleLike}
        onAddToPlaylist={(tr) => setPlaylistTargetTrack(tr)}
      />

      <PlaylistPickerModal
        track={playlistTargetTrack}
        playlists={playlists}
        onClose={() => setPlaylistTargetTrack(null)}
        onAddTrack={handleAddTrackToPlaylist}
        onCreatePlaylist={(name, tr) => handleCreatePlaylist(name, tr)}
      />

      <TrackMenuSheet
        track={menuTargetTrack}
        isLiked={menuTargetTrack ? likedIds.has(menuTargetTrack.id) : false}
        isSaved={menuTargetTrack ? savedIds.has(menuTargetTrack.id) : false}
        isBlocked={menuTargetTrack ? isTrackBlocked(menuTargetTrack, blockedTracks) : false}
        onClose={() => setMenuTargetTrack(null)}
        onToggleLike={handleToggleLike}
        onAddToPlaylist={(tr) => setPlaylistTargetTrack(tr)}
        onToggleSaveLocal={handleToggleSaveLocal}
        onOpenEffects={() => setEffectsOpen(true)}
        onOpenSleepTimer={() => setSleepModalOpen(true)}
        onShareTrack={handleShareTrack}
        onBlockTrack={handleBlockTrack}
        onUnblockTrack={handleUnblockTrack}
      />

      <AudioEffectsModal
        open={effectsOpen}
        preset={settings.audioEffect}
        effectSpeed={settings.effectSpeed}
        playbackRate={settings.playbackRate}
        isLocalFile={Boolean(currentTrack?.isLocalFile)}
        onClose={() => setEffectsOpen(false)}
        onSelectPreset={(audioEffect) => setSettings((prev) => ({ ...prev, audioEffect }))}
        onEffectSpeedChange={(effectSpeed) => setSettings((prev) => ({ ...prev, effectSpeed }))}
        onPlaybackRateChange={(playbackRate) => setSettings((prev) => ({ ...prev, playbackRate }))}
      />

      <SleepTimerModal
        open={sleepModalOpen}
        remainingMs={sleepRemainingMs}
        endOfTrack={sleepEndOfTrack}
        onClose={() => setSleepModalOpen(false)}
        onSetMinutes={(minutes) => {
          setSleepEndOfTrack(false);
          setSleepDeadlineMs(Date.now() + minutes * 60 * 1000);
          showToast(`Sleep timer set for ${minutes} min`);
        }}
        onSetEndOfTrack={() => {
          setSleepDeadlineMs(null);
          setSleepEndOfTrack(true);
          showToast('Sleep timer will pause at end of track');
        }}
        onCancel={() => {
          setSleepDeadlineMs(null);
          setSleepEndOfTrack(false);
          engineRef.current?.setEffectiveVolume(volume);
          showToast('Sleep timer turned off');
        }}
      />

      <PlaylistImporterModal
        open={importerOpen}
        onClose={() => setImporterOpen(false)}
        onImportPlaylist={handleImportPlaylist}
      />

      <SharedPlaylistModal
        playlist={sharedPlaylist}
        onClose={() => setSharedPlaylist(null)}
        onSaveToLibrary={handleImportPlaylist}
        onPlayNow={(tr, q) => playTrack(tr, q)}
      />

      <SharedInsightModal
        insight={sharedInsight}
        onClose={() => setSharedInsight(null)}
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
            className="liquid-glass-strong pointer-events-none fixed left-1/2 top-20 z-[76] -translate-x-1/2 rounded-full px-5 py-2 text-[13px] font-medium text-slate-900 whitespace-nowrap dark:text-white"
            role="status"
            aria-live="polite"
          >
            {toastMsg}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
    </MotionConfig>
  );
}
