import type { Request, Response, NextFunction } from 'express';

const ALLOWED_ARTWORK_HOSTS: ReadonlySet<string> = new Set([
  'lh3.googleusercontent.com',
  'lh4.googleusercontent.com',
  'lh5.googleusercontent.com',
  'lh6.googleusercontent.com',
  'yt3.googleusercontent.com',
  'yt3.ggpht.com',
  'i.ytimg.com',
  'i9.ytimg.com',
  'img.youtube.com',
  'avatars.githubusercontent.com',
]);

/**
 * Validates that an artwork proxy target is strictly an HTTPS URL
 * on an allowlisted YouTube/Google image CDN host (blocks SSRF targets).
 */
export function isAllowedArtworkUrl(raw: string): boolean {
  if (!raw || raw.length > 2048) return false;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    if (parsed.port && parsed.port !== '443') return false;
    const hostname = parsed.hostname.toLowerCase();
    return ALLOWED_ARTWORK_HOSTS.has(hostname);
  } catch {
    return false;
  }
}

export interface RateLimiterOptions {
  windowMs: number;
  maxRequests: number;
  maxClients?: number;
}

interface ClientBucket {
  count: number;
  resetAt: number;
}

export function createRateLimiter(options: RateLimiterOptions) {
  const { windowMs, maxRequests, maxClients = 2000 } = options;
  const buckets = new Map<string, ClientBucket>();

  function check(clientKey: string, now = Date.now()): {
    allowed: boolean;
    remaining: number;
    resetAt: number;
  } {
    let bucket = buckets.get(clientKey);
    if (!bucket || now >= bucket.resetAt) {
      if (!bucket && buckets.size >= maxClients) {
        const oldestKey = buckets.keys().next().value;
        if (oldestKey !== undefined) buckets.delete(oldestKey);
      }
      bucket = { count: 0, resetAt: now + windowMs };
      buckets.set(clientKey, bucket);
    }

    if (bucket.count >= maxRequests) {
      return {
        allowed: false,
        remaining: 0,
        resetAt: bucket.resetAt,
      };
    }

    bucket.count += 1;
    return {
      allowed: true,
      remaining: Math.max(0, maxRequests - bucket.count),
      resetAt: bucket.resetAt,
    };
  }

  function middleware(req: Request, res: Response, next: NextFunction): void {
    const forwarded = req.headers['x-forwarded-for'];
    const firstIp =
      typeof forwarded === 'string'
        ? forwarded.split(',')[0]?.trim()
        : Array.isArray(forwarded)
          ? forwarded[0]?.trim()
          : '';
    const clientKey = firstIp || req.ip || 'unknown';
    const result = check(clientKey);

    res.setHeader('X-RateLimit-Limit', String(maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(result.remaining));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(result.resetAt / 1000)));

    if (!result.allowed) {
      const retryAfterSec = Math.max(1, Math.ceil((result.resetAt - Date.now()) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({ error: 'Too many requests. Please slow down and try again.' });
      return;
    }

    next();
  }

  return { check, middleware };
}

export function securityHeaders(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-DNS-Prefetch-Control', 'on');
  res.setHeader(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=(), payment=()'
  );
  next();
}
