import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { AppSettings, MusicTrack, PlayEvent, UserPlaylist } from '../types/music';
import { db, FIREBASE_PROJECT_INFO, handleFirestoreError, OperationType } from './config';

function sanitizeDocId(raw: string, maxLen = 64): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, maxLen);
  return cleaned || `id_${Date.now()}`;
}

function sanitizeHttpsUrl(raw: string | undefined): string {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed.startsWith('https://')) return '';
  return trimmed.slice(0, 500);
}

function serializeTrackDoc(track: MusicTrack, uid: string) {
  const safeId = sanitizeDocId(track.id, 64);
  const base: Record<string, unknown> = {
    id: safeId,
    ownerId: uid,
    title: (track.title || 'Untitled').slice(0, 180),
    artist: (track.artist || '').slice(0, 160),
    duration: (track.duration || '').slice(0, 16),
    durationSeconds: Number.isFinite(track.durationSeconds)
      ? Math.max(0, Math.min(86400, Math.round(track.durationSeconds)))
      : 0,
    thumbnail: sanitizeHttpsUrl(track.thumbnail),
    kind: track.kind === 'video' ? 'video' : 'song',
    createdAt: serverTimestamp(),
  };
  if (track.album) base.album = track.album.slice(0, 160);
  const hd = sanitizeHttpsUrl(track.thumbnailHd);
  if (hd) base.thumbnailHd = hd;
  const fb = sanitizeHttpsUrl(track.thumbnailFallback);
  if (fb) base.thumbnailFallback = fb;
  return { id: safeId, data: base };
}

function deserializeTrackDoc(data: Record<string, unknown>): MusicTrack | null {
  if (typeof data.id !== 'string' || typeof data.title !== 'string') return null;
  const thumb = typeof data.thumbnail === 'string' ? data.thumbnail : '';
  const artist = typeof data.artist === 'string' ? data.artist : '';
  return {
    id: data.id,
    title: data.title,
    artist,
    artists: artist ? [artist] : [],
    album: typeof data.album === 'string' ? data.album : undefined,
    duration: typeof data.duration === 'string' ? data.duration : '',
    durationSeconds: typeof data.durationSeconds === 'number' ? data.durationSeconds : 0,
    thumbnail: thumb,
    thumbnailHd: typeof data.thumbnailHd === 'string' ? data.thumbnailHd : thumb,
    thumbnailFallback: typeof data.thumbnailFallback === 'string' ? data.thumbnailFallback : thumb,
    kind: data.kind === 'video' ? 'video' : 'song',
  };
}

export async function ensureUserProfile(
  user: User,
  settings: AppSettings,
  darkMode: boolean
): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName: (user.displayName || user.email?.split('@')[0] || 'Listener').slice(0, 80),
        email: (user.email || '').slice(0, 160),
        photoURL: sanitizeHttpsUrl(user.photoURL || undefined),
        siteName: FIREBASE_PROJECT_INFO.siteName,
        language: settings.language,
        audioQuality: settings.audioQuality,
        autoNext: Boolean(settings.autoNext),
        darkMode: Boolean(darkMode),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName: (user.displayName || user.email?.split('@')[0] || 'Listener').slice(0, 80),
        email: (user.email || '').slice(0, 160),
        photoURL: sanitizeHttpsUrl(user.photoURL || undefined),
        siteName: FIREBASE_PROJECT_INFO.siteName,
        language: settings.language,
        audioQuality: settings.audioQuality,
        autoNext: Boolean(settings.autoNext),
        darkMode: Boolean(darkMode),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncTrackToggle(
  uid: string,
  bucket: 'liked' | 'saved' | 'blocked',
  track: MusicTrack,
  shouldKeep: boolean
): Promise<void> {
  if (track.isLocalFile) return;
  const safeId = sanitizeDocId(track.id, 64);
  const path = `users/${uid}/${bucket}/${safeId}`;
  const ref = doc(db, 'users', uid, bucket, safeId);
  try {
    if (shouldKeep) {
      const { data } = serializeTrackDoc(track, uid);
      await setDoc(ref, data);
    } else {
      await deleteDoc(ref);
    }
  } catch (error) {
    handleFirestoreError(error, shouldKeep ? OperationType.CREATE : OperationType.DELETE, path);
  }
}

