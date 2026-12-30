import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { Innertube } from 'youtubei.js';
import {
  upgradeThumbnailUrl,
  buildYoutubeFallbackThumb,
  isValidVideoId,
  isValidBrowseId,
  parseDurationToSeconds,
  dedupeTracks,
  isSafeImageUrl,
} from './src/utils/musicHelpers.ts';
import type {
  MusicTrack,
  MusicAlbum,
  MusicArtist,
  MusicHomeData,
  SearchResultsData,
  SearchFilter,
  AlbumDetailData,
} from './src/types/music.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const ALLOWED_FILTERS: ReadonlySet<string> = new Set(['all', 'song', 'video', 'album', 'artist']);

let ytPromise: Promise<Innertube> | null = null;

function getInnerTube(): Promise<Innertube> {
  if (!ytPromise) {
    ytPromise = Innertube.create({
      retrieve_player: false,
      generate_session_locally: true,
    }).catch((err) => {
      ytPromise = null;
      throw err;
    });
  }
  return ytPromise;
}

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const cache = new Map<string, CacheEntry<unknown>>();
const MAX_CACHE_ENTRIES = 120;

function getCached<T>(key: string): T | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry.data as T;
}

function setCached<T>(key: string, data: T, ttlMs: number): void {
  if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey) cache.delete(oldestKey);
  }
  cache.set(key, { data, expiresAt: Date.now() + ttlMs });
}

function extractText(val: unknown): string {
  if (typeof val === 'string') return val;
  if (val && typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    if (typeof obj.text === 'string') return obj.text;
    if (typeof obj.name === 'string') return obj.name;
  }
  return '';
}

function pickBestRawThumb(raw: unknown): string {
  const obj = raw as Record<string, unknown> | undefined;
  const thumbNode = obj?.thumbnail;
  let candidates: Array<{ url?: string; width?: number }> = [];

  if (Array.isArray(thumbNode)) {
    candidates = thumbNode as Array<{ url?: string; width?: number }>;
  } else if (thumbNode && typeof thumbNode === 'object') {
    const contents = (thumbNode as Record<string, unknown>).contents;
    if (Array.isArray(contents)) {
      candidates = contents as Array<{ url?: string; width?: number }>;
    }
  }

  let bestUrl = '';
  let bestWidth = -1;
  for (const item of candidates) {
    const url = typeof item?.url === 'string' ? item.url : '';
    if (!url || !isSafeImageUrl(url)) continue;
    const width = typeof item?.width === 'number' ? item.width : 0;
    if (width >= bestWidth) {
      bestWidth = width;
      bestUrl = url;
    }
  }
  return bestUrl;
}

