import { isAllowedArtworkUrl } from '../server/security.ts';
import {
  applySecurityHeaders,
  enforceRateLimit,
  handleMethodNotAllowed,
  readQueryParam,
  sendJson,
  type VercelRequestLike,
  type VercelResponseLike,
} from './_lib.ts';

const MAX_ARTWORK_BYTES = 6 * 1024 * 1024;

export default async function handler(req: VercelRequestLike, res: VercelResponseLike) {
  applySecurityHeaders(res);
  if (handleMethodNotAllowed(req, res)) return;
  if (!enforceRateLimit(req, res, 'artwork')) return;

  const rawUrl = readQueryParam(req, 'url');
  if (!isAllowedArtworkUrl(rawUrl)) {
    sendJson(res, 400, { error: 'Invalid or disallowed artwork URL.' });
    return;
  }

  try {
    const upstream = await fetch(rawUrl, {
      redirect: 'manual',
      signal: AbortSignal.timeout(5000),
      headers: { Accept: 'image/*' },
    });

    if (!upstream.ok) {
      res.statusCode = upstream.status === 404 ? 404 : 502;
      res.end();
      return;
    }

    const contentType = (upstream.headers.get('content-type') || '').toLowerCase();
    if (!contentType.startsWith('image/')) {
      sendJson(res, 415, { error: 'Upstream resource is not an image.' });
      return;
    }

    const lengthHeader = upstream.headers.get('content-length');
    if (lengthHeader && Number(lengthHeader) > MAX_ARTWORK_BYTES) {
      sendJson(res, 413, { error: 'Artwork exceeds size limit.' });
      return;
    }

    const buffer = Buffer.from(await upstream.arrayBuffer());
    if (buffer.byteLength > MAX_ARTWORK_BYTES) {
      sendJson(res, 413, { error: 'Artwork exceeds size limit.' });
      return;
    }

    res.statusCode = 200;
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, s-maxage=86400, max-age=86400, immutable');
    res.end(buffer);
  } catch {
    res.statusCode = 502;
    res.end();
  }
}
