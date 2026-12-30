import { fetchSuggestions } from '../../server/ytmusicService.ts';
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
  if (!rawQuery || rawQuery.length > 120) {
    sendJson(res, 200, { suggestions: [] });
    return;
  }

  try {
    const suggestions = await fetchSuggestions(rawQuery);
    sendJson(res, 200, { suggestions }, 'public, s-maxage=60, max-age=60');
  } catch {
    sendJson(res, 200, { suggestions: [] });
  }
}
