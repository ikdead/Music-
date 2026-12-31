import express, { type Request, type Response, type NextFunction } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { isValidVideoId, isValidBrowseId } from './src/utils/musicHelpers.ts';
import type { SearchFilter } from './src/types/music.ts';
import {
  securityHeaders,
  createRateLimiter,
  isAllowedArtworkUrl,
} from './server/security.ts';
import {
  ALLOWED_FILTERS,
  apiCache,
  fetchHomeData,
  searchCatalog,
  fetchSuggestions,
  fetchUpNext,
  fetchLyrics,
  fetchAlbumDetail,
  warmInnerTube,
} from './server/ytmusicService.ts';
import {
  extractSpotifyPlaylistId,
  importSpotifyPlaylist,
  resolveTracksOnYouTubeMusic,
  type ImportedSpotifyTrack,
} from './server/spotifyService.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const startedAt = Date.now();
const MAX_ARTWORK_BYTES = 6 * 1024 * 1024;

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(securityHeaders);
app.use(express.json({ limit: '128kb' }));

const apiRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 140,
});

const artworkRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 180,
});

// Prune expired cache entries quietly in background
const pruneTimer = setInterval(() => {
  apiCache.prune();
}, 5 * 60 * 1000);
pruneTimer.unref?.();

const apiRouter = express.Router();
apiRouter.use(apiRateLimiter.middleware);

apiRouter.get('/health', (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    ok: true,
    uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
    cache: apiCache.getStats(),
  });
});

apiRouter.get('/ytmusic/home', async (_req: Request, res: Response) => {
  try {
    const data = await fetchHomeData();
    res.setHeader('Cache-Control', 'public, max-age=180, stale-while-revalidate=600');
    res.json(data);
  } catch (err) {
    console.error('[ytmusic/home] error:', err instanceof Error ? err.message : err);
    res.status(502).json({ error: 'Unable to load YouTube Music explore feed right now.' });
  }
});

apiRouter.get('/ytmusic/search', async (req: Request, res: Response) => {
  const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const rawType = typeof req.query.type === 'string' ? req.query.type.trim().toLowerCase() : 'all';

  if (!rawQuery) {
    res.status(400).json({ error: 'Search query is required.' });
    return;
  }
  if (rawQuery.length > 160) {
    res.status(400).json({ error: 'Search query is too long.' });
    return;
  }
  if (!ALLOWED_FILTERS.has(rawType)) {
    res.status(400).json({ error: 'Invalid search filter type.' });
    return;
  }

  try {
    const payload = await searchCatalog(rawQuery, rawType as SearchFilter);
    res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=240');
    res.json(payload);
  } catch (err) {
    console.error('[ytmusic/search] error:', err instanceof Error ? err.message : err);
    res.status(502).json({ error: 'YouTube Music search failed. Please try again.' });
  }
});

apiRouter.get('/ytmusic/suggestions', async (req: Request, res: Response) => {
  const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (!rawQuery || rawQuery.length > 120) {
    res.json({ suggestions: [] });
    return;
  }

  try {
    const suggestions = await fetchSuggestions(rawQuery);
    res.setHeader('Cache-Control', 'public, max-age=60');
    res.json({ suggestions });
  } catch {
    res.json({ suggestions: [] });
  }
});

apiRouter.get('/ytmusic/upnext/:videoId', async (req: Request, res: Response) => {
  const videoId = String(req.params.videoId || '');
  if (!isValidVideoId(videoId)) {
    res.status(400).json({ error: 'Invalid video ID.' });
    return;
  }

  try {
    const tracks = await fetchUpNext(videoId);
    res.setHeader('Cache-Control', 'public, max-age=180, stale-while-revalidate=600');
    res.json({ tracks });
  } catch (err) {
    console.error('[ytmusic/upnext] error:', err instanceof Error ? err.message : err);
    res.status(502).json({ error: 'Could not load Up Next queue.' });
  }
});

apiRouter.get('/ytmusic/lyrics/:videoId', async (req: Request, res: Response) => {
  const videoId = String(req.params.videoId || '');
  if (!isValidVideoId(videoId)) {
    res.status(400).json({ error: 'Invalid video ID.' });
    return;
  }

  const title = typeof req.query.title === 'string' ? req.query.title.trim().slice(0, 140) : '';
  const artist = typeof req.query.artist === 'string' ? req.query.artist.trim().slice(0, 120) : '';
  const durationRaw = typeof req.query.duration === 'string' ? Number.parseFloat(req.query.duration) : 0;
  const duration = Number.isFinite(durationRaw) && durationRaw > 0 ? durationRaw : 0;

  try {
    const payload = await fetchLyrics({ videoId, title, artist, duration });
    res.setHeader('Cache-Control', 'public, max-age=600, stale-while-revalidate=1800');
    res.json(payload);
  } catch {
    res.json({ lyrics: null, syncedLyrics: null });
  }
});

