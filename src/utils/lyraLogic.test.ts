import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { MusicTrack, PlayEvent, UserPlaylist } from '../types/music';
import {
  buildLyraBackupPayload,
  computeInsights,
  decodeSharedInsight,
  decodeSharedPlaylist,
  encodeSharedInsight,
  encodeSharedPlaylist,
  filterOutBlockedTracks,
  formatSleepCountdown,
  isTrackBlocked,
  parseLyraBackupJson,
  parseTextTrackList,
  computeMostPlayedTracks,
  toggleLikedTrack,
  toggleSavedTrack,
} from './lyraLogic.ts';

const sampleTrackA: MusicTrack = {
  id: 'dQw4w9WgXcQ',
  title: 'Night Drive',
  artist: 'Arijit Singh',
  artists: ['Arijit Singh'],
  duration: '3:30',
  durationSeconds: 210,
  thumbnail: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
  thumbnailHd: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg',
  thumbnailFallback: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
  kind: 'song',
};

const sampleTrackB: MusicTrack = {
  id: '9bZkp7q19f0',
  title: 'Drift Pulse',
  artist: 'Kordhell',
  artists: ['Kordhell'],
  duration: '2:45',
  durationSeconds: 165,
  thumbnail: 'https://i.ytimg.com/vi/9bZkp7q19f0/hqdefault.jpg',
  thumbnailHd: 'https://i.ytimg.com/vi/9bZkp7q19f0/maxresdefault.jpg',
  thumbnailFallback: 'https://i.ytimg.com/vi/9bZkp7q19f0/hqdefault.jpg',
  kind: 'song',
};

