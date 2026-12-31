import { createRateLimiter } from '../server/security.ts';

export interface VercelRequestLike {
  method?: string;
  url?: string;
  headers: Record<string, string | string[] | undefined>;
  query?: Record<string, string | string[] | undefined>;
  body?: unknown;
}

export interface VercelResponseLike {
  statusCode: number;
  setHeader: (name: string, value: string | string[]) => unknown;
  end: (body?: unknown) => unknown;
}

const apiLimiter = createRateLimiter({ windowMs: 60 * 1000, maxRequests: 140 });
const artworkLimiter = createRateLimiter({ windowMs: 60 * 1000, maxRequests: 180 });
const MAX_JSON_BODY_BYTES = 128 * 1024;

export function applySecurityHeaders(res: VercelResponseLike): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
}

function getClientIp(req: VercelRequestLike): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string') return fwd.split(',')[0]?.trim() || 'unknown';
  if (Array.isArray(fwd)) return fwd[0]?.trim() || 'unknown';
  return 'unknown';
}

export function enforceRateLimit(
  req: VercelRequestLike,
  res: VercelResponseLike,
  kind: 'api' | 'artwork' = 'api'
): boolean {
  const limiter = kind === 'artwork' ? artworkLimiter : apiLimiter;
  const max = kind === 'artwork' ? 180 : 140;
  const result = limiter.check(getClientIp(req));
  res.setHeader('X-RateLimit-Limit', String(max));
  res.setHeader('X-RateLimit-Remaining', String(result.remaining));
  res.setHeader('X-RateLimit-Reset', String(Math.ceil(result.resetAt / 1000)));
  if (!result.allowed) {
    res.setHeader('Retry-After', String(Math.max(1, Math.ceil((result.resetAt - Date.now()) / 1000))));
    sendJson(res, 429, { error: 'Too many requests. Please slow down and try again.' });
    return false;
  }
  return true;
}

export function readQueryParam(req: VercelRequestLike, key: string): string {
  const fromQuery = req.query?.[key];
  if (typeof fromQuery === 'string') return fromQuery.trim();
  if (Array.isArray(fromQuery)) return (fromQuery[0] || '').trim();
  if (req.url) {
    try {
      const parsed = new URL(req.url, 'http://localhost');
      return (parsed.searchParams.get(key) || '').trim();
    } catch {
      return '';
    }
  }
  return '';
}

export async function readJsonBody(req: VercelRequestLike): Promise<Record<string, unknown>> {
  const existing = req.body;
  if (existing && typeof existing === 'object' && !Array.isArray(existing)) {
    return existing as Record<string, unknown>;
  }
  if (typeof existing === 'string') {
    if (existing.length > MAX_JSON_BODY_BYTES) return {};
    try {
      const parsed = JSON.parse(existing);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : {};
    } catch {
      return {};
    }
  }

  const stream = req as unknown as AsyncIterable<Uint8Array | string>;
  if (typeof stream?.[Symbol.asyncIterator] !== 'function') {
    return {};
  }

  try {
    const chunks: Buffer[] = [];
    let total = 0;
    for await (const chunk of stream) {
      const buf = typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : Buffer.from(chunk);
      total += buf.byteLength;
      if (total > MAX_JSON_BODY_BYTES) return {};
      chunks.push(buf);
    }
    if (chunks.length === 0) return {};
    const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

export function sendJson(
  res: VercelResponseLike,
  status: number,
  body: unknown,
  cacheControl?: string
): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (cacheControl) res.setHeader('Cache-Control', cacheControl);
  res.end(JSON.stringify(body));
}

export function handleMethodNotAllowed(req: VercelRequestLike, res: VercelResponseLike): boolean {
  if (req.method && req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    sendJson(res, 405, { error: 'Method not allowed.' });
    return true;
  }
  return false;
}