export async function syncPlaylistToCloud(uid: string, playlist: UserPlaylist): Promise<void> {
  const plId = sanitizeDocId(playlist.id, 80);
  const plPath = `users/${uid}/playlists/${plId}`;
  const plRef = doc(db, 'users', uid, 'playlists', plId);
  try {
    const snap = await getDoc(plRef);
    const baseData: Record<string, unknown> = {
      id: plId,
      ownerId: uid,
      name: (playlist.name || 'Playlist').slice(0, 80),
      trackCount: Math.min(5000, playlist.tracks.filter((t) => !t.isLocalFile).length),
      updatedAt: serverTimestamp(),
    };
    if (playlist.description) baseData.description = playlist.description.slice(0, 200);
    const cover = sanitizeHttpsUrl(playlist.coverImage);
    if (cover) baseData.coverImage = cover;

    if (!snap.exists()) {
      await setDoc(plRef, { ...baseData, createdAt: serverTimestamp() });
    } else {
      await updateDoc(plRef, {
        name: baseData.name,
        trackCount: baseData.trackCount,
        ...(baseData.description ? { description: baseData.description } : {}),
        ...(cover ? { coverImage: cover } : {}),
        updatedAt: serverTimestamp(),
      });
    }

    const remoteTracks = playlist.tracks.filter((t) => !t.isLocalFile).slice(0, 200);
    const chunkSize = 200;
    for (let i = 0; i < remoteTracks.length; i += chunkSize) {
      const batch = writeBatch(db);
      for (const tr of remoteTracks.slice(i, i + chunkSize)) {
        const { id, data } = serializeTrackDoc(tr, uid);
        batch.set(doc(db, 'users', uid, 'playlists', plId, 'tracks', id), data);
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, plPath);
  }
}

export async function deletePlaylistFromCloud(uid: string, playlistId: string): Promise<void> {
  const plId = sanitizeDocId(playlistId, 80);
  const plPath = `users/${uid}/playlists/${plId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'playlists', plId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, plPath);
  }
}

export async function logPlayHistoryToCloud(uid: string, event: PlayEvent): Promise<void> {
  if (!event.trackId || event.trackId.startsWith('local_')) return;
  const eventId = `ev_${event.timestamp}_${sanitizeDocId(event.trackId, 24)}`;
  const path = `users/${uid}/history/${eventId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'history', eventId), {
      ownerId: uid,
      trackId: sanitizeDocId(event.trackId, 64),
      title: (event.title || 'Untitled').slice(0, 180),
      artist: (event.artist || '').slice(0, 160),
      durationSeconds: Number.isFinite(event.durationSeconds)
        ? Math.max(0, Math.min(86400, Math.round(event.durationSeconds)))
        : 0,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export interface CloudLibrarySnapshot {
  likedTracks: MusicTrack[];
  savedTracks: MusicTrack[];
  blockedTracks: MusicTrack[];
  playlists: UserPlaylist[];
  playHistory: PlayEvent[];
  settings?: Partial<AppSettings>;
  darkMode?: boolean;
}

export async function fetchUserCloudLibrary(uid: string): Promise<CloudLibrarySnapshot> {
  const fetchBucket = async (bucket: 'liked' | 'saved' | 'blocked'): Promise<MusicTrack[]> => {
    const path = `users/${uid}/${bucket}`;
    try {
      const q = query(collection(db, 'users', uid, bucket), where('ownerId', '==', uid), limit(150));
      const snap = await getDocs(q);
      return snap.docs
        .map((d) => deserializeTrackDoc(d.data() as Record<string, unknown>))
        .filter((x): x is MusicTrack => Boolean(x));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  };

  const [likedTracks, savedTracks, blockedTracks] = await Promise.all([
    fetchBucket('liked'),
    fetchBucket('saved'),
    fetchBucket('blocked'),
  ]);

  let playlists: UserPlaylist[] = [];
  const plPath = `users/${uid}/playlists`;
  try {
    const plSnap = await getDocs(
      query(collection(db, 'users', uid, 'playlists'), where('ownerId', '==', uid), limit(50))
    );
    playlists = await Promise.all(
      plSnap.docs.map(async (plDoc) => {
        const meta = plDoc.data() as Record<string, unknown>;
        const trSnap = await getDocs(
          query(
            collection(db, 'users', uid, 'playlists', plDoc.id, 'tracks'),
            where('ownerId', '==', uid),
            limit(200)
          )
        );
        const tracks = trSnap.docs
          .map((d) => deserializeTrackDoc(d.data() as Record<string, unknown>))
          .filter((x): x is MusicTrack => Boolean(x));
        return {
          id: plDoc.id,
          name: typeof meta.name === 'string' ? meta.name : 'Playlist',
          description: typeof meta.description === 'string' ? meta.description : undefined,
          coverImage: typeof meta.coverImage === 'string' ? meta.coverImage : undefined,
          createdAt: Date.now(),
          tracks,
        };
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, plPath);
  }

  let playHistory: PlayEvent[] = [];
  const histPath = `users/${uid}/history`;
  try {
    const hSnap = await getDocs(
      query(collection(db, 'users', uid, 'history'), where('ownerId', '==', uid), limit(150))
    );
    playHistory = hSnap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      const ts =
        data.createdAt && typeof (data.createdAt as { toMillis?: () => number }).toMillis === 'function'
          ? (data.createdAt as { toMillis: () => number }).toMillis()
          : Date.now();
      return {
        trackId: typeof data.trackId === 'string' ? data.trackId : '',
        title: typeof data.title === 'string' ? data.title : 'Untitled',
        artist: typeof data.artist === 'string' ? data.artist : '',
        durationSeconds: typeof data.durationSeconds === 'number' ? data.durationSeconds : 0,
        timestamp: ts,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, histPath);
  }

  let settings: Partial<AppSettings> | undefined;
  let darkMode: boolean | undefined;
  try {
    const profSnap = await getDoc(doc(db, 'users', uid));
    if (profSnap.exists()) {
      const data = profSnap.data() as Record<string, unknown>;
      settings = {
        ...(typeof data.language === 'string' ? { language: data.language as AppSettings['language'] } : {}),
        ...(typeof data.audioQuality === 'string' ? { audioQuality: data.audioQuality as AppSettings['audioQuality'] } : {}),
        ...(typeof data.autoNext === 'boolean' ? { autoNext: data.autoNext } : {}),
      };
      if (typeof data.darkMode === 'boolean') darkMode = data.darkMode;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}`);
  }

  return { likedTracks, savedTracks, blockedTracks, playlists, playHistory, settings, darkMode };
}

export async function pushFullLibraryToCloud(
  uid: string,
  user: User,
  payload: {
    likedTracks: MusicTrack[];
    savedTracks: MusicTrack[];
    blockedTracks: MusicTrack[];
    playlists: UserPlaylist[];
    settings: AppSettings;
    darkMode: boolean;
  }
): Promise<void> {
  await ensureUserProfile(user, payload.settings, payload.darkMode);

  const pushBucket = async (bucket: 'liked' | 'saved' | 'blocked', list: MusicTrack[]) => {
    const remote = list.filter((t) => !t.isLocalFile).slice(0, 100);
    if (remote.length === 0) return;
    const batch = writeBatch(db);
    for (const tr of remote) {
      const { id, data } = serializeTrackDoc(tr, uid);
      batch.set(doc(db, 'users', uid, bucket, id), data);
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${uid}/${bucket}`);
    }
  };

  await Promise.all([
    pushBucket('liked', payload.likedTracks),
    pushBucket('saved', payload.savedTracks),
    pushBucket('blocked', payload.blockedTracks),
  ]);

  for (const pl of payload.playlists.slice(0, 30)) {
    await syncPlaylistToCloud(uid, pl);
  }
}
