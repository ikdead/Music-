export type MediaKind = 'song' | 'video' | 'album' | 'artist';

export type SearchFilter = 'all' | 'song' | 'video' | 'album' | 'artist';

export type RepeatMode = 'off' | 'all' | 'one';

export type NavTab = 'discover' | 'search' | 'library' | 'insights' | 'profile';

export type LibraryTab = 'liked' | 'songs' | 'saved' | 'artists' | 'playlists' | 'history';

export type AudioEffectPreset =
  | 'off'
  | '8d'
  | '3d'
  | 'bass'
  | 'hall'
  | 'vocal';

export type AudioQuality = 'high' | 'standard' | 'auto';

export type AppLanguage =
  | 'en'
  | 'hi'
  | 'pa'
  | 'es'
  | 'fr'
  | 'de'
  | 'ar'
  | 'ja';

export interface MusicTrack {
  id: string;
  title: string;
  artist: string;
  artists: string[];
  album?: string;
  albumId?: string;
  duration: string;
  durationSeconds: number;
  thumbnail: string;
  thumbnailHd: string;
  thumbnailFallback: string;
  kind: 'song' | 'video';
  views?: string;
  explicit?: boolean;
  localUrl?: string;
  isLocalFile?: boolean;
  savedAt?: number;
}

export interface MusicAlbum {
  id: string;
  title: string;
  artist: string;
  year?: string;
  thumbnail: string;
  thumbnailHd: string;
  thumbnailFallback: string;
  kind: 'album';
}

export interface MusicArtist {
  id: string;
  name: string;
  subscribers?: string;
  thumbnail: string;
  thumbnailHd: string;
  kind: 'artist';
}

export interface MusicHomeData {
  featured: MusicTrack[];
  indianMusic: MusicTrack[];
  phonk: MusicTrack[];
  newAlbums: MusicAlbum[];
  trending: MusicTrack[];
  newVideos: MusicTrack[];
  source: 'innertube' | 'fallback';
}

export interface SearchResultsData {
  query: string;
  filter: SearchFilter;
  songs: MusicTrack[];
  videos: MusicTrack[];
  albums: MusicAlbum[];
  artists: MusicArtist[];
  source: 'innertube' | 'fallback';
}

export interface AlbumDetailData {
  id: string;
  title: string;
  artist: string;
  year?: string;
  trackCount?: string;
  description?: string;
  thumbnail: string;
  thumbnailHd: string;
  tracks: MusicTrack[];
}

export interface LyricLine {
  time: number;
  text: string;
}

export interface LyricsData {
  lyrics: string | null;
  syncedLyrics?: string | null;
  source?: string;
}

export interface UserPlaylist {
  id: string;
  name: string;
  createdAt: number;
  tracks: MusicTrack[];
  coverImage?: string;
  description?: string;
}

export interface PlayEvent {
  trackId: string;
  title: string;
  artist: string;
  durationSeconds: number;
  timestamp: number;
}

export interface AppSettings {
  language: AppLanguage;
  audioQuality: AudioQuality;
  saveToLyraMusicFolder: boolean;
  autoNext: boolean;
  audioEffect: AudioEffectPreset;
  effectSpeed: number;
  playbackRate: number;
}

export interface SharedPlaylistPayload {
  name: string;
  description?: string;
  coverImage?: string;
  tracks: Array<{
    id: string;
    title: string;
    artist: string;
    duration?: string;
    durationSeconds?: number;
    thumbnail?: string;
    kind?: 'song' | 'video';
  }>;
}

export interface SharedInsightPayload {
  totalMinutes: number;
  totalPlays: number;
  likedCount: number;
  topArtists: Array<{ name: string; count: number }>;
  topTracks: Array<{ title: string; artist: string; count: number }>;
  peakLabel: string;
}

export interface LyraBackupData {
  app: 'lyra';
  version: number;
  exportedAt: string;
  likedTracks: MusicTrack[];
  savedTracks: MusicTrack[];
  recentTracks: MusicTrack[];
  blockedTracks: MusicTrack[];
  playlists: UserPlaylist[];
  playHistory: PlayEvent[];
  settings: Partial<AppSettings>;
  darkMode?: boolean;
}