function normalizeTrack(raw: Record<string, unknown>, fallbackKind: 'song' | 'video' = 'song'): MusicTrack | null {
  const id = typeof raw.id === 'string' ? raw.id : typeof raw.video_id === 'string' ? raw.video_id : '';
  if (!isValidVideoId(id)) return null;

  const title = extractText(raw.title) || extractText(raw.name);
  if (!title) return null;

  const rawArtists = Array.isArray(raw.artists)
    ? raw.artists
    : Array.isArray(raw.authors)
      ? raw.authors
      : [];

  let artists: string[] = rawArtists
    .map((a) => extractText(a))
    .filter((name) => Boolean(name));

  const subtitleText = extractText(raw.subtitle);
  if (artists.length === 0 && subtitleText) {
    const parts = subtitleText.split(/[•·]/).map((p) => p.trim()).filter(Boolean);
    if (parts.length > 0 && !/views$/i.test(parts[0])) {
      artists = [parts[0]];
    }
  }
  if (artists.length === 0 && raw.author) {
    const authorName = extractText(raw.author);
    if (authorName) artists = [authorName];
  }
  if (artists.length === 0) artists = ['Unknown artist'];

  const albumObj = raw.album as Record<string, unknown> | undefined;
  const album = extractText(albumObj) || undefined;
  const albumId = typeof albumObj?.id === 'string' && isValidBrowseId(albumObj.id) ? albumObj.id : undefined;

  const durationObj = raw.duration as Record<string, unknown> | undefined;
  const durationText = extractText(durationObj) || '';
  const durationSeconds =
    typeof durationObj?.seconds === 'number' && durationObj.seconds > 0
      ? durationObj.seconds
      : parseDurationToSeconds(durationText);

  const rawThumb = pickBestRawThumb(raw);
  const thumbnail = upgradeThumbnailUrl(rawThumb, 800) || buildYoutubeFallbackThumb(id, rawThumb);
  const thumbnailHd = upgradeThumbnailUrl(rawThumb, 1200) || thumbnail;
  const thumbnailFallback = buildYoutubeFallbackThumb(id, rawThumb);

  const views = typeof raw.views === 'string' ? raw.views : undefined;
  const kind: 'song' | 'video' = raw.item_type === 'video' ? 'video' : fallbackKind;
  const badges = Array.isArray(raw.badges) ? raw.badges : [];
  const explicit = badges.some((b) => JSON.stringify(b).toLowerCase().includes('explicit'));

  return {
    id,
    title,
    artist: artists.join(', '),
    artists,
    album,
    albumId,
    duration: durationText,
    durationSeconds,
    thumbnail,
    thumbnailHd,
    thumbnailFallback,
    kind,
    views,
    explicit,
  };
}

function normalizeAlbum(raw: Record<string, unknown>): MusicAlbum | null {
  const id = typeof raw.id === 'string' ? raw.id : '';
  if (!isValidBrowseId(id)) return null;
  const title = extractText(raw.title) || extractText(raw.name);
  if (!title) return null;

  let artist = extractText(raw.author);
  const subtitleText = extractText(raw.subtitle);
  if (!artist && subtitleText) {
    const parts = subtitleText.split(/[•·]/).map((p) => p.trim()).filter(Boolean);
    artist = parts.length >= 2 ? parts[1] : parts[0] || 'Artist';
  }
  if (!artist) artist = 'Artist';

  const year = typeof raw.year === 'string' ? raw.year : undefined;
  const rawThumb = pickBestRawThumb(raw);
  const thumbnail = upgradeThumbnailUrl(rawThumb, 800);
  const thumbnailHd = upgradeThumbnailUrl(rawThumb, 1200);

  return {
    id,
    title,
    artist,
    year,
    thumbnail,
    thumbnailHd,
    thumbnailFallback: rawThumb,
    kind: 'album',
  };
}

function normalizeArtist(raw: Record<string, unknown>): MusicArtist | null {
  const id = typeof raw.id === 'string' ? raw.id : '';
  if (!isValidBrowseId(id)) return null;
  const name = extractText(raw.name) || extractText(raw.title);
  if (!name) return null;

  const subscribers = typeof raw.subscribers === 'string' ? raw.subscribers : extractText(raw.subtitle) || undefined;
  const rawThumb = pickBestRawThumb(raw);
  const thumbnail = upgradeThumbnailUrl(rawThumb, 640);
  const thumbnailHd = upgradeThumbnailUrl(rawThumb, 1000);

  return {
    id,
    name,
    subscribers,
    thumbnail,
    thumbnailHd,
    kind: 'artist',
  };
}

function extractShelfContents(sec: Record<string, unknown>): Array<Record<string, unknown>> {
  return Array.isArray(sec.contents) ? (sec.contents as Array<Record<string, unknown>>) : [];
}

