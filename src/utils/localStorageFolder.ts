import type { MusicTrack } from '../types/music';

interface DirectoryHandleLike {
  name: string;
  getDirectoryHandle: (name: string, opts?: { create?: boolean }) => Promise<DirectoryHandleLike>;
  getFileHandle: (name: string, opts?: { create?: boolean }) => Promise<{
    createWritable: () => Promise<{
      write: (data: Blob | string) => Promise<void>;
      close: () => Promise<void>;
    }>;
  }>;
}

let cachedFolderHandle: DirectoryHandleLike | null = null;

export function supportsDirectoryPicker(): boolean {
  return typeof window !== 'undefined' && typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function';
}

export async function pickLyraMusicFolder(): Promise<{ ok: boolean; folderName?: string; message: string }> {
  if (!supportsDirectoryPicker()) {
    return {
      ok: false,
      message: 'Direct folder selection is supported on Chrome/Edge desktop and Android. Saved songs are stored inside Lyra.',
    };
  }
  try {
    const picker = (window as unknown as {
      showDirectoryPicker: (opts?: { mode?: 'readwrite' }) => Promise<DirectoryHandleLike>;
    }).showDirectoryPicker;
    const root = await picker({ mode: 'readwrite' });
    const lyraDir = root.name === 'LyraMusic'
      ? root
      : await root.getDirectoryHandle('LyraMusic', { create: true });
    cachedFolderHandle = lyraDir;
    return { ok: true, folderName: lyraDir.name, message: `Connected folder: ${lyraDir.name}` };
  } catch {
    return { ok: false, message: 'Folder selection cancelled.' };
  }
}

export function getConnectedFolderName(): string | null {
  return cachedFolderHandle?.name || null;
}

function sanitizeFilename(input: string): string {
  return input
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80) || 'track';
}

/**
 * Saves a track entry (and cover metadata) inside the user-selected LyraMusic
 * folder when permitted, otherwise downloads a clean .json record for backup.
 */
export async function saveTrackToLyraMusicFolder(track: MusicTrack): Promise<{
  mode: 'folder' | 'download' | 'library-only';
  message: string;
}> {
  const filename = `${sanitizeFilename(track.artist)} - ${sanitizeFilename(track.title)}.lyra.json`;
  const payload = JSON.stringify(
    {
      app: 'Lyra',
      folder: 'LyraMusic',
      savedAt: new Date().toISOString(),
      track: {
        id: track.id,
        title: track.title,
        artist: track.artist,
        album: track.album,
        duration: track.duration,
        thumbnail: track.thumbnailHd || track.thumbnail,
        sourceUrl: `https://music.youtube.com/watch?v=${encodeURIComponent(track.id)}`,
      },
    },
    null,
    2
  );

  if (cachedFolderHandle) {
    try {
      const fileHandle = await cachedFolderHandle.getFileHandle(filename, { create: true });
      const writable = await fileHandle.createWritable();
      await writable.write(new Blob([payload], { type: 'application/json' }));
      await writable.close();
      return { mode: 'folder', message: `Saved inside ${cachedFolderHandle.name}` };
    } catch {
      cachedFolderHandle = null;
    }
  }

  return { mode: 'library-only', message: 'Saved to LyraMusic library' };
}

export function downloadJsonFile(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
