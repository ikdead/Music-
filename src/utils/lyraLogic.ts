import type {
  AppSettings,
  LyraBackupData,
  MusicTrack,
  PlayEvent,
  SharedInsightPayload,
  SharedPlaylistPayload,
  UserPlaylist,
} from '../types/music';
import { isSafeImageUrl, isValidVideoId } from './musicHelpers';

export const DEFAULT_SETTINGS: AppSettings = {
  language: 'en',
  audioQuality: 'high',
  saveToLyraMusicFolder: true,
  autoNext: true,
  audioEffect: 'off',
  effectSpeed: 1,
  playbackRate: 1,
};

/**
 * Checks whether a track is blocked by ID or normalized title+artist key.
 */
export function buildTrackBlockKey(track: Pick<MusicTrack, 'title' | 'artist'>): string {
  const clean = (v: string) => v.toLowerCase().replace(/[^a-z0-9\u0900-\u0d7f]+/g, ' ').trim();
  return `${clean(track.title)}::${clean(track.artist)}`;
}

export function isTrackBlocked(track: MusicTrack, blockedTracks: MusicTrack[]): boolean {
  if (!blockedTracks.length) return false;
  const targetKey = buildTrackBlockKey(track);
  return blockedTracks.some((b) => b.id === track.id || buildTrackBlockKey(b) === targetKey);
}

export function filterOutBlockedTracks(
  tracks: MusicTrack[],
  blockedTracks: MusicTrack[]
): MusicTrack[] {
  if (!blockedTracks.length) return tracks;
  const blockedIds = new Set(blockedTracks.map((b) => b.id));
  const blockedKeys = new Set(blockedTracks.map((b) => buildTrackBlockKey(b)));
  return tracks.filter(
    (t) => !blockedIds.has(t.id) && !blockedKeys.has(buildTrackBlockKey(t))
  );
}

/**
 * Toggles like state independently from saved/downloaded tracks so
 * unliking a track never deletes saved/downloaded music.
 */
export function toggleLikedTrack(liked: MusicTrack[], track: MusicTrack): {
  nextLiked: MusicTrack[];
  added: boolean;
} {
  const exists = liked.some((t) => t.id === track.id);
  if (exists) {
    return { nextLiked: liked.filter((t) => t.id !== track.id), added: false };
  }
  return { nextLiked: [track, ...liked], added: true };
}

export function toggleSavedTrack(saved: MusicTrack[], track: MusicTrack): {
  nextSaved: MusicTrack[];
  added: boolean;
} {
  const exists = saved.some((t) => t.id === track.id);
  if (exists) {
    return { nextSaved: saved.filter((t) => t.id !== track.id), added: false };
  }
  return {
    nextSaved: [{ ...track, savedAt: Date.now() }, ...saved],
    added: true,
  };
}

/**
 * URL-safe Base64 encoding/decoding supporting Unicode (Hindi/Punjabi/Japanese/Arabic).
 */
function toBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(encoded: string): string {
  const base64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function encodeSharedPlaylist(playlist: UserPlaylist): string {
  const payload: SharedPlaylistPayload = {
    name: playlist.name.slice(0, 80),
    description: playlist.description?.slice(0, 200),
    tracks: playlist.tracks.slice(0, 80).map((t) => ({
      id: t.id,
      title: t.title.slice(0, 120),
      artist: t.artist.slice(0, 120),
      duration: t.duration || '',
      durationSeconds: t.durationSeconds || 0,
      thumbnail: isSafeImageUrl(t.thumbnail) ? t.thumbnail : '',
      kind: t.kind === 'video' ? 'video' : 'song',
    })),
  };
  return toBase64Url(JSON.stringify(payload));
}

export function decodeSharedPlaylist(encoded: string): UserPlaylist | null {
  if (!encoded || encoded.length > 60000) return null;
  try {
    const raw = JSON.parse(fromBase64Url(encoded)) as Partial<SharedPlaylistPayload>;
    if (!raw || typeof raw.name !== 'string' || !Array.isArray(raw.tracks)) return null;
    const tracks: MusicTrack[] = raw.tracks
      .filter((t): t is NonNullable<SharedPlaylistPayload['tracks'][number]> =>
        Boolean(t && typeof t.title === 'string' && isValidVideoId(t.id))
      )
      .slice(0, 200)
      .map((t) => {
        const thumb = isSafeImageUrl(t.thumbnail) ? t.thumbnail : `https://i.ytimg.com/vi/${t.id}/hqdefault.jpg`;
        return {
          id: t.id,
          title: t.title.slice(0, 140),
          artist: (typeof t.artist === 'string' ? t.artist : 'Unknown artist').slice(0, 120),
          artists: [(typeof t.artist === 'string' ? t.artist : 'Unknown artist').slice(0, 120)],
          duration: typeof t.duration === 'string' ? t.duration.slice(0, 12) : '',
          durationSeconds: typeof t.durationSeconds === 'number' && Number.isFinite(t.durationSeconds)
            ? Math.max(0, Math.round(t.durationSeconds))
            : 0,
          thumbnail: thumb,
          thumbnailHd: thumb,
          thumbnailFallback: `https://i.ytimg.com/vi/${t.id}/hqdefault.jpg`,
          kind: t.kind === 'video' ? 'video' : 'song',
        };
      });
    if (tracks.length === 0) return null;
    return {
      id: `shared_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: raw.name.trim().slice(0, 80) || 'Shared playlist',
      description: typeof raw.description === 'string' ? raw.description.slice(0, 200) : undefined,
      createdAt: Date.now(),
      tracks,
    };
  } catch {
    return null;
  }
}

export function buildPlaylistShareUrl(playlist: UserPlaylist, origin: string): string {
  const token = encodeSharedPlaylist(playlist);
  return `${origin.replace(/\/$/, '')}/?playlist=${encodeURIComponent(token)}`;
}

export function encodeSharedInsight(insight: SharedInsightPayload): string {
  const sanitized: SharedInsightPayload = {
    totalMinutes: Math.max(0, Math.round(insight.totalMinutes)),
    totalPlays: Math.max(0, Math.round(insight.totalPlays)),
    likedCount: Math.max(0, Math.round(insight.likedCount)),
    topArtists: insight.topArtists.slice(0, 5).map((a) => ({
      name: String(a.name).slice(0, 60),
      count: Math.max(0, Math.round(a.count)),
    })),
    topTracks: insight.topTracks.slice(0, 5).map((t) => ({
      title: String(t.title).slice(0, 80),
      artist: String(t.artist).slice(0, 60),
      count: Math.max(0, Math.round(t.count)),
    })),
    peakLabel: String(insight.peakLabel || 'Evening').slice(0, 30),
  };
  return toBase64Url(JSON.stringify(sanitized));
}

export function decodeSharedInsight(encoded: string): SharedInsightPayload | null {
  if (!encoded || encoded.length > 16000) return null;
  try {
    const raw = JSON.parse(fromBase64Url(encoded)) as Partial<SharedInsightPayload>;
    if (!raw || typeof raw.totalPlays !== 'number' || !Array.isArray(raw.topArtists)) return null;
    return {
      totalMinutes: Number.isFinite(raw.totalMinutes) ? Math.max(0, Math.round(raw.totalMinutes!)) : 0,
      totalPlays: Number.isFinite(raw.totalPlays) ? Math.max(0, Math.round(raw.totalPlays)) : 0,
      likedCount: Number.isFinite(raw.likedCount) ? Math.max(0, Math.round(raw.likedCount!)) : 0,
      topArtists: raw.topArtists
        .filter((a) => a && typeof a.name === 'string')
        .slice(0, 5)
        .map((a) => ({
          name: a.name.slice(0, 60),
          count: Number.isFinite(a.count) ? Math.max(0, Math.round(a.count)) : 0,
        })),
      topTracks: Array.isArray(raw.topTracks)
        ? raw.topTracks
            .filter((t) => t && typeof t.title === 'string')
            .slice(0, 5)
            .map((t) => ({
              title: t.title.slice(0, 80),
              artist: (typeof t.artist === 'string' ? t.artist : 'Unknown').slice(0, 60),
              count: Number.isFinite(t.count) ? Math.max(0, Math.round(t.count)) : 0,
            }))
        : [],
      peakLabel: typeof raw.peakLabel === 'string' ? raw.peakLabel.slice(0, 30) : 'Evening',
    };
  } catch {
    return null;
  }
}

export function buildInsightShareUrl(insight: SharedInsightPayload, origin: string): string {
  return `${origin.replace(/\/$/, '')}/?insight=${encodeURIComponent(encodeSharedInsight(insight))}`;
}

/**
 * Computes real listening insights from play events + liked count.
 */
export function computeInsights(playHistory: PlayEvent[], likedCount: number): SharedInsightPayload & {
  buckets: Array<{ label: string; count: number }>;
  uniqueArtists: number;
} {
  const artistCounts = new Map<string, number>();
  const trackCounts = new Map<string, { title: string; artist: string; count: number }>();
  const hourBuckets = [0, 0, 0, 0]; // Night 0-5, Morning 6-11, Afternoon 12-17, Evening 18-23
  let totalSeconds = 0;

  for (const event of playHistory) {
    totalSeconds += event.durationSeconds > 0 ? Math.min(event.durationSeconds, 900) : 180;
    const primaryArtist = event.artist.split(',')[0]?.trim() || 'Unknown artist';
    artistCounts.set(primaryArtist, (artistCounts.get(primaryArtist) || 0) + 1);

    const existing = trackCounts.get(event.trackId);
    if (existing) {
      existing.count += 1;
    } else {
      trackCounts.set(event.trackId, {
        title: event.title,
        artist: primaryArtist,
        count: 1,
      });
    }

    const hour = new Date(event.timestamp).getHours();
    if (hour < 6) hourBuckets[0] += 1;
    else if (hour < 12) hourBuckets[1] += 1;
    else if (hour < 18) hourBuckets[2] += 1;
    else hourBuckets[3] += 1;
  }

  const labels = ['Late night', 'Morning', 'Afternoon', 'Evening'];
  const buckets = labels.map((label, idx) => ({ label, count: hourBuckets[idx] }));
  let peakIdx = 3;
  for (let i = 0; i < hourBuckets.length; i += 1) {
    if (hourBuckets[i] > hourBuckets[peakIdx]) peakIdx = i;
  }

  return {
    totalMinutes: Math.round(totalSeconds / 60),
    totalPlays: playHistory.length,
    likedCount,
    uniqueArtists: artistCounts.size,
    topArtists: Array.from(artistCounts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6),
    topTracks: Array.from(trackCounts.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 6),
    peakLabel: playHistory.length > 0 ? labels[peakIdx] : 'No plays yet',
    buckets,
  };
}

/**
 * Validates and sanitizes an uploaded Lyra backup recovery file so restoring
 * user data (including playlist images/covers) never introduces unsafe URLs.
 */
function sanitizeTrack(raw: unknown): MusicTrack | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === 'string' ? obj.id.trim() : '';
  const title = typeof obj.title === 'string' ? obj.title.trim().slice(0, 160) : '';
  if (!id || !title || !isValidVideoId(id)) return null;

  const artist = typeof obj.artist === 'string' ? obj.artist.trim().slice(0, 140) : 'Unknown artist';
  const artists = Array.isArray(obj.artists)
    ? obj.artists.filter((a): a is string => typeof a === 'string').slice(0, 8)
    : [artist];
  const rawThumb = typeof obj.thumbnail === 'string' && isSafeImageUrl(obj.thumbnail) ? obj.thumbnail : '';
  const fallback = `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

  return {
    id,
    title,
    artist,
    artists: artists.length ? artists : [artist],
    album: typeof obj.album === 'string' ? obj.album.slice(0, 140) : undefined,
    albumId: typeof obj.albumId === 'string' ? obj.albumId.slice(0, 64) : undefined,
    duration: typeof obj.duration === 'string' ? obj.duration.slice(0, 16) : '',
    durationSeconds:
      typeof obj.durationSeconds === 'number' && Number.isFinite(obj.durationSeconds)
        ? Math.max(0, Math.round(obj.durationSeconds))
        : 0,
    thumbnail: rawThumb || fallback,
    thumbnailHd:
      typeof obj.thumbnailHd === 'string' && isSafeImageUrl(obj.thumbnailHd)
        ? obj.thumbnailHd
        : rawThumb || fallback,
    thumbnailFallback:
      typeof obj.thumbnailFallback === 'string' && isSafeImageUrl(obj.thumbnailFallback)
        ? obj.thumbnailFallback
        : fallback,
    kind: obj.kind === 'video' ? 'video' : 'song',
    savedAt: typeof obj.savedAt === 'number' && Number.isFinite(obj.savedAt) ? obj.savedAt : undefined,
  };
}

function isSafeCoverImage(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  // Allow bounded inline raster data URLs exported inside Lyra playlist backups
  if (raw.length < 2_500_000 && /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(raw)) {
    return true;
  }
  return isSafeImageUrl(raw);
}

export function buildLyraBackupPayload(data: Omit<LyraBackupData, 'app' | 'version' | 'exportedAt'>): LyraBackupData {
  return {
    app: 'lyra',
    version: 1,
    exportedAt: new Date().toISOString(),
    ...data,
  };
}

export function parseLyraBackupJson(rawText: string): LyraBackupData | null {
  if (!rawText || rawText.length > 15_000_000) return null;
  try {
    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return null;

    const cleanList = (arr: unknown): MusicTrack[] =>
      Array.isArray(arr)
        ? arr.map(sanitizeTrack).filter((t): t is MusicTrack => Boolean(t))
        : [];

    const playlists: UserPlaylist[] = Array.isArray(parsed.playlists)
      ? parsed.playlists
          .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object' && typeof (p as Record<string, unknown>).name === 'string'))
          .slice(0, 200)
          .map((p) => ({
            id: typeof p.id === 'string' && p.id.trim()
              ? p.id.slice(0, 80)
              : `pl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            name: String(p.name).trim().slice(0, 80),
            createdAt: typeof p.createdAt === 'number' && Number.isFinite(p.createdAt) ? p.createdAt : Date.now(),
            tracks: cleanList(p.tracks),
            coverImage: isSafeCoverImage(p.coverImage) ? p.coverImage : undefined,
            description: typeof p.description === 'string' ? p.description.slice(0, 200) : undefined,
          }))
      : [];

    const playHistory: PlayEvent[] = Array.isArray(parsed.playHistory)
      ? parsed.playHistory
          .filter((e): e is Record<string, unknown> =>
            Boolean(e && typeof e === 'object' && typeof (e as Record<string, unknown>).title === 'string')
          )
          .slice(0, 2000)
          .map((e) => ({
            trackId: typeof e.trackId === 'string' ? e.trackId.slice(0, 24) : 'unknown',
            title: String(e.title).slice(0, 140),
            artist: typeof e.artist === 'string' ? e.artist.slice(0, 120) : 'Unknown artist',
            durationSeconds:
              typeof e.durationSeconds === 'number' && Number.isFinite(e.durationSeconds)
                ? Math.max(0, Math.round(e.durationSeconds))
                : 180,
            timestamp: typeof e.timestamp === 'number' && Number.isFinite(e.timestamp) ? e.timestamp : Date.now(),
          }))
      : [];

    const settingsRaw =
      parsed.settings && typeof parsed.settings === 'object'
        ? (parsed.settings as Partial<AppSettings>)
        : {};

    return {
      app: 'lyra',
      version: 1,
      exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
      likedTracks: cleanList(parsed.likedTracks),
      savedTracks: cleanList(parsed.savedTracks),
      recentTracks: cleanList(parsed.recentTracks),
      blockedTracks: cleanList(parsed.blockedTracks),
      playlists,
      playHistory,
      settings: settingsRaw,
      darkMode: typeof parsed.darkMode === 'boolean' ? parsed.darkMode : undefined,
    };
  } catch {
    return null;
  }
}

/**
 * Formats a sleep timer remaining time cleanly (e.g. "14:22").
 */
export function formatSleepCountdown(remainingMs: number): string {
  if (!Number.isFinite(remainingMs) || remainingMs <= 0) return '0:00';
  const totalSec = Math.ceil(remainingMs / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

/**
 * Parses plain pasted track lines (unlimited) such as "Artist - Song" or "Song by Artist".
 */
export function parseTextTrackList(rawText: string): Array<{ title: string; artist: string }> {
  if (!rawText || typeof rawText !== 'string') return [];
  return rawText
    .split(/\r?\n/)
    .map((line) => line.replace(/^\d+[.)\s-]+/, '').trim())
    .filter((line) => line.length >= 2)
    .map((line) => {
      const dashParts = line.split(/\s+[-–—]\s+/);
      if (dashParts.length >= 2) {
        return { artist: dashParts[0].trim(), title: dashParts.slice(1).join(' - ').trim() };
      }
      const byParts = line.split(/\s+by\s+/i);
      if (byParts.length >= 2) {
        return { title: byParts[0].trim(), artist: byParts.slice(1).join(' by ').trim() };
      }
      return { title: line, artist: '' };
    });
}

export interface MostPlayedEntry {
  track: MusicTrack;
  playCount: number;
  isFromHistory: boolean;
}

/**
 * Ranks tracks by real playHistory count while keeping real song thumbnails
 * and cleaned real artist names. Falls back to trending/featured tracks when
 * play history is sparse so the Most Played tab is always rich and playable.
 */
export function computeMostPlayedTracks(params: {
  playHistory: PlayEvent[];
  knownTracks: MusicTrack[];
  fallbackTracks: MusicTrack[];
  limit?: number;
}): MostPlayedEntry[] {
  const { playHistory, knownTracks, fallbackTracks, limit = 10 } = params;
  const trackMap = new Map<string, MusicTrack>();
  for (const t of knownTracks) {
    if (t?.id && !trackMap.has(t.id)) {
      trackMap.set(t.id, t);
    }
  }

  const counts = new Map<string, { event: PlayEvent; count: number; lastPlayed: number }>();
  for (const ev of playHistory) {
    if (!ev?.trackId) continue;
    const prev = counts.get(ev.trackId);
    if (prev) {
      prev.count += 1;
      if (ev.timestamp > prev.lastPlayed) {
        prev.lastPlayed = ev.timestamp;
        prev.event = ev;
      }
    } else {
      counts.set(ev.trackId, { event: ev, count: 1, lastPlayed: ev.timestamp || 0 });
    }
  }

  const ranked: MostPlayedEntry[] = Array.from(counts.entries())
    .sort((a, b) => b[1].count - a[1].count || b[1].lastPlayed - a[1].lastPlayed)
    .map(([trackId, info]) => {
      const known = trackMap.get(trackId);
      const fallbackThumb = `https://i.ytimg.com/vi/${trackId}/hqdefault.jpg`;
      const rawArtist = (known?.artist || info.event.artist || '').trim();
      const artist = rawArtist || 'Artist';
      if (known) {
        return {
          track: {
            ...known,
            artist,
            thumbnail: known.thumbnail || fallbackThumb,
            thumbnailHd: known.thumbnailHd || known.thumbnail || fallbackThumb,
            thumbnailFallback: known.thumbnailFallback || fallbackThumb,
          },
          playCount: info.count,
          isFromHistory: true,
        };
      }
      const reconstructed: MusicTrack = {
        id: trackId,
        title: info.event.title || 'Track',
        artist,
        artists: artist.split(',').map((a) => a.trim()).filter(Boolean),
        duration: '',
        durationSeconds: info.event.durationSeconds || 0,
        thumbnail: fallbackThumb,
        thumbnailHd: `https://i.ytimg.com/vi/${trackId}/maxresdefault.jpg`,
        thumbnailFallback: fallbackThumb,
        kind: 'song',
      };
      return {
        track: reconstructed,
        playCount: info.count,
        isFromHistory: true,
      };
    });

  const seen = new Set(ranked.map((r) => r.track.id));
  const result = ranked.slice(0, limit);

  if (result.length < limit) {
    for (const fb of fallbackTracks) {
      if (result.length >= limit) break;
      if (!fb?.id || seen.has(fb.id)) continue;
      seen.add(fb.id);
      result.push({
        track: fb,
        playCount: 0,
        isFromHistory: false,
      });
    }
  }

  return result;
}