async function fetchHomeData(): Promise<MusicHomeData> {
  const cached = getCached<MusicHomeData>('home');
  if (cached) return cached;

  const yt = await getInnerTube();
  const [explore, curatedSearch] = await Promise.all([
    yt.music.getExplore().catch(() => null),
    yt.music.search('Khruangbin', { type: 'song' }).catch(() => null),
  ]);

  let newAlbums: MusicAlbum[] = [];
  let trending: MusicTrack[] = [];
  let newVideos: MusicTrack[] = [];

  if (explore && Array.isArray(explore.sections)) {
    for (const section of explore.sections as unknown as Array<Record<string, unknown>>) {
      const headerObj = section.header as Record<string, unknown> | undefined;
      const heading = extractText(headerObj?.title).toLowerCase();
      const contents = extractShelfContents(section);

      if (heading.includes('album') || heading.includes('single')) {
        newAlbums = contents
          .map((item) => normalizeAlbum(item))
          .filter((item): item is MusicAlbum => Boolean(item))
          .slice(0, 12);
      } else if (heading.includes('trending')) {
        trending = dedupeTracks(
          contents
            .map((item) => normalizeTrack(item, 'song'))
            .filter((item): item is MusicTrack => Boolean(item))
        ).slice(0, 16);
      } else if (heading.includes('video')) {
        newVideos = dedupeTracks(
          contents
            .map((item) => normalizeTrack(item, 'video'))
            .filter((item): item is MusicTrack => Boolean(item))
        ).slice(0, 12);
      }
    }
  }

  const featuredAll = Array.isArray(curatedSearch?.songs?.contents)
    ? dedupeTracks(
        (curatedSearch!.songs!.contents as unknown as Array<Record<string, unknown>>)
          .map((item) => normalizeTrack(item, 'song'))
          .filter((item): item is MusicTrack => Boolean(item))
      )
    : [];

  const singlesFirst = [
    ...featuredAll.filter((t) => t.durationSeconds > 90 && t.durationSeconds <= 480),
    ...featuredAll.filter((t) => !(t.durationSeconds > 90 && t.durationSeconds <= 480)),
  ];

  const featured = singlesFirst.length > 0 ? singlesFirst.slice(0, 10) : trending.slice(0, 8);

  const payload: MusicHomeData = {
    featured,
    newAlbums,
    trending: trending.length > 0 ? trending : featured,
    newVideos,
    source: 'innertube',
  };

  setCached('home', payload, 5 * 60 * 1000);
  return payload;
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '64kb' }));

// Security headers suitable for embedding and clean framing inside AI Studio
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/ytmusic/home', async (_req, res) => {
  try {
    const data = await fetchHomeData();
    res.json(data);
  } catch (err) {
    console.error('[ytmusic/home] error:', err instanceof Error ? err.message : err);
    res.status(502).json({ error: 'Unable to load YouTube Music explore feed right now.' });
  }
});

