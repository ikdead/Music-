import { apiCache } from '../server/ytmusicService.ts';
import {
  applySecurityHeaders,
  enforceRateLimit,
  handleMethodNotAllowed,
  sendJson,
  type VercelRequestLike,
  type VercelResponseLike,
} from './_lib.ts';

export default function handler(req: VercelRequestLike, res: VercelResponseLike) {
  applySecurityHeaders(res);
  if (handleMethodNotAllowed(req, res)) return;
  if (!enforceRateLimit(req, res, 'api')) return;

  sendJson(
    res,
    200,
    {
      ok: true,
      runtime: 'vercel',
      cache: apiCache.getStats(),
    },
    'no-store'
  );
}
