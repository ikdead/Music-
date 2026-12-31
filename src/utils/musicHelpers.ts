import type { MusicTrack, RepeatMode, LyricLine } from '../types/music';

const GOOGLE_IMG_HOSTS = ['googleusercontent.com', 'ggpht.com'];
const YTIMG_HOSTS = ['i.ytimg.com', 'img.youtube.com'];

/**
 * Safely validates that a URL uses https: (or relative /src/assets/ path)
 * to avoid unsafe schemes like javascript: or data:.
 */
export function isSafeImageUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/src/assets/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Upgrades low-resolution YouTube Music thumbnail URLs (e.g. w60-h60, w120-h120,
 * hqdefault) to sharp high-resolution album art URLs.
 */
export function upgradeThumbnailUrl(rawUrl: string | undefined | null, size = 800): string {
  if (!rawUrl || !isSafeImageUrl(rawUrl)) return '';
  const safeSize = Math.max(240, Math.min(1600, Math.round(size)));

  if (rawUrl.startsWith('/src/assets/')) {
    return rawUrl;
  }

  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();

    if (GOOGLE_IMG_HOSTS.some((domain) => host === domain || host.endsWith(`.${domain}`))) {
      // Replace trailing size parameters like =w120-h120-l90-rj or =s120-c-k-c0x00ffffff-no-rj
      const updatedPath = parsed.pathname
        .replace(/=w\d+-h\d+[^/?#]*$/i, `=w${safeSize}-h${safeSize}-l95-rj`)
        .replace(/=s\d+[^/?#]*$/i, `=s${safeSize}-l95-rj`);
      if (updatedPath !== parsed.pathname) {
        parsed.pathname = updatedPath;
        return parsed.toString();
      }
      // If no size suffix existed yet, append one cleanly
      if (!parsed.pathname.includes('=')) {
        parsed.pathname = `${parsed.pathname}=w${safeSize}-h${safeSize}-l95-rj`;
        return parsed.toString();
      }
      return parsed.toString();
    }

    if (YTIMG_HOSTS.some((domain) => host === domain || host.endsWith(`.${domain}`))) {
      const match = parsed.pathname.match(/\/vi\/([a-zA-Z0-9_-]{6,15})\//);
      if (match) {
        const videoId = match[1];
        if (size >= 900) {
          return `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`;
        }
        return `https://i.ytimg.com/vi/${videoId}/sddefault.jpg`;
      }
    }

    return parsed.toString();
  } catch {
    return '';
  }
}

/**
 * Generates a reliable fallback URL for a video thumbnail when maxresdefault returns 404.
 */
export function buildYoutubeFallbackThumb(videoId: string, originalUrl?: string): string {
  if (/^[a-zA-Z0-9_-]{6,15}$/.test(videoId)) {
    return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
  }
  if (originalUrl && isSafeImageUrl(originalUrl)) {
    return originalUrl;
  }
  return '';
}

/**
 * Validates YouTube video IDs safely.
 */
export function isValidVideoId(id: unknown): id is string {
  return typeof id === 'string' && /^[a-zA-Z0-9_-]{6,15}$/.test(id);
}

/**
 * Validates YouTube Music browse IDs (albums, playlists, artists).
 */
export function isValidBrowseId(id: unknown): id is string {
  return typeof id === 'string' && /^[a-zA-Z0-9_-]{6,64}$/.test(id);
}

/**
 * Formats seconds into clean mm:ss or h:mm:ss display text.
 */
export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const whole = Math.floor(seconds);
  const hours = Math.floor(whole / 3600);
  const mins = Math.floor((whole % 3600) / 60);
  const secs = whole % 60;
  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

/**
 * Parses a duration label like "3:25" or "1:02:10" into integer seconds.
 */
export function parseDurationToSeconds(label: string | undefined | null): number {
  if (!label || typeof label !== 'string') return 0;
  const parts = label.trim().split(':').map((p) => Number.parseInt(p, 10));
  if (parts.some((n) => Number.isNaN(n) || n < 0)) return 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

/**
 * Resolves the next track index considering repeat and shuffle modes.
 */
export function getNextTrackIndex(params: {
  currentIndex: number;
  queueLength: number;
  repeatMode: RepeatMode;
  shuffle: boolean;
  randomValue?: number;
}): number {
  const { currentIndex, queueLength, repeatMode, shuffle, randomValue = Math.random() } = params;
  if (queueLength <= 0) return -1;
  if (repeatMode === 'one' && currentIndex >= 0 && currentIndex < queueLength) {
    return currentIndex;
  }
  if (shuffle && queueLength > 1) {
    const clamped = Math.max(0, Math.min(0.999999, randomValue));
    let candidate = Math.floor(clamped * (queueLength - 1));
    if (candidate >= currentIndex) candidate += 1;
    return candidate;
  }
  const next = currentIndex + 1;
  if (next < queueLength) return next;
  return repeatMode === 'all' ? 0 : -1;
}

/**
 * Resolves the previous track index.
 */
export function getPrevTrackIndex(params: {
  currentIndex: number;
  queueLength: number;
  currentTime: number;
  repeatMode: RepeatMode;
}): number {
  const { currentIndex, queueLength, currentTime, repeatMode } = params;
  if (queueLength <= 0) return -1;
  if (currentTime > 4) return currentIndex;
  const prev = currentIndex - 1;
  if (prev >= 0) return prev;
  return repeatMode === 'all' ? queueLength - 1 : 0;
}

/**
 * Deduplicates tracks by ID while preserving order.
 */
export function dedupeTracks(tracks: MusicTrack[]): MusicTrack[] {
  const seen = new Set<string>();
  const out: MusicTrack[] = [];
  for (const track of tracks) {
    if (!track?.id || seen.has(track.id)) continue;
    seen.add(track.id);
    out.push(track);
  }
  return out;
}

/**
 * Deterministic fallback artwork selector using bundled generated album art.
 */
export const FALLBACK_ARTWORKS = [
  '/src/assets/images/album_glass_morning_1798658198441.jpg',
  '/src/assets/images/album_coastal_mist_1798658199230.jpg',
  '/src/assets/images/album_analog_warmth_1798658200720.jpg',
  '/src/assets/images/album_nocturne_rain_1798658200673.jpg',
] as const;

export function pickFallbackArtwork(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return FALLBACK_ARTWORKS[hash % FALLBACK_ARTWORKS.length];
}

/**
 * Parses standard [mm:ss.xx] or [mm:ss.xxx] LRC synced lyrics into sorted LyricLine entries.
 */
export function parseLrcLyrics(lrc: string | undefined | null): LyricLine[] {
  if (!lrc || typeof lrc !== 'string') return [];
  const lineRegex = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
  const parsed: LyricLine[] = [];

  for (const rawLine of lrc.split(/\r?\n/)) {
    const timestamps: number[] = [];
    let match: RegExpExecArray | null;
    lineRegex.lastIndex = 0;
    while ((match = lineRegex.exec(rawLine)) !== null) {
      const mins = Number.parseInt(match[1], 10);
      const secs = Number.parseInt(match[2], 10);
      const fracRaw = match[3] || '0';
      const frac = Number.parseInt(fracRaw, 10) / Math.pow(10, fracRaw.length);
      if (Number.isFinite(mins) && Number.isFinite(secs) && Number.isFinite(frac)) {
        timestamps.push(mins * 60 + secs + frac);
      }
    }
    if (timestamps.length === 0) continue;
    const text = rawLine.replace(lineRegex, '').trim();
    for (const time of timestamps) {
      parsed.push({ time, text });
    }
  }

  parsed.sort((a, b) => a.time - b.time);
  return parsed.filter((line, idx, arr) => {
    // Collapse consecutive blank interlude markers
    if (!line.text && idx > 0 && !arr[idx - 1].text) return false;
    return true;
  });
}

/**
 * Finds the active synced lyric line index for the current playback timestamp.
 */
export function getActiveLyricIndex(lines: LyricLine[], currentTime: number, lookahead = 0.15): number {
  if (lines.length === 0) return -1;
  const target = currentTime + lookahead;
  let active = -1;
  for (let i = 0; i < lines.length; i += 1) {
    if (lines[i].time <= target) {
      active = i;
    } else {
      break;
    }
  }
  return active;
}

/**
 * Estimates a smooth 0..1 reading sweep progress across the currently active lyric line.
 */
export function getLyricLineProgress(
  lines: LyricLine[],
  index: number,
  currentTime: number,
  duration = 0
): number {
  if (index < 0 || index >= lines.length) return 0;
  const start = lines[index].time;
  const nextStart = index + 1 < lines.length ? lines[index + 1].time : duration > start ? duration : start + 4;
  const span = Math.max(0.8, nextStart - start);
  const ratio = (currentTime - start) / span;
  return Math.max(0, Math.min(1, ratio));
}

const LABEL_ARTIST_PATTERN =
  /^(t-series|tseries|sony music(?: india)?|zee music(?: company)?|yrf|yash raj films|tips(?: official)?|saregama|speed records|jass records|white hill music|vevo|universal music|warner music|atlantic records|columbia records|republic records|interscope records|def jam|monstercat|trap nation|ncs|nocopyrightsounds|unknown artist|various artists|topic)$/i;

/**
 * Normalizes noisy YouTube song/video titles and label-only artist strings for LRCLIB lookups.
 */
export function cleanLyricsQuery(
  title: string,
  artist: string
): { cleanTitle: string; primaryArtist: string } {
  let t = (title || '').trim();
  if (t) {
    // Drop trailing pipe sections (e.g. "Dilbar | Satyameva Jayate | Official Video")
    t = t.split(/\s*\|\s*/)[0]?.trim() || t;
    // Strip bracketed/parenthetical noise tags
    t = t
      .replace(
        /\s*[([](?:official|audio|video|lyric|lyrical|music video|full song|full video|hd|4k|8d|slowed|reverb|sped up|feat\.|ft\.|prod\.|remaster|from|original|extended|radio edit|visualizer|mv|teaser|trailer)[^\])]*[\])]/gi,
        ''
      )
      .replace(/\s*\([^)]*(?:feat\.|ft\.|from\s+"|official|video|audio|lyric|remaster|version)[^)]*\)/gi, '')
      .replace(/\s*-\s*(?:official|lyric|lyrical|full\s+(?:song|video|audio)|music video|audio|video|from\s+).*$/i, '')
      .replace(/\s+(?:feat\.|ft\.)\s+[^-–—([|]+$/i, '')
      .trim();

    // If title looks like "Song - Movie/Label", keep the song part when it has enough text
    const dashParts = t.split(/\s+[-–—]\s+/);
    if (dashParts.length > 1 && dashParts[0].trim().length >= 3) {
      t = dashParts[0].trim();
    }
    t = t.replace(/^["'“”]+|["'“”]+$/g, '').trim();
  }

  const rawArtists = (artist || '')
    .split(/[,&]|feat\.|ft\.|•|·/i)
    .map((a) => a.replace(/\s*-\s*topic$/i, '').trim())
    .filter(Boolean);

  const primaryArtist =
    rawArtists.find((candidate) => !LABEL_ARTIST_PATTERN.test(candidate)) || '';

  return {
    cleanTitle: t || (title || '').trim(),
    primaryArtist,
  };
}
