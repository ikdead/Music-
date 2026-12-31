import {
  applySecurityHeaders,
  enforceRateLimit,
  readJsonBody,
  readQueryParam,
  sendJson,
  type VercelRequestLike,
  type VercelResponseLike,
} from '../_lib.ts';
import {
  extractSpotifyPlaylistId,
  importSpotifyPlaylist,
  resolveTracksOnYouTubeMusic,
  type ImportedSpotifyTrack,
} from '../../server/spotifyService.ts';

export default async function handler(req: VercelRequestLike, res: VercelResponseLike): Promise<void> {
  applySecurityHeaders(res);
  if (!enforceRateLimit(req, res, 'api')) return;

  if (req.method === 'POST') {
    const body = await readJsonBody(req);
    const url = typeof body.url === 'string' ? body.url.trim() : '';
    const offset = typeof body.offset === 'number' && Number.isFinite(body.offset) ? Math.floor(body.offset) : 0;
    const batchSize = typeof body.batchSize === 'number' && Number.isFinite(body.batchSize) ? Math.floor(body.batchSize) : 40;
    const rawList = Array.isArray(body.tracks) ? body.tracks : null;

    if (rawList) {
      const items: ImportedSpotifyTrack[] = rawList
        .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === 'object' && typeof (t as Record<string, unknown>).title === 'string'))
        .slice(0, 80)
        .map((t) => ({
          title: String(t.title).slice(0, 140),
          artist: typeof t.artist === 'string' ? t.artist.slice(0, 120) : '',
        }));
      const resolved = await resolveTracksOnYouTubeMusic(items, 80);
      sendJson(res, 200, resolved, 'no-store');
      return;
    }

    if (!extractSpotifyPlaylistId(url)) {
      sendJson(res, 400, { error: 'Please provide a valid public Spotify playlist URL.' });
      return;
    }

    try {
      const data = await importSpotifyPlaylist(url, offset, batchSize);
      sendJson(res, 200, data, 'no-store');
    } catch (err) {
      sendJson(res, 502, {
        error: err instanceof Error ? err.message : 'Unable to import Spotify playlist.',
      });
    }
    return;
  }

  if (req.method && req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, POST, HEAD');
    sendJson(res, 405, { error: 'Method not allowed.' });
    return;
  }

  const url = readQueryParam(req, 'url');
  const offsetRaw = Number.parseInt(readQueryParam(req, 'offset') || '0', 10);
  const offset = Number.isFinite(offsetRaw) ? offsetRaw : 0;
  if (!extractSpotifyPlaylistId(url)) {
    sendJson(res, 400, { error: 'Please provide a valid public Spotify playlist URL.' });
    return;
  }

  try {
    const data = await importSpotifyPlaylist(url, offset, 40);
    sendJson(res, 200, data, 'no-store');
  } catch (err) {
    sendJson(res, 502, {
      error: err instanceof Error ? err.message : 'Unable to import Spotify playlist.',
    });
  }
}