describe('lyraLogic', () => {
  it('keeps liked and saved tracks completely independent', () => {
    const liked1 = toggleLikedTrack([], sampleTrackA);
    assert.equal(liked1.added, true);
    const saved1 = toggleSavedTrack([], sampleTrackA);
    assert.equal(saved1.added, true);

    // Unliking must NEVER delete the saved/downloaded song
    const liked2 = toggleLikedTrack(liked1.nextLiked, sampleTrackA);
    assert.equal(liked2.added, false);
    assert.equal(liked2.nextLiked.length, 0);
    assert.equal(saved1.nextSaved.length, 1);
    assert.equal(saved1.nextSaved[0].id, sampleTrackA.id);
  });

  it('blocks and filters tracks by id and normalized title+artist', () => {
    const blocked = [sampleTrackA];
    assert.equal(isTrackBlocked(sampleTrackA, blocked), true);
    assert.equal(isTrackBlocked(sampleTrackB, blocked), false);

    const dup = { ...sampleTrackA, id: 'zz112233445', title: 'night   drive!' };
    const filtered = filterOutBlockedTracks([sampleTrackA, dup, sampleTrackB], blocked);
    assert.deepEqual(
      filtered.map((t) => t.id),
      [sampleTrackB.id]
    );
  });

  it('round-trips Unicode shared playlists safely', () => {
    const pl: UserPlaylist = {
      id: 'pl1',
      name: 'बॉलीवुड रात्रि · Vibes',
      createdAt: 1,
      tracks: [sampleTrackA, sampleTrackB],
    };
    const encoded = encodeSharedPlaylist(pl);
    const decoded = decodeSharedPlaylist(encoded);
    assert.ok(decoded);
    assert.equal(decoded!.name, 'बॉलीवुड रात्रि · Vibes');
    assert.equal(decoded!.tracks.length, 2);
    assert.equal(decoded!.tracks[0].id, sampleTrackA.id);
  });

  it('rejects malformed shared playlist payloads', () => {
    assert.equal(decodeSharedPlaylist('not-valid-base64!!!'), null);
  });

  it('computes real insights and round-trips shareable insight links', () => {
    const events: PlayEvent[] = [
      { trackId: sampleTrackA.id, title: 'Night Drive', artist: 'Arijit Singh', durationSeconds: 210, timestamp: new Date('2026-01-01T21:00:00Z').getTime() },
      { trackId: sampleTrackA.id, title: 'Night Drive', artist: 'Arijit Singh', durationSeconds: 210, timestamp: new Date('2026-01-01T21:10:00Z').getTime() },
      { trackId: sampleTrackB.id, title: 'Drift Pulse', artist: 'Kordhell', durationSeconds: 180, timestamp: new Date('2026-01-01T09:00:00Z').getTime() },
    ];
    const insight = computeInsights(events, 5);
    assert.equal(insight.totalPlays, 3);
    assert.equal(insight.likedCount, 5);
    assert.equal(insight.totalMinutes, 10);
    assert.equal(insight.topArtists[0].name, 'Arijit Singh');

    const decoded = decodeSharedInsight(encodeSharedInsight(insight));
    assert.ok(decoded);
    assert.equal(decoded!.totalPlays, 3);
    assert.equal(decoded!.topArtists[0].name, 'Arijit Singh');
  });

  it('exports and validates Lyra backup files while stripping unsafe image URLs', () => {
    const payload = buildLyraBackupPayload({
      likedTracks: [sampleTrackA],
      savedTracks: [sampleTrackB],
      recentTracks: [sampleTrackA],
      blockedTracks: [],
      playlists: [
        {
          id: 'pl_1',
          name: 'My Mix',
          createdAt: 100,
          tracks: [sampleTrackA],
          coverImage: 'javascript:alert(1)',
        },
      ],
      playHistory: [],
      settings: { language: 'hi', saveToLyraMusicFolder: true },
      darkMode: true,
    });
    const parsed = parseLyraBackupJson(JSON.stringify(payload));
    assert.ok(parsed);
    assert.equal(parsed!.likedTracks.length, 1);
    assert.equal(parsed!.savedTracks.length, 1);
    assert.equal(parsed!.playlists[0].coverImage, undefined);
    assert.equal(parsed!.settings.language, 'hi');
  });

  it('formats sleep countdown and parses unlimited plain-text track lists', () => {
    assert.equal(formatSleepCountdown(61500), '1:02');
    assert.equal(formatSleepCountdown(0), '0:00');
    const lines = parseTextTrackList('1. Arijit Singh - Kesariya\nKordhell - Murder In My Mind\nTum Hi Ho by Arijit Singh');
    assert.equal(lines.length, 3);
    assert.equal(lines[0].artist, 'Arijit Singh');
    assert.equal(lines[0].title, 'Kesariya');
    assert.equal(lines[2].title, 'Tum Hi Ho');
    assert.equal(lines[2].artist, 'Arijit Singh');
  });

  it('ranks most played tracks with real metadata and falls back to trending when sparse', () => {
    const a: MusicTrack = { ...sampleTrackA, id: 'trackA11111', title: 'Dilbar', artist: 'Neha Kakkar', artists: ['Neha Kakkar'] };
    const b: MusicTrack = { ...sampleTrackA, id: 'trackB22222', title: 'Kesariya', artist: 'Arijit Singh', artists: ['Arijit Singh'] };
    const c: MusicTrack = { ...sampleTrackA, id: 'trackC33333', title: 'Tum Hi Ho', artist: 'Arijit Singh', artists: ['Arijit Singh'] };
    const ranked = computeMostPlayedTracks({
      playHistory: [
        { trackId: 'trackB22222', title: 'Kesariya', artist: 'Arijit Singh', durationSeconds: 268, timestamp: 10 },
        { trackId: 'trackB22222', title: 'Kesariya', artist: 'Arijit Singh', durationSeconds: 268, timestamp: 20 },
        { trackId: 'trackA11111', title: 'Dilbar', artist: 'Neha Kakkar', durationSeconds: 185, timestamp: 30 },
      ],
      knownTracks: [a, b],
      fallbackTracks: [a, b, c],
      limit: 3,
    });

    assert.equal(ranked.length, 3);
    assert.equal(ranked[0].track.id, 'trackB22222');
    assert.equal(ranked[0].playCount, 2);
    assert.equal(ranked[0].isFromHistory, true);
    assert.equal(ranked[0].track.artist, 'Arijit Singh');
    assert.equal(ranked[1].track.id, 'trackA11111');
    assert.equal(ranked[1].playCount, 1);
    assert.equal(ranked[2].track.id, 'trackC33333');
    assert.equal(ranked[2].isFromHistory, false);
  });
});