apiRouter.get('/ytmusic/album/:browseId', async (req: Request, res: Response) => {
  const browseId = String(req.params.browseId || '');
  if (!isValidBrowseId(browseId)) {
    res.status(400).json({ error: 'Invalid album ID.' });
    return;
  }

  try {
    const payload = await fetchAlbumDetail(browseId);
    res.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=1800');
    res.json(payload);
  } catch (err) {
    console.error('[ytmusic/album] error:', err instanceof Error ? err.message : err);
    res.status(502).json({ error: 'Unable to load album details.' });
  }
});

apiRouter.post('/spotify/import', async (req: Request, res: Response) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const url = typeof body.url === 'string' ? body.url.trim() : '';
  const offset = typeof body.offset === 'number' && Number.isFinite(body.offset) ? Math.floor(body.offset) : 0;
  const batchSize = typeof body.batchSize === 'number' && Number.isFinite(body.batchSize) ? Math.floor(body.batchSize) : 40;
  const rawList = Array.isArray(body.tracks) ? body.tracks : null;

  if (rawList) {
    const items: ImportedSpotifyTrack[] = rawList
      .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === 'object' && typeof (t as Record<string, unknown>).title === 'string'))
      .slice(0, 80)
      .map((t) => ({
        title: String(t.title).slice(0, 140),
        artist: typeof t.artist === 'string' ? t.artist.slice(0, 120) : '',
      }));
    const resolved = await resolveTracksOnYouTubeMusic(items, 80);
    res.json(resolved);
    return;
  }

  if (!extractSpotifyPlaylistId(url)) {
    res.status(400).json({ error: 'Please provide a valid public Spotify playlist URL.' });
    return;
  }

  try {
    const data = await importSpotifyPlaylist(url, offset, batchSize);
    res.json(data);
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Unable to import Spotify playlist.',
    });
  }
});

// Same-origin artwork proxy (allowlisted Google/YouTube CDNs only) for reliable Media Session lock-screen covers
app.get('/api/artwork', artworkRateLimiter.middleware, async (req: Request, res: Response) => {
  const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
  if (!isAllowedArtworkUrl(rawUrl)) {
    res.status(400).json({ error: 'Invalid or disallowed artwork URL.' });
    return;
  }

  try {
    const upstream = await fetch(rawUrl, {
      redirect: 'manual',
      signal: AbortSignal.timeout(5000),
      headers: { Accept: 'image/*' },
    });

    if (!upstream.ok) {
      res.status(upstream.status === 404 ? 404 : 502).end();
      return;
    }

    const contentType = (upstream.headers.get('content-type') || '').toLowerCase();
    if (!contentType.startsWith('image/')) {
      res.status(415).json({ error: 'Upstream resource is not an image.' });
      return;
    }

    const lengthHeader = upstream.headers.get('content-length');
    if (lengthHeader && Number(lengthHeader) > MAX_ARTWORK_BYTES) {
      res.status(413).json({ error: 'Artwork exceeds size limit.' });
      return;
    }

    const buffer = Buffer.from(await upstream.arrayBuffer());
    if (buffer.byteLength > MAX_ARTWORK_BYTES) {
      res.status(413).json({ error: 'Artwork exceeds size limit.' });
      return;
    }

    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(buffer);
  } catch {
    res.status(502).end();
  }
});

app.use('/api', apiRouter);

// Consistent 404 for unknown API paths
app.use('/api/*', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Global error handler for API/middleware errors
app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
  if (res.headersSent) {
    next(err);
    return;
  }
  console.error('[server] unhandled error:', req.method, req.path, err instanceof Error ? err.message : err);
  if (req.path.startsWith('/api/')) {
    res.status(500).json({ error: 'Internal server error.' });
    return;
  }
  res.status(500).send('Something went wrong.');
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        maxAge: '1h',
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('sw.js')) {
            res.setHeader('Cache-Control', 'no-cache');
            res.setHeader('Service-Worker-Allowed', '/');
          } else if (filePath.endsWith('manifest.webmanifest')) {
            res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
          }
        },
      })
    );
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Not found');
      }
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Lyra music server running on http://localhost:${PORT}`);
    warmInnerTube();
  });

  const shutdown = () => {
    clearInterval(pruneTimer);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000).unref?.();
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
