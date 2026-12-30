import { ALLOWED_FILTERS, searchCatalog } from '../../server/ytmusicService.ts';
import type { SearchFilter } from '../../src/types/music.ts';
import {
  applySecurityHeaders,
  enforceRateLimit,
  handleMethodNotAllowed,
  readQueryParam,
  sendJson,
  type VercelRequestLike,
  type VercelResponseLike,
} from '../_lib.ts';

export default async function handler(req: VercelRequestLike, res: VercelResponseLike) {
  applySecurityHeaders(res);
  if (handleMethodNotAllowed(req, res)) return;
  if (!enforceRateLimit(req, res, 'api')) return;

  const rawQuery = readQueryParam(req, 'q');
  const rawType = (readQueryParam(req, 'type') || 'all').toLowerCase();

  if (!rawQuery) {
    sendJson(res, 400, { error: 'Search query is required.' });
    return;
  }
  if (rawQuery.length > 160) {
    sendJson(res, 400, { error: 'Search query is too long.' });
    return;
  }
  if (!ALLOWED_FILTERS.has(rawType)) {
    sendJson(res, 400, { error: 'Invalid search filter type.' });
    return;
  }

  try {
    const payload = await searchCatalog(rawQuery, rawType as SearchFilter);
    sendJson(res, 200, payload, 'public, s-maxage=60, max-age=60, stale-while-revalidate=240');
  } catch (err) {
    console.error('[api/ytmusic/search] error:', err instanceof Error ? err.message : err);
    sendJson(res, 502, { error: 'YouTube Music search failed. Please try again.' });
  }
}
