import { fetchAlbumDetail } from '../../../server/ytmusicService.ts';
import { isValidBrowseId } from '../../../src/utils/musicHelpers.ts';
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

  const browseId = readQueryParam(req, 'browseId');
  if (!isValidBrowseId(browseId)) {
    sendJson(res, 400, { error: 'Invalid album ID.' });
    return;
  }

  try {
    const payload = await fetchAlbumDetail(browseId);
    sendJson(res, 200, payload, 'public, s-maxage=300, max-age=300, stale-while-revalidate=1800');
  } catch (err) {
    console.error('[api/ytmusic/album] error:', err instanceof Error ? err.message : err);
    sendJson(res, 502, { error: 'Unable to load album details.' });
  }
}
