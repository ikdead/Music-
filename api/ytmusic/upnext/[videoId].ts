import { fetchUpNext } from '../../../server/ytmusicService.ts';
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

  try {
    const tracks = await fetchUpNext(videoId);
    sendJson(res, 200, { tracks }, 'public, s-maxage=180, max-age=180, stale-while-revalidate=600');
  } catch (err) {
    console.error('[api/ytmusic/upnext] error:', err instanceof Error ? err.message : err);
    sendJson(res, 502, { error: 'Could not load Up Next queue.' });
  }
}
