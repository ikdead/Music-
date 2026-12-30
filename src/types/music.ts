export type MediaKind = 'song' | 'video' | 'album' | 'artist';

export type SearchFilter = 'all' | 'song' | 'video' | 'album' | 'artist';

export type RepeatMode = 'off' | 'all' | 'one';

export type NavTab = 'discover' | 'search' | 'library';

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
}
