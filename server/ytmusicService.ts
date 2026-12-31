import { Innertube } from 'youtubei.js';
import {
  upgradeThumbnailUrl,
  buildYoutubeFallbackThumb,
  isValidVideoId,
  isValidBrowseId,
  parseDurationToSeconds,
  dedupeTracks,
  isSafeImageUrl,
  cleanLyricsQuery,
} from '../src/utils/musicHelpers.ts';
import type {
  MusicTrack,
  MusicAlbum,
  MusicArtist,
  MusicHomeData,
  SearchResultsData,
  SearchFilter,
  AlbumDetailData,
  LyricsData,
} from '../src/types/music.ts';
import { MemoryCache } from './cache.ts';

export const ALLOWED_FILTERS: ReadonlySet<string> = new Set([
  'all',
  'song',
  'video',
  'album',
  'artist',
]);

export const apiCache = new MemoryCache(240);

let ytPromise: Promise<Innertube> | null = null;
const inflightHome = { promise: null as Promise<MusicHomeData> | null };

export function resetInnerTube(): void {
  ytPromise = null;
}

export function getInnerTube(): Promise<Innertube> {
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

async function withInnerTubeRetry<T>(task: (yt: Innertube) => Promise<T>): Promise<T> {
  try {
    const yt = await getInnerTube();
    return await task(yt);
  } catch {
    resetInnerTube();
    const yt = await getInnerTube();
    return await task(yt);
  }
}

export function sanitizeArtistName(raw: string): string {
  return raw
    .replace(/[\x00-\x1f\x7f]/g, '')
    .replace(/^[,&•·\-\s]+|[,&•·\-\s]+$/g, '')
    .trim();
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

export function normalizeTrack(
  raw: Record<string, unknown>,
  fallbackKind: 'song' | 'video' = 'song'
): MusicTrack | null {
  const id =
    typeof raw.id === 'string'
      ? raw.id
      : typeof raw.video_id === 'string'
        ? raw.video_id
        : '';
  if (!isValidVideoId(id)) return null;

  const title = extractText(raw.title) || extractText(raw.name);
  if (!title) return null;

  const rawArtists = Array.isArray(raw.artists)
    ? raw.artists
    : Array.isArray(raw.authors)
      ? raw.authors
      : [];

  let artists: string[] = rawArtists
    .map((a) => sanitizeArtistName(extractText(a)))
    .filter((name) => Boolean(name));

  const subtitleText = extractText(raw.subtitle);
  if (artists.length === 0 && subtitleText) {
    const parts = subtitleText
      .split(/[•·]/)
      .map((p) => sanitizeArtistName(p))
      .filter(Boolean);
    if (parts.length > 0 && !/views$/i.test(parts[0])) {
      artists = [parts[0]];
    }
  }
  const bylineText = extractText(raw.long_byline) || extractText(raw.short_byline);
  if (artists.length === 0 && bylineText) {
    const parts = bylineText
      .split(/[•·]/)
      .map((p) => sanitizeArtistName(p))
      .filter(Boolean);
    if (parts.length > 0 && !/views$/i.test(parts[0])) {
      artists = [parts[0]];
    }
  }
  if (artists.length === 0 && raw.author) {
    const authorName = sanitizeArtistName(extractText(raw.author));
    if (authorName) artists = [authorName];
  }
  if (artists.length === 0) artists = ['Unknown artist'];

  const albumObj = raw.album as Record<string, unknown> | undefined;
  const album = extractText(albumObj) || undefined;
  const albumId =
    typeof albumObj?.id === 'string' && isValidBrowseId(albumObj.id)
      ? albumObj.id
      : undefined;

  const durationObj = raw.duration as Record<string, unknown> | undefined;
  const durationText = extractText(durationObj) || '';
  const durationSeconds =
    typeof durationObj?.seconds === 'number' && durationObj.seconds > 0
      ? durationObj.seconds
      : parseDurationToSeconds(durationText);

  const rawThumb = pickBestRawThumb(raw);
  const thumbnail =
    upgradeThumbnailUrl(rawThumb, 800) || buildYoutubeFallbackThumb(id, rawThumb);
  const thumbnailHd = upgradeThumbnailUrl(rawThumb, 1200) || thumbnail;
  const thumbnailFallback = buildYoutubeFallbackThumb(id, rawThumb);

  const views = typeof raw.views === 'string' ? raw.views : undefined;
  const kind: 'song' | 'video' = raw.item_type === 'video' ? 'video' : fallbackKind;
  const badges = Array.isArray(raw.badges) ? raw.badges : [];
  const explicit = badges.some((b) =>
    JSON.stringify(b).toLowerCase().includes('explicit')
  );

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

  let artist = sanitizeArtistName(extractText(raw.author));
  const subtitleText = extractText(raw.subtitle);
  if (!artist && subtitleText) {
    const parts = subtitleText
      .split(/[•·]/)
      .map((p) => sanitizeArtistName(p))
      .filter(Boolean);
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

  const subscribers =
    typeof raw.subscribers === 'string'
      ? raw.subscribers
      : extractText(raw.subtitle) || undefined;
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

function extractShelfContents(
  sec: Record<string, unknown>
): Array<Record<string, unknown>> {
  return Array.isArray(sec.contents)
    ? (sec.contents as Array<Record<string, unknown>>)
    : [];
}

function pickCuratedSingles(
  rawGroups: Array<Array<Record<string, unknown>>>,
  limit = 12
): MusicTrack[] {
  const normalizedGroups = rawGroups.map((group) =>
    dedupeTracks(
      group
        .map((item) => normalizeTrack(item, 'song'))
        .filter((item): item is MusicTrack => Boolean(item))
    )
  );

  const mixed: MusicTrack[] = [];
  const maxLen = Math.max(0, ...normalizedGroups.map((g) => g.length));
  for (let i = 0; i < maxLen; i += 1) {
    for (const group of normalizedGroups) {
      if (group[i]) mixed.push(group[i]);
    }
  }

  const deduped = dedupeTracks(mixed);
  const singles = deduped.filter(
    (t) => t.durationSeconds > 60 && t.durationSeconds <= 480
  );
  const rest = deduped.filter(
    (t) => !(t.durationSeconds > 60 && t.durationSeconds <= 480)
  );
  return [...singles, ...rest].slice(0, limit);
}

async function refreshHomeData(): Promise<MusicHomeData> {
  if (inflightHome.promise) return inflightHome.promise;

  inflightHome.promise = (async () => {
    const yt = await getInnerTube();
    const [explore, hindiRes, punjabiRes, driftPhonkRes, brazilPhonkRes, curatedSearch] =
      await Promise.all([
        yt.music.getExplore().catch(() => null),
        yt.music.search('top hindi bollywood hit songs', { type: 'song' }).catch(() => null),
        yt.music.search('trending punjabi hit songs', { type: 'song' }).catch(() => null),
        yt.music.search('best drift phonk songs', { type: 'song' }).catch(() => null),
        yt.music.search('viral brazilian phonk', { type: 'song' }).catch(() => null),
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

    const indianMusic = pickCuratedSingles(
      [
        (hindiRes?.songs?.contents ?? []) as unknown as Array<Record<string, unknown>>,
        (punjabiRes?.songs?.contents ?? []) as unknown as Array<Record<string, unknown>>,
      ],
      12
    );

    const phonk = pickCuratedSingles(
      [
        (driftPhonkRes?.songs?.contents ?? []) as unknown as Array<Record<string, unknown>>,
        (brazilPhonkRes?.songs?.contents ?? []) as unknown as Array<Record<string, unknown>>,
      ],
      12
    );

    const fallbackFeatured = Array.isArray(curatedSearch?.songs?.contents)
      ? pickCuratedSingles(
          [curatedSearch!.songs!.contents as unknown as Array<Record<string, unknown>>],
          10
        )
      : [];

    const featured =
      indianMusic.length > 0 || phonk.length > 0
        ? dedupeTracks([
            ...indianMusic.slice(0, 1),
            ...phonk.slice(0, 1),
            ...indianMusic.slice(1, 5),
            ...phonk.slice(1, 5),
            ...fallbackFeatured,
          ]).slice(0, 10)
        : fallbackFeatured.length > 0
          ? fallbackFeatured
          : trending.slice(0, 8);

    const payload: MusicHomeData = {
      featured,
      indianMusic,
      phonk,
      newAlbums,
      trending: trending.length > 0 ? trending : featured,
      newVideos,
      source: 'innertube',
    };

    // Fresh for 5 min, servable stale while revalidating for 30 min
    apiCache.set('home', payload, 5 * 60 * 1000, 30 * 60 * 1000);
    return payload;
  })().finally(() => {
    inflightHome.promise = null;
  });

  return inflightHome.promise;
}

export async function fetchHomeData(): Promise<MusicHomeData> {
  const fresh = apiCache.getFresh<MusicHomeData>('home');
  if (fresh) return fresh;

  const stale = apiCache.getStale<MusicHomeData>('home');
  if (stale) {
    // Revalidate in the background so users get instant responses
    refreshHomeData().catch(() => {
      // Retain stale cache on transient upstream failure
    });
    return stale;
  }

  return refreshHomeData();
}

export function warmInnerTube(): void {
  getInnerTube().catch(() => {
    // Warm-up failure is non-fatal; next request retries cleanly
  });
}

function rankByQueryRelevance(tracks: MusicTrack[], rawQuery: string): MusicTrack[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return tracks;
  return [...tracks].sort((a, b) => {
    const score = (tr: MusicTrack): number => {
      const title = tr.title.toLowerCase();
      const artist = tr.artist.toLowerCase();
      if (title === q) return 100;
      if (title.startsWith(q)) return 80;
      if (title.includes(q)) return 60;
      if (artist.includes(q)) return 40;
      return 0;
    };
    return score(b) - score(a);
  });
}

async function computeSearchCatalog(
  rawQuery: string,
  filter: SearchFilter
): Promise<SearchResultsData> {
  let songsRaw: Array<Record<string, unknown>> = [];
  let videosRaw: Array<Record<string, unknown>> = [];
  let albumsRaw: Array<Record<string, unknown>> = [];
  let artistsRaw: Array<Record<string, unknown>> = [];

  if (filter === 'all') {
    const [sRes, vRes, aRes, rRes] = await Promise.allSettled([
      withInnerTubeRetry((yt) => yt.music.search(rawQuery, { type: 'song' })),
      withInnerTubeRetry((yt) => yt.music.search(rawQuery, { type: 'video' })),
      withInnerTubeRetry((yt) => yt.music.search(rawQuery, { type: 'album' })),
      withInnerTubeRetry((yt) => yt.music.search(rawQuery, { type: 'artist' })),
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
    const result = await withInnerTubeRetry((yt) => yt.music.search(rawQuery, { type: filter }));
    songsRaw = (result.songs?.contents ?? []) as unknown as Array<Record<string, unknown>>;
    videosRaw = (result.videos?.contents ?? []) as unknown as Array<Record<string, unknown>>;
    albumsRaw = (result.albums?.contents ?? []) as unknown as Array<Record<string, unknown>>;
    artistsRaw = (result.artists?.contents ?? []) as unknown as Array<Record<string, unknown>>;
  }

  const normalizedSongs = dedupeTracks(
    songsRaw
      .map((i) => normalizeTrack(i, 'song'))
      .filter((x): x is MusicTrack => Boolean(x))
  );
  const normalizedVideos = dedupeTracks(
    videosRaw
      .map((i) => normalizeTrack(i, 'video'))
      .filter((x): x is MusicTrack => Boolean(x))
  );

  return {
    query: rawQuery,
    filter,
    songs: rankByQueryRelevance(normalizedSongs, rawQuery).slice(0, filter === 'all' ? 20 : 30),
    videos: rankByQueryRelevance(normalizedVideos, rawQuery).slice(0, filter === 'all' ? 10 : 20),
    albums: albumsRaw
      .map((i) => normalizeAlbum(i))
      .filter((x): x is MusicAlbum => Boolean(x))
      .slice(0, filter === 'all' ? 12 : 18),
    artists: artistsRaw
      .map((i) => normalizeArtist(i))
      .filter((x): x is MusicArtist => Boolean(x))
      .slice(0, filter === 'all' ? 8 : 14),
    source: 'innertube',
  };
}

const inflightSearches = new Map<string, Promise<SearchResultsData>>();

export async function searchCatalog(
  rawQuery: string,
  filter: SearchFilter
): Promise<SearchResultsData> {
  const cacheKey = `search:${filter}:${rawQuery.toLowerCase()}`;
  const fresh = apiCache.getFresh<SearchResultsData>(cacheKey);
  if (fresh) return fresh;

  const stale = apiCache.getStale<SearchResultsData>(cacheKey);
  if (stale) {
    if (!inflightSearches.has(cacheKey)) {
      const p = computeSearchCatalog(rawQuery, filter)
        .then((payload) => {
          apiCache.set(cacheKey, payload, 3 * 60 * 1000, 15 * 60 * 1000);
          return payload;
        })
        .catch(() => stale)
        .finally(() => inflightSearches.delete(cacheKey));
      inflightSearches.set(cacheKey, p);
    }
    return stale;
  }

  const existing = inflightSearches.get(cacheKey);
  if (existing) return existing;

  const pending = computeSearchCatalog(rawQuery, filter)
    .then((payload) => {
      apiCache.set(cacheKey, payload, 3 * 60 * 1000, 15 * 60 * 1000);
      return payload;
    })
    .finally(() => inflightSearches.delete(cacheKey));
  inflightSearches.set(cacheKey, pending);
  return pending;
}

export async function fetchSuggestions(rawQuery: string): Promise<string[]> {
  const cacheKey = `sug:${rawQuery.toLowerCase()}`;
  const cached = apiCache.getFresh<string[]>(cacheKey);
  if (cached) return cached;

  const sections = await withInnerTubeRetry((yt) => yt.music.getSearchSuggestions(rawQuery));
  const list: string[] = [];
  if (Array.isArray(sections)) {
    for (const sec of sections as unknown as Array<Record<string, unknown>>) {
      const contents = Array.isArray(sec.contents) ? sec.contents : [];
      for (const item of contents as Array<Record<string, unknown>>) {
        const text = extractText(item.suggestion) || extractText(item.title);
        if (text && !list.includes(text)) list.push(text);
        if (list.length >= 8) break;
      }
    }
  }
  apiCache.set(cacheKey, list, 3 * 60 * 1000, 15 * 60 * 1000);
  return list;
}

export async function fetchUpNext(videoId: string): Promise<MusicTrack[]> {
  const cacheKey = `upnext:${videoId}`;
  const fresh = apiCache.getFresh<MusicTrack[]>(cacheKey);
  if (fresh) return fresh;

  const stale = apiCache.getStale<MusicTrack[]>(cacheKey);
  if (stale) {
    withInnerTubeRetry((yt) => yt.music.getUpNext(videoId))
      .then((upNext) => {
        const contents = Array.isArray(upNext?.contents)
          ? (upNext.contents as unknown as Array<Record<string, unknown>>)
          : [];
        const tracks = dedupeTracks(
          contents
            .map((item) => normalizeTrack(item, 'song'))
            .filter((x): x is MusicTrack => Boolean(x))
        ).slice(0, 25);
        if (tracks.length > 0) {
          apiCache.set(cacheKey, tracks, 8 * 60 * 1000, 30 * 60 * 1000);
        }
      })
      .catch(() => undefined);
    return stale;
  }

  const upNext = await withInnerTubeRetry((yt) => yt.music.getUpNext(videoId));
  const contents = Array.isArray(upNext?.contents)
    ? (upNext.contents as unknown as Array<Record<string, unknown>>)
    : [];

  const tracks = dedupeTracks(
    contents
      .map((item) => normalizeTrack(item, 'song'))
      .filter((x): x is MusicTrack => Boolean(x))
  ).slice(0, 25);

  apiCache.set(cacheKey, tracks, 8 * 60 * 1000, 30 * 60 * 1000);
  return tracks;
}

async function fetchLrcLibLyrics(params: {
  title: string;
  artist: string;
  duration: number;
}): Promise<LyricsData | null> {
  const { title, artist, duration } = params;
  if (!title) return null;
  const { cleanTitle, primaryArtist } = cleanLyricsQuery(title, artist);
  if (!cleanTitle) return null;
  const headers = { 'User-Agent': 'LyraMusicPlayer/1.0' };

  const pickBest = (item: Record<string, unknown> | null): LyricsData | null => {
    if (!item) return null;
    const synced =
      typeof item.syncedLyrics === 'string' && item.syncedLyrics.trim()
        ? item.syncedLyrics.trim()
        : null;
    const plain =
      typeof item.plainLyrics === 'string' && item.plainLyrics.trim()
        ? item.plainLyrics.trim()
        : null;
    if (!synced && !plain) return null;
    return {
      lyrics: plain,
      syncedLyrics: synced,
      source: synced ? 'Synced lyrics via LRCLIB' : 'Lyrics via LRCLIB',
    };
  };

  const selectBestFromList = (list: Array<Record<string, unknown>>): LyricsData | null => {
    if (!Array.isArray(list) || list.length === 0) return null;
    const syncedMatch =
      list.find((item) => {
        if (typeof item.syncedLyrics !== 'string' || !item.syncedLyrics.trim()) {
          return false;
        }
        if (duration > 10 && typeof item.duration === 'number') {
          return Math.abs(item.duration - duration) <= 10;
        }
        return true;
      }) ||
      list.find((item) => typeof item.syncedLyrics === 'string' && item.syncedLyrics.trim()) ||
      list.find((item) => typeof item.plainLyrics === 'string' && item.plainLyrics.trim()) ||
      list[0];
    return pickBest(syncedMatch);
  };

  let plainFallback: LyricsData | null = null;

  try {
    const getUrl = new URL('https://lrclib.net/api/get');
    getUrl.searchParams.set('track_name', cleanTitle);
    if (primaryArtist) getUrl.searchParams.set('artist_name', primaryArtist);
    if (duration > 10 && duration < 3600) {
      getUrl.searchParams.set('duration', String(Math.round(duration)));
    }

    const getRes = await fetch(getUrl.toString(), {
      headers,
      signal: AbortSignal.timeout(3500),
    });
    if (getRes.ok) {
      const json = (await getRes.json()) as Record<string, unknown>;
      const direct = pickBest(json);
      if (direct?.syncedLyrics) return direct;
      if (direct) plainFallback = direct;
    }
  } catch {
    // Fall through to LRCLIB search
  }

  try {
    const searchUrl = new URL('https://lrclib.net/api/search');
    searchUrl.searchParams.set('track_name', cleanTitle);
    if (primaryArtist) searchUrl.searchParams.set('artist_name', primaryArtist);

    const searchRes = await fetch(searchUrl.toString(), {
      headers,
      signal: AbortSignal.timeout(3500),
    });
    if (searchRes.ok) {
      const list = (await searchRes.json()) as Array<Record<string, unknown>>;
      const picked = selectBestFromList(list);
      if (picked?.syncedLyrics) return picked;
      if (picked && !plainFallback) plainFallback = picked;
    }
  } catch {
    // Fall through to broad q= search
  }

  // Broad fallback when artist was missing or a record label
  try {
    const qUrl = new URL('https://lrclib.net/api/search');
    qUrl.searchParams.set('q', primaryArtist ? `${cleanTitle} ${primaryArtist}` : cleanTitle);

    const qRes = await fetch(qUrl.toString(), {
      headers,
      signal: AbortSignal.timeout(3500),
    });
    if (qRes.ok) {
      const list = (await qRes.json()) as Array<Record<string, unknown>>;
      const picked = selectBestFromList(list);
      if (picked?.syncedLyrics) return picked;
      if (picked && !plainFallback) plainFallback = picked;
    }
  } catch {
    // Ignore and return fallback
  }

  return plainFallback;
}

export async function fetchLyrics(params: {
  videoId: string;
  title: string;
  artist: string;
  duration: number;
}): Promise<LyricsData> {
  const { videoId, title, artist, duration } = params;
  const cacheKey = `lyrics:v2:${videoId}:${title.toLowerCase()}`;
  const cached = apiCache.getFresh<LyricsData>(cacheKey);
  if (cached) return cached;

  const lrcResult = title ? await fetchLrcLibLyrics({ title, artist, duration }) : null;
  if (lrcResult?.syncedLyrics) {
    apiCache.set(cacheKey, lrcResult, 15 * 60 * 1000, 60 * 60 * 1000);
    return lrcResult;
  }

  try {
    const yt = await getInnerTube();
    const data = await yt.music.getLyrics(videoId);
    const rawLyrics = data?.description?.text?.trim() || null;
    const footer = data?.footer?.text?.trim() || undefined;
    if (rawLyrics) {
      const payload: LyricsData = {
        lyrics: rawLyrics,
        syncedLyrics: null,
        source: footer || lrcResult?.source,
      };
      apiCache.set(cacheKey, payload, 10 * 60 * 1000, 30 * 60 * 1000);
      return payload;
    }
  } catch {
    // Fall back to LRCLIB plain lyrics if available
  }

  const fallbackPayload: LyricsData = lrcResult || { lyrics: null, syncedLyrics: null };
  apiCache.set(cacheKey, fallbackPayload, 10 * 60 * 1000, 30 * 60 * 1000);
  return fallbackPayload;
}

export async function fetchAlbumDetail(browseId: string): Promise<AlbumDetailData> {
  const cacheKey = `album:${browseId}`;
  const cached = apiCache.getFresh<AlbumDetailData>(cacheKey);
  if (cached) return cached;

  const album = await withInnerTubeRetry((yt) => yt.music.getAlbum(browseId));
  const header = (album?.header ?? {}) as Record<string, unknown>;
  const title = extractText(header.title) || 'Album';
  const subtitle = extractText(header.subtitle);
  const rawThumb = pickBestRawThumb(header);
  const thumbnail = upgradeThumbnailUrl(rawThumb, 800);
  const thumbnailHd = upgradeThumbnailUrl(rawThumb, 1200);
  const artist = subtitle
    ? sanitizeArtistName(subtitle.split(/[•·]/)[0] || '') || 'Artist'
    : 'Artist';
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

  apiCache.set(cacheKey, payload, 10 * 60 * 1000, 60 * 60 * 1000);
  return payload;
}
