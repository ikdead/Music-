import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Link2, FileText, Loader2, CheckCircle2, AlertCircle } from 'lucide-react';
import type { MusicTrack, UserPlaylist } from '../types/music';
import { decodeSharedPlaylist, parseTextTrackList } from '../utils/lyraLogic';
import { dedupeTracks } from '../utils/musicHelpers';

interface PlaylistImporterModalProps {
  open: boolean;
  onClose: () => void;
  onImportPlaylist: (playlist: UserPlaylist) => void;
}

export function PlaylistImporterModal({
  open,
  onClose,
  onImportPlaylist,
}: PlaylistImporterModalProps) {
  const [mode, setMode] = useState<'spotify' | 'text'>('spotify');
  const [spotifyUrl, setSpotifyUrl] = useState('');
  const [playlistName, setPlaylistName] = useState('');
  const [textInput, setTextInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [progressMsg, setProgressMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    if (!open) return;
    setErrorMsg('');
    setSuccessMsg('');
    setProgressMsg('');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, busy, onClose]);

  const handleSpotifyImport = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = spotifyUrl.trim();
    if (!url || busy) return;
    setBusy(true);
    setErrorMsg('');
    setSuccessMsg('');
    setProgressMsg('Fetching playlist tracks...');

    try {
      const collected: MusicTrack[] = [];
      let resolvedName = playlistName.trim() || 'Spotify Playlist';
      let offset = 0;
      let totalFound = 0;
      let warningText = '';

      // Paginate through EVERY batch until nextOffset is null (unlimited tracks!)
      while (true) {
        const res = await fetch('/api/spotify/import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url, offset, batchSize: 40 }),
        });
        const data = (await res.json()) as {
          error?: string;
          name?: string;
          totalFound?: number;
          tracks?: MusicTrack[];
          nextOffset?: number | null;
          warning?: string;
        };
        if (!res.ok) {
          throw new Error(data.error || 'Could not import Spotify playlist.');
        }
        if (offset === 0 && data.name && !playlistName.trim()) {
          resolvedName = data.name;
        }
        if (data.totalFound) totalFound = data.totalFound;
        if (data.warning) warningText = data.warning;
        if (Array.isArray(data.tracks)) {
          collected.push(...data.tracks);
        }
        const uniqueCount = dedupeTracks(collected).length;
        setProgressMsg(
          totalFound > 0
            ? `Matched ${uniqueCount} tracks (${Math.min(offset + 40, totalFound)} of ${totalFound})...`
            : `Matched ${uniqueCount} tracks...`
        );
        if (data.nextOffset === null || data.nextOffset === undefined) break;
        offset = data.nextOffset;
      }

      const finalTracks = dedupeTracks(collected);
      if (finalTracks.length === 0) {
        throw new Error(warningText || 'No matching tracks found. Make sure the playlist is public.');
      }

      onImportPlaylist({
        id: `pl_imp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: resolvedName,
        createdAt: Date.now(),
        tracks: finalTracks,
      });
      setSuccessMsg(
        `Imported ${finalTracks.length} tracks into "${resolvedName}".${warningText ? ` ${warningText}` : ''}`
      );
      setSpotifyUrl('');
      setPlaylistName('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      setBusy(false);
      setProgressMsg('');
    }
  };

  const handleTextImport = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = textInput.trim();
    if (!raw || busy) return;
    setBusy(true);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      // Check if user pasted a Lyra shareable playlist URL or token
      const shareMatch = raw.match(/[?&]playlist=([^&\s]+)/);
      if (shareMatch) {
        const decoded = decodeSharedPlaylist(decodeURIComponent(shareMatch[1]));
        if (decoded) {
          onImportPlaylist(decoded);
          setSuccessMsg(`Added shared playlist "${decoded.name}" (${decoded.tracks.length} tracks).`);
          setTextInput('');
          setBusy(false);
          return;
        }
      }

      // Check raw JSON playlist export
      if (raw.startsWith('{') || raw.startsWith('[')) {
        const parsed = JSON.parse(raw) as unknown;
        const list = Array.isArray(parsed)
          ? parsed
          : (parsed as { tracks?: unknown[] }).tracks || [];
        const tracks: MusicTrack[] = [];
        const unresolved: Array<{ title: string; artist: string }> = [];
        for (const entry of list) {
          if (entry && typeof entry === 'object') {
            const obj = entry as Record<string, unknown>;
            if (typeof obj.id === 'string' && typeof obj.title === 'string') {
              tracks.push(obj as unknown as MusicTrack);
            } else if (typeof obj.title === 'string') {
              unresolved.push({
                title: obj.title,
                artist: typeof obj.artist === 'string' ? obj.artist : '',
              });
            }
          }
        }
        if (unresolved.length > 0) {
          for (let i = 0; i < unresolved.length; i += 40) {
            setProgressMsg(`Matching ${Math.min(i + 40, unresolved.length)} of ${unresolved.length}...`);
            const res = await fetch('/api/spotify/import', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ tracks: unresolved.slice(i, i + 40) }),
            });
            if (res.ok) {
              const data = (await res.json()) as { tracks?: MusicTrack[] };
              if (Array.isArray(data.tracks)) tracks.push(...data.tracks);
            }
          }
        }
        const unique = dedupeTracks(tracks);
        if (unique.length === 0) throw new Error('No playable tracks found in JSON.');
        onImportPlaylist({
          id: `pl_imp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: playlistName.trim() || 'Imported Playlist',
          createdAt: Date.now(),
          tracks: unique,
        });
        setSuccessMsg(`Imported ${unique.length} tracks.`);
        setTextInput('');
        setBusy(false);
        setProgressMsg('');
        return;
      }

      // Unlimited plain-text lines ("Artist - Title" or "Title by Artist")
      const items = parseTextTrackList(raw);
      if (items.length === 0) {
        throw new Error('Paste at least one song line (e.g. Arijit Singh - Kesariya).');
      }

      const collected: MusicTrack[] = [];
      for (let i = 0; i < items.length; i += 40) {
        const batch = items.slice(i, i + 40);
        setProgressMsg(`Matching ${Math.min(i + 40, items.length)} of ${items.length} tracks...`);
        const res = await fetch('/api/spotify/import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tracks: batch }),
        });
        if (res.ok) {
          const data = (await res.json()) as { tracks?: MusicTrack[] };
          if (Array.isArray(data.tracks)) collected.push(...data.tracks);
        }
      }

      const finalTracks = dedupeTracks(collected);
      if (finalTracks.length === 0) {
        throw new Error('No matching songs found on YouTube Music.');
      }
      const name = playlistName.trim() || 'Imported Playlist';
      onImportPlaylist({
        id: `pl_imp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name,
        createdAt: Date.now(),
        tracks: finalTracks,
      });
      setSuccessMsg(`Imported ${finalTracks.length} tracks into "${name}".`);
      setTextInput('');
      setPlaylistName('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      setBusy(false);
      setProgressMsg('');
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[72] flex items-end justify-center bg-slate-950/38 p-3 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => !busy && onClose()}
        >
          <motion.div
            initial={{ y: 36, opacity: 0, scale: 0.96 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 24, opacity: 0, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 360, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className="liquid-glass-strong w-full max-w-lg rounded-[28px] p-5"
            role="dialog"
            aria-modal="true"
            aria-label="Import playlist"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  Import playlist
                </h3>
                <p className="mt-0.5 text-[12.5px] text-slate-600 dark:text-slate-400">
                  No 100-song limit — imports full public Spotify playlists, share links, JSON, or song lists.
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={onClose}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-600 hover:bg-slate-900/6 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-white/10"
                aria-label="Close importer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="liquid-glass-subtle mt-4 inline-flex rounded-full p-1">
              <button
                type="button"
                onClick={() => setMode('spotify')}
                className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-medium transition-colors ${
                  mode === 'spotify'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                Spotify link
              </button>
              <button
                type="button"
                onClick={() => setMode('text')}
                className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-medium transition-colors ${
                  mode === 'text'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                Share link / list
              </button>
            </div>

            <div className="mt-4">
              <label className="block text-[12px] font-medium text-slate-600 dark:text-slate-400">
                Custom playlist name (optional)
              </label>
              <input
                type="text"
                value={playlistName}
                onChange={(e) => setPlaylistName(e.target.value)}
                maxLength={80}
                placeholder="Leave blank to use original title"
                className="liquid-glass-subtle mt-1.5 w-full rounded-xl px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none dark:text-white dark:placeholder:text-slate-400"
              />
            </div>

            {mode === 'spotify' ? (
              <form onSubmit={handleSpotifyImport} className="mt-3 space-y-3">
                <div>
                  <label className="block text-[12px] font-medium text-slate-600 dark:text-slate-400">
                    Public Spotify playlist URL
                  </label>
                  <input
                    type="url"
                    required
                    value={spotifyUrl}
                    onChange={(e) => setSpotifyUrl(e.target.value)}
                    placeholder="https://open.spotify.com/playlist/..."
                    className="liquid-glass-subtle mt-1.5 w-full rounded-xl px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none dark:text-white dark:placeholder:text-slate-400"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy || !spotifyUrl.trim()}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-slate-900 text-[14px] font-medium text-white disabled:opacity-45 dark:bg-white dark:text-slate-950"
                >
                  {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                  {busy ? progressMsg || 'Importing...' : 'Import full Spotify playlist'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleTextImport} className="mt-3 space-y-3">
                <div>
                  <label className="block text-[12px] font-medium text-slate-600 dark:text-slate-400">
                    Paste Lyra share link, JSON, or one song per line (Artist - Title)
                  </label>
                  <textarea
                    rows={5}
                    value={textInput}
                    onChange={(e) => setTextInput(e.target.value)}
                    placeholder={'Arijit Singh - Kesariya\nKordhell - Murder In My Mind\n...'}
                    className="liquid-glass-subtle mt-1.5 w-full rounded-xl px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none dark:text-white dark:placeholder:text-slate-400"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy || !textInput.trim()}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-slate-900 text-[14px] font-medium text-white disabled:opacity-45 dark:bg-white dark:text-slate-950"
                >
                  {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                  {busy ? progressMsg || 'Importing...' : 'Import tracks'}
                </button>
              </form>
            )}

            {errorMsg && (
              <div className="mt-3 flex items-start gap-2 rounded-xl bg-rose-500/10 px-3 py-2.5 text-[12.5px] text-rose-700 dark:text-rose-300">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}
            {successMsg && (
              <div className="mt-3 flex items-start gap-2 rounded-xl bg-emerald-500/10 px-3 py-2.5 text-[12.5px] text-emerald-800 dark:text-emerald-300">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{successMsg}</span>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
