import test from 'node:test';
import assert from 'node:assert/strict';
import {
  upgradeThumbnailUrl,
  formatTime,
  parseDurationToSeconds,
  getNextTrackIndex,
  getPrevTrackIndex,
  isValidVideoId,
  isSafeImageUrl,
  dedupeTracks,
  parseLrcLyrics,
  getActiveLyricIndex,
  getLyricLineProgress,
  cleanLyricsQuery,
} from './musicHelpers';
import type { MusicTrack } from '../types/music';

test('upgrades googleusercontent low-res thumbnail URLs to high resolution', () => {
  const lowRes =
    'https://yt3.googleusercontent.com/hHuoJPsbg_KQp3Yw2HfoWB5aP6zAesZZcnGPzpww83JZoIOcyihaJ_ACMqzrBv4neKwrmD6i0blE1rK8=w120-h120-l90-rj';
  const hd = upgradeThumbnailUrl(lowRes, 1200);
  assert.ok(hd.endsWith('=w1200-h1200-l95-rj'));
  const card = upgradeThumbnailUrl(lowRes, 800);
  assert.ok(card.endsWith('=w800-h800-l95-rj'));
});

test('upgrades ytimg URLs to maxresdefault or sddefault', () => {
  const raw = 'https://i.ytimg.com/vi/BACYGuQjvNQ/hqdefault.jpg?sqp=abc';
  assert.equal(upgradeThumbnailUrl(raw, 1200), 'https://i.ytimg.com/vi/BACYGuQjvNQ/maxresdefault.jpg');
  assert.equal(upgradeThumbnailUrl(raw, 640), 'https://i.ytimg.com/vi/BACYGuQjvNQ/sddefault.jpg');
});

test('rejects unsafe image URL schemes', () => {
  assert.equal(isSafeImageUrl('javascript:alert(1)'), false);
  assert.equal(isSafeImageUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isSafeImageUrl('http://example.com/a.jpg'), false);
  assert.equal(isSafeImageUrl('https://yt3.googleusercontent.com/abc=w120-h120'), true);
  assert.equal(isSafeImageUrl('/src/assets/images/album.jpg'), true);
});

test('formats and parses track duration accurately', () => {
  assert.equal(formatTime(0), '0:00');
  assert.equal(formatTime(205), '3:25');
  assert.equal(formatTime(3725), '1:02:05');
  assert.equal(formatTime(-5), '0:00');
  assert.equal(parseDurationToSeconds('3:25'), 205);
  assert.equal(parseDurationToSeconds('1:02:05'), 3725);
  assert.equal(parseDurationToSeconds('bad'), 0);
});

test('validates video IDs cleanly', () => {
  assert.equal(isValidVideoId('LxgnIhjQFuE'), true);
  assert.equal(isValidVideoId('abc'), false);
  assert.equal(isValidVideoId('../../etc/passwd'), false);
});

test('computes next and previous queue indices with repeat and shuffle', () => {
  assert.equal(
    getNextTrackIndex({ currentIndex: 0, queueLength: 3, repeatMode: 'off', shuffle: false }),
    1
  );
  assert.equal(
    getNextTrackIndex({ currentIndex: 2, queueLength: 3, repeatMode: 'off', shuffle: false }),
    -1
  );
  assert.equal(
    getNextTrackIndex({ currentIndex: 2, queueLength: 3, repeatMode: 'all', shuffle: false }),
    0
  );
  assert.equal(
    getNextTrackIndex({ currentIndex: 1, queueLength: 3, repeatMode: 'one', shuffle: false }),
    1
  );
  // Shuffle never picks currentIndex when queueLength > 1
  const shuffled = getNextTrackIndex({
    currentIndex: 1,
    queueLength: 4,
    repeatMode: 'off',
    shuffle: true,
    randomValue: 0.4,
  });
  assert.notEqual(shuffled, 1);

  assert.equal(
    getPrevTrackIndex({ currentIndex: 2, queueLength: 3, currentTime: 10, repeatMode: 'off' }),
    2
  );
  assert.equal(
    getPrevTrackIndex({ currentIndex: 2, queueLength: 3, currentTime: 1, repeatMode: 'off' }),
    1
  );
  assert.equal(
    getPrevTrackIndex({ currentIndex: 0, queueLength: 3, currentTime: 0, repeatMode: 'all' }),
    2
  );
});

test('dedupes tracks while preserving original order', () => {
  const sample = (id: string): MusicTrack => ({
    id,
    title: `Track ${id}`,
    artist: 'Artist',
    artists: ['Artist'],
    duration: '3:00',
    durationSeconds: 180,
    thumbnail: '',
    thumbnailHd: '',
    thumbnailFallback: '',
    kind: 'song',
  });
  const result = dedupeTracks([sample('a'), sample('b'), sample('a'), sample('c')]);
  assert.deepEqual(
    result.map((t) => t.id),
    ['a', 'b', 'c']
  );
});

test('parses LRC timestamps and resolves active synced lyric line and progress', () => {
  const sampleLrc = [
    '[00:10.50] First line',
    '[00:15.200] Second line',
    '[00:19.00] ',
    '[00:22.00] ',
    '[00:24.00] Third line',
  ].join('\n');

  const lines = parseLrcLyrics(sampleLrc);
  assert.equal(lines.length, 4);
  assert.equal(lines[0].text, 'First line');
  assert.equal(Math.round(lines[0].time * 100), 1050);
  assert.equal(lines[2].text, '');
  assert.equal(lines[3].text, 'Third line');

  assert.equal(getActiveLyricIndex(lines, 5), -1);
  assert.equal(getActiveLyricIndex(lines, 10.6), 0);
  assert.equal(getActiveLyricIndex(lines, 15.1), 1);
  assert.equal(getActiveLyricIndex(lines, 30), 3);

  const midProgress = getLyricLineProgress(lines, 0, 12.85);
  assert.ok(midProgress > 0.45 && midProgress < 0.55);
  assert.equal(getLyricLineProgress(lines, 0, 9), 0);
  assert.equal(getLyricLineProgress(lines, 0, 20), 1);
});

test('cleans noisy YouTube video titles and skips record-label artists for lyrics', () => {
  assert.deepEqual(
    cleanLyricsQuery('Dilbar - Satyameva Jayate | Official Video', 'T-Series'),
    { cleanTitle: 'Dilbar', primaryArtist: '' }
  );
  assert.deepEqual(
    cleanLyricsQuery('Kesariya (From "Brahmastra")', 'Arijit Singh, Pritam'),
    { cleanTitle: 'Kesariya', primaryArtist: 'Arijit Singh' }
  );
  assert.deepEqual(
    cleanLyricsQuery('Blinding Lights [Official Audio] (Extended)', 'The Weeknd - Topic'),
    { cleanTitle: 'Blinding Lights', primaryArtist: 'The Weeknd' }
  );
  assert.deepEqual(
    cleanLyricsQuery('Sample Song (feat. Guest Artist)', 'Sony Music India, Real Artist'),
    { cleanTitle: 'Sample Song', primaryArtist: 'Real Artist' }
  );
});