app.get('/api/ytmusic/search', async (req, res) => {
  const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const rawType = typeof req.query.type === 'string' ? req.query.type.trim().toLowerCase() : 'all';

  if (!rawQuery) {
    res.status(400).json({ error: 'Search query is required.' });
    return;
  }
  if (rawQuery.length > 160) {
    res.status(400).json({ error: 'Search query is too long.' });
    return;
  }
  if (!ALLOWED_FILTERS.has(rawType)) {
    res.status(400).json({ error: 'Invalid search filter type.' });
    return;
  }

  const filter = rawType as SearchFilter;
  const cacheKey = `search:${filter}:${rawQuery.toLowerCase()}`;
  const cached = getCached<SearchResultsData>(cacheKey);
  if (cached) {
    res.json(cached);
    return;
  }

  try {
    const yt = await getInnerTube();
    let songsRaw: Array<Record<string, unknown>> = [];
    let videosRaw: Array<Record<string, unknown>> = [];
    let albumsRaw: Array<Record<string, unknown>> = [];
    let artistsRaw: Array<Record<string, unknown>> = [];

    if (filter === 'all') {
      const [sRes, vRes, aRes, rRes] = await Promise.allSettled([
        yt.music.search(rawQuery, { type: 'song' }),
        yt.music.search(rawQuery, { type: 'video' }),
        yt.music.search(rawQuery, { type: 'album' }),
        yt.music.search(rawQuery, { type: 'artist' }),
      ]);
      if (sRes.status === 'fulfilled') {
        songsRaw = (sRes.value.songs?.contents ?? []) as unknown as Array<Record<string, unknown>>;
      }
      if (vRes.status === 'fulfilled') {
        videosRaw = (vRes.value.videos?.contents ?? []) as unknown as Array<Record<string, unknown>>;
      }
      if (aRes.status === 'fulfilled') {
        albumsRaw = (aRes.value.albums?.contents ?? []) as unknown as Array<Record<string, unknown>>;
      }
      if (rRes.status === 'fulfilled') {
        artistsRaw = (rRes.value.artists?.contents ?? []) as unknown as Array<Record<string, unknown>>;
      }
    } else {
      const result = await yt.music.search(rawQuery, { type: filter });
      songsRaw = (result.songs?.contents ?? []) as unknown as Array<Record<string, unknown>>;
      videosRaw = (result.videos?.contents ?? []) as unknown as Array<Record<string, unknown>>;
      albumsRaw = (result.albums?.contents ?? []) as unknown as Array<Record<string, unknown>>;
      artistsRaw = (result.artists?.contents ?? []) as unknown as Array<Record<string, unknown>>;
    }

    const payload: SearchResultsData = {
      query: rawQuery,
      filter,
      songs: dedupeTracks(
        songsRaw.map((i) => normalizeTrack(i, 'song')).filter((x): x is MusicTrack => Boolean(x))
      ).slice(0, filter === 'all' ? 12 : 24),
      videos: dedupeTracks(
        videosRaw.map((i) => normalizeTrack(i, 'video')).filter((x): x is MusicTrack => Boolean(x))
      ).slice(0, filter === 'all' ? 6 : 18),
      albums: albumsRaw
        .map((i) => normalizeAlbum(i))
        .filter((x): x is MusicAlbum => Boolean(x))
        .slice(0, filter === 'all' ? 8 : 16),
      artists: artistsRaw
        .map((i) => normalizeArtist(i))
        .filter((x): x is MusicArtist => Boolean(x))
        .slice(0, filter === 'all' ? 6 : 12),
      source: 'innertube',
    };

    setCached(cacheKey, payload, 60 * 1000);
    res.json(payload);
  } catch (err) {
    console.error('[ytmusic/search] error:', err instanceof Error ? err.message : err);
    res.status(502).json({ error: 'YouTube Music search failed. Please try again.' });
  }
});

app.get('/api/ytmusic/suggestions', async (req, res) => {
  const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (!rawQuery || rawQuery.length > 120) {
    res.json({ suggestions: [] });
    return;
  }

  const cacheKey = `sug:${rawQuery.toLowerCase()}`;
  const cached = getCached<{ suggestions: string[] }>(cacheKey);
  if (cached) {
    res.json(cached);
    return;
  }

  try {
    const yt = await getInnerTube();
    const sections = await yt.music.getSearchSuggestions(rawQuery);
    const list: string[] = [];
    if (Array.isArray(sections)) {
      for (const sec of sections as unknown as Array<Record<string, unknown>>) {
        const contents = Array.isArray(sec.contents) ? sec.contents : [];
        for (const item of contents as Array<Record<string, unknown>>) {
          const text = extractText(item.suggestion) || extractText(item.title);
          if (text && !list.includes(text)) list.push(text);
          if (list.length >= 7) break;
        }
      }
    }
    const payload = { suggestions: list };
    setCached(cacheKey, payload, 60 * 1000);
    res.json(payload);
  } catch {
    res.json({ suggestions: [] });
  }
});

