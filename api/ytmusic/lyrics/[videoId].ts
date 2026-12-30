import { fetchLyrics } from '../../../server/ytmusicService.ts';
import { isValidVideoId } from '../../../src/utils/musicHelpers.ts';
import {
  applySecurityHeaders,
  enforceRateLimit,
  handleMethodNotAllowed,
  readQueryParam,
  sendJson,
  type VercelRequestLike,
  type VercelResponseLike,
} from '../../_lib.ts';

export default async function handler(req: VercelRequestLike, res: VercelResponseLike) {
  applySecurityHeaders(res);
  if (handleMethodNotAllowed(req, res)) return;
  if (!enforceRateLimit(req, res, 'api')) return;

  const videoId = readQueryParam(req, 'videoId');
  if (!isValidVideoId(videoId)) {
    sendJson(res, 400, { error: 'Invalid video ID.' });
    return;
  }

  const title = readQueryParam(req, 'title').slice(0, 140);
  const artist = readQueryParam(req, 'artist').slice(0, 120);
  const durationRaw = Number.parseFloat(readQueryParam(req, 'duration'));
  const duration = Number.isFinite(durationRaw) && durationRaw > 0 ? durationRaw : 0;

  try {
    const payload = await fetchLyrics({ videoId, title, artist, duration });
    sendJson(res, 200, payload, 'public, s-maxage=600, max-age=600, stale-while-revalidate=1800');
  } catch {
    sendJson(res, 200, { lyrics: null, syncedLyrics: null });
  }
}
