import test from 'node:test';
import assert from 'node:assert/strict';
import { isAllowedArtworkUrl, createRateLimiter } from './security.ts';
import { MemoryCache } from './cache.ts';

test('isAllowedArtworkUrl permits only allowlisted HTTPS image hosts', () => {
  assert.equal(isAllowedArtworkUrl('https://lh3.googleusercontent.com/abc=w800-h800'), true);
  assert.equal(isAllowedArtworkUrl('https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg'), true);
  assert.equal(isAllowedArtworkUrl('http://lh3.googleusercontent.com/abc'), false);
  assert.equal(isAllowedArtworkUrl('https://127.0.0.1/secret'), false);
  assert.equal(isAllowedArtworkUrl('http://169.254.169.254/latest/meta-data/'), false);
  assert.equal(isAllowedArtworkUrl('https://evil.example.com/image.png'), false);
  assert.equal(isAllowedArtworkUrl('javascript:alert(1)'), false);
  assert.equal(isAllowedArtworkUrl('https://user:pass@i.ytimg.com/a.jpg'), false);
});

test('createRateLimiter enforces sliding window quota per client', () => {
  const limiter = createRateLimiter({ windowMs: 1000, maxRequests: 2 });
  const t0 = 10_000;

  assert.equal(limiter.check('10.0.0.1', t0).allowed, true);
  assert.equal(limiter.check('10.0.0.1', t0 + 100).allowed, true);
  assert.equal(limiter.check('10.0.0.1', t0 + 200).allowed, false);
  // Different client gets independent quota
  assert.equal(limiter.check('10.0.0.2', t0 + 200).allowed, true);
  // After window expires, client resets
  assert.equal(limiter.check('10.0.0.1', t0 + 1001).allowed, true);
});

test('MemoryCache supports fresh TTL, stale-while-revalidate, and LRU cap', () => {
  const cache = new MemoryCache(2);
  cache.set('a', { v: 1 }, 100, 500, 1000);
  cache.set('b', { v: 2 }, 100, 500, 1000);

  // Accessing 'a' refreshes it so 'b' becomes least recently used
  assert.deepEqual(cache.getFresh('a', 1050), { v: 1 });
  cache.set('c', { v: 3 }, 100, 500, 1050);

  assert.equal(cache.getFresh('b', 1060), null);
  assert.deepEqual(cache.getFresh('a', 1060), { v: 1 });
  // Past fresh TTL (1100) but inside stale window (1500)
  assert.equal(cache.getFresh('a', 1200), null);
  assert.deepEqual(cache.getStale('a', 1200), { v: 1 });
  // Past stale window
  assert.equal(cache.getStale('a', 1600), null);
});