app.get('/api/ytmusic/upnext/:videoId', async (req, res) => {
  const { videoId } = req.params;
  if (!isValidVideoId(videoId)) {
    res.status(400).json({ error: 'Invalid video ID.' });
    return;
  }

  const cacheKey = `upnext:${videoId}`;
  const cached = getCached<{ tracks: MusicTrack[] }>(cacheKey);
  if (cached) {
    res.json(cached);
    return;
  }

  try {
    const yt = await getInnerTube();
    const upNext = await yt.music.getUpNext(videoId);
    const contents = Array.isArray(upNext?.contents)
      ? (upNext.contents as unknown as Array<Record<string, unknown>>)
      : [];

    const tracks = dedupeTracks(
      contents
        .map((item) => {
          const normalized = normalizeTrack(item, 'song');
          return normalized;
        })
        .filter((x): x is MusicTrack => Boolean(x))
    ).slice(0, 20);

    const payload = { tracks };
    setCached(cacheKey, payload, 5 * 60 * 1000);
    res.json(payload);
  } catch (err) {
    console.error('[ytmusic/upnext] error:', err instanceof Error ? err.message : err);
    res.status(502).json({ error: 'Could not load Up Next queue.' });
  }
});

app.get('/api/ytmusic/lyrics/:videoId', async (req, res) => {
  const { videoId } = req.params;
  if (!isValidVideoId(videoId)) {
    res.status(400).json({ error: 'Invalid video ID.' });
    return;
  }

  const cacheKey = `lyrics:${videoId}`;
  const cached = getCached<{ lyrics: string | null; source?: string }>(cacheKey);
  if (cached) {
    res.json(cached);
    return;
  }

  try {
    const yt = await getInnerTube();
    const data = await yt.music.getLyrics(videoId);
    const rawLyrics = data?.description?.text?.trim() || null;
    const footer = data?.footer?.text?.trim() || undefined;
    const payload = { lyrics: rawLyrics, source: footer };
    setCached(cacheKey, payload, 10 * 60 * 1000);
    res.json(payload);
  } catch {
    res.json({ lyrics: null });
  }
});

app.get('/api/ytmusic/album/:browseId', async (req, res) => {
  const { browseId } = req.params;
  if (!isValidBrowseId(browseId)) {
    res.status(400).json({ error: 'Invalid album ID.' });
    return;
  }

  const cacheKey = `album:${browseId}`;
  const cached = getCached<AlbumDetailData>(cacheKey);
  if (cached) {
    res.json(cached);
    return;
  }

  try {
    const yt = await getInnerTube();
    const album = await yt.music.getAlbum(browseId);
    const header = (album?.header ?? {}) as Record<string, unknown>;
    const title = extractText(header.title) || 'Album';
    const subtitle = extractText(header.subtitle);
    const rawThumb = pickBestRawThumb(header);
    const thumbnail = upgradeThumbnailUrl(rawThumb, 800);
    const thumbnailHd = upgradeThumbnailUrl(rawThumb, 1200);
    const artist = subtitle ? subtitle.split(/[•·]/)[0]?.trim() || 'Artist' : 'Artist';
    const yearMatch = subtitle?.match(/\b(19|20)\d{2}\b/);
    const year = yearMatch ? yearMatch[0] : undefined;

    const rawTracks = Array.isArray(album?.contents)
      ? (album.contents as unknown as Array<Record<string, unknown>>)
      : [];

    const mappedTracks: Array<MusicTrack | null> = rawTracks.map((item) => {
      const t = normalizeTrack(item, 'song');
      if (!t) return null;
      return {
        ...t,
        artist: t.artist === 'Unknown artist' ? artist : t.artist,
        artists: t.artists[0] === 'Unknown artist' ? [artist] : t.artists,
        album: title,
        albumId: browseId,
        thumbnail: t.thumbnail || thumbnail,
        thumbnailHd: t.thumbnailHd || thumbnailHd,
      };
    });

    const tracks = dedupeTracks(
      mappedTracks.filter((x): x is MusicTrack => x !== null)
    );

    const payload: AlbumDetailData = {
      id: browseId,
      title,
      artist,
      year,
      trackCount: tracks.length ? `${tracks.length} tracks` : undefined,
      thumbnail,
      thumbnailHd,
      tracks,
    };

    setCached(cacheKey, payload, 10 * 60 * 1000);
    res.json(payload);
  } catch (err) {
    console.error('[ytmusic/album] error:', err instanceof Error ? err.message : err);
    res.status(502).json({ error: 'Unable to load album details.' });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Clair music server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
