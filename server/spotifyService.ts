import { searchCatalog } from './ytmusicService.ts';
import type { MusicTrack } from '../src/types/music.ts';

export interface ImportedSpotifyTrack {
  title: string;
  artist: string;
  durationMs?: number;
}

export interface SpotifyImportResult {
  name: string;
  totalFound: number;
  tracks: MusicTrack[];
  unmatchedCount: number;
  warning?: string;
}

/**
 * Validates and extracts a Spotify playlist ID strictly from spotify.com HTTPS URLs (SSRF-safe).
 */
export function extractSpotifyPlaylistId(rawUrl: string): string | null {
  if (!rawUrl || typeof rawUrl !== 'string' || rawUrl.length > 500) return null;
  const trimmed = rawUrl.trim();
  if (/^[a-zA-Z0-9]{22}$/.test(trimmed)) return trimmed;
  const uriMatch = trimmed.match(/^spotify:playlist:([a-zA-Z0-9]{10,32})$/i);
  if (uriMatch) return uriMatch[1];
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    if (host !== 'open.spotify.com' && host !== 'play.spotify.com') return null;
    const match = parsed.pathname.match(/(?:\/intl-[a-z-]+)?\/playlist\/([a-zA-Z0-9]{10,32})/i);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

async function getSpotifyAnonymousToken(): Promise<string | null> {
  try {
    const res = await fetch(
      'https://open.spotify.com/get_access_token?reason=transport&productType=web_player',
      {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(6000),
      }
    );
    if (!res.ok) return null;
    const json = (await res.json()) as { accessToken?: string };
    return typeof json?.accessToken === 'string' ? json.accessToken : null;
  } catch {
    return null;
  }
}

/**
 * Fetches ALL tracks from a public Spotify playlist using paginated Web API requests
 * (offset 0, 100, 200, ... — no 100-track cap!). Falls back to Spotify embed HTML if
 * the anonymous token endpoint is rate-limited.
 */
async function fetchSpotifyPlaylistTracks(playlistId: string): Promise<{
  name: string;
  items: ImportedSpotifyTrack[];
  warning?: string;
}> {
  const token = await getSpotifyAnonymousToken();
  if (token) {
    try {
      const metaRes = await fetch(
        `https://api.spotify.com/v1/playlists/${encodeURIComponent(playlistId)}?fields=name,tracks(total,next,items(track(name,duration_ms,artists(name))))`,
        {
          headers: { Authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(8000),
        }
      );
      if (metaRes.ok) {
        const meta = (await metaRes.json()) as {
          name?: string;
          tracks?: {
            total?: number;
            next?: string | null;
            items?: Array<{
              track?: {
                name?: string;
                duration_ms?: number;
                artists?: Array<{ name?: string }>;
              };
            }>;
          };
        };

        const name = typeof meta.name === 'string' && meta.name.trim()
          ? meta.name.trim()
          : 'Spotify Playlist';
        const collected: ImportedSpotifyTrack[] = [];

        const pushPage = (
          items: Array<{
            track?: {
              name?: string;
              duration_ms?: number;
              artists?: Array<{ name?: string }>;
            };
          }> = []
        ) => {
          for (const entry of items) {
            const title = entry?.track?.name?.trim();
            if (!title) continue;
            const artist = Array.isArray(entry.track?.artists)
              ? entry.track!.artists!
                  .map((a) => a?.name?.trim())
                  .filter(Boolean)
                  .join(', ')
              : '';
            collected.push({
              title,
              artist,
              durationMs: entry.track?.duration_ms,
            });
          }
        };

        pushPage(meta.tracks?.items);

        // Paginate through EVERY remaining batch beyond 100 tracks
        const total = typeof meta.tracks?.total === 'number' ? meta.tracks.total : collected.length;
        let offset = 100;
        let pagesFetched = 1;
        const maxPages = 25; // Up to 2,500 tracks safely per request
        while (offset < total && pagesFetched < maxPages) {
          const pageRes = await fetch(
            `https://api.spotify.com/v1/playlists/${encodeURIComponent(playlistId)}/tracks?offset=${offset}&limit=100&fields=items(track(name,duration_ms,artists(name))),next`,
            {
              headers: { Authorization: `Bearer ${token}` },
              signal: AbortSignal.timeout(8000),
            }
          );
          if (!pageRes.ok) break;
          const pageJson = (await pageRes.json()) as {
            items?: Array<{
              track?: {
                name?: string;
                duration_ms?: number;
                artists?: Array<{ name?: string }>;
              };
            }>;
            next?: string | null;
          };
          if (!Array.isArray(pageJson.items) || pageJson.items.length === 0) break;
          pushPage(pageJson.items);
          offset += 100;
          pagesFetched += 1;
          if (!pageJson.next) break;
        }

        if (collected.length > 0) {
          return { name, items: collected };
        }
      }
    } catch {
      // Fall through to embed HTML parser
    }
  }

  // Fallback: Spotify public embed page (__NEXT_DATA__)
  try {
    const embedRes = await fetch(
      `https://open.spotify.com/embed/playlist/${encodeURIComponent(playlistId)}`,
      {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        },
        signal: AbortSignal.timeout(8000),
      }
    );
    if (!embedRes.ok) {
      return { name: 'Spotify Playlist', items: [], warning: 'Could not reach this Spotify playlist. Make sure it is public.' };
    }
    const html = await embedRes.text();
    const nextDataMatch = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
    if (!nextDataMatch) {
      return { name: 'Spotify Playlist', items: [], warning: 'Playlist data unavailable. Try pasting the track list directly.' };
    }
    const nextData = JSON.parse(nextDataMatch[1]) as {
      props?: {
        pageProps?: {
          state?: {
            data?: {
              entity?: {
                name?: string;
                trackList?: Array<{ title?: string; subtitle?: string; duration?: number }>;
              };
            };
          };
        };
      };
    };
    const entity = nextData?.props?.pageProps?.state?.data?.entity;
    const list = Array.isArray(entity?.trackList) ? entity!.trackList! : [];
    const items: ImportedSpotifyTrack[] = list
      .filter((t) => typeof t?.title === 'string' && t.title.trim())
      .map((t) => ({
        title: t.title!.trim(),
        artist: typeof t.subtitle === 'string' ? t.subtitle.trim() : '',
        durationMs: typeof t.duration === 'number' ? t.duration : undefined,
      }));
    return {
      name: entity?.name?.trim() || 'Spotify Playlist',
      items,
      warning: items.length === 100
        ? 'Spotify embed returned the first 100 tracks. Paste additional lines in Text mode for unlimited tracks.'
        : undefined,
    };
  } catch {
    return {
      name: 'Spotify Playlist',
      items: [],
      warning: 'Could not load this Spotify playlist right now. Ensure it is public or paste tracks in Text mode.',
    };
  }
}

export async function resolveTracksOnYouTubeMusic(
  items: ImportedSpotifyTrack[],
  maxResolve = 150
): Promise<{ tracks: MusicTrack[]; unmatchedCount: number }> {
  const tracks: MusicTrack[] = [];
  let unmatchedCount = 0;
  const targets = items.slice(0, maxResolve);
  const concurrency = 4;

  for (let i = 0; i < targets.length; i += concurrency) {
    const batch = targets.slice(i, i + concurrency);
    const results = await Promise.all(
      batch.map(async (item) => {
        const query = item.artist ? `${item.title} ${item.artist}` : item.title;
        try {
          const search = await searchCatalog(query, 'song');
          return search.songs[0] || null;
        } catch {
          return null;
        }
      })
    );
    for (const hit of results) {
      if (hit) tracks.push(hit);
      else unmatchedCount += 1;
    }
  }

  // Dedupe resolved tracks
  const seen = new Set<string>();
  const unique = tracks.filter((t) => {
    if (seen.has(t.id)) return false;
    seen.add(t.id);
    return true;
  });
  return { tracks: unique, unmatchedCount };
}

export async function importSpotifyPlaylist(
  url: string,
  offset = 0,
  batchSize = 40
): Promise<SpotifyImportResult & { nextOffset: number | null; rawTracks: ImportedSpotifyTrack[] }> {
  const playlistId = extractSpotifyPlaylistId(url);
  if (!playlistId) {
    throw new Error('Please enter a valid public Spotify playlist link.');
  }
  const { name, items, warning } = await fetchSpotifyPlaylistTracks(playlistId);
  if (items.length === 0) {
    return {
      name,
      totalFound: 0,
      tracks: [],
      unmatchedCount: 0,
      nextOffset: null,
      rawTracks: [],
      warning: warning || 'No tracks found in this playlist.',
    };
  }

  const safeOffset = Math.max(0, Math.min(items.length, offset));
  const safeBatch = Math.max(10, Math.min(80, batchSize));
  const slice = items.slice(safeOffset, safeOffset + safeBatch);
  const { tracks, unmatchedCount } = await resolveTracksOnYouTubeMusic(slice, safeBatch);
  const nextOffset = safeOffset + safeBatch < items.length ? safeOffset + safeBatch : null;

  return {
    name,
    totalFound: items.length,
    tracks,
    unmatchedCount,
    nextOffset,
    rawTracks: offset === 0 ? items : [],
    warning,
  };
}
