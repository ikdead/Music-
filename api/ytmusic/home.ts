import { fetchHomeData } from '../../server/ytmusicService.ts';
import {
  applySecurityHeaders,
  enforceRateLimit,
  handleMethodNotAllowed,
  sendJson,
  type VercelRequestLike,
  type VercelResponseLike,
} from '../_lib.ts';

export default async function handler(req: VercelRequestLike, res: VercelResponseLike) {
  applySecurityHeaders(res);
  if (handleMethodNotAllowed(req, res)) return;
  if (!enforceRateLimit(req, res, 'api')) return;

  try {
    const data = await fetchHomeData();
    sendJson(res, 200, data, 'public, s-maxage=180, max-age=180, stale-while-revalidate=600');
  } catch (err) {
    console.error('[api/ytmusic/home] error:', err instanceof Error ? err.message : err);
    sendJson(res, 502, { error: 'Unable to load YouTube Music explore feed right now.' });
  }
}
