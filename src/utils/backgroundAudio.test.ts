import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSilentWavDataUrl,
  clampResumeSeconds,
  getRecoveryDelayMs,
  shouldAutoRecoverBackgroundPlayback,
  shouldSyncMediaPosition,
} from './backgroundAudio.ts';

describe('backgroundAudio helpers', () => {
  it('generates a valid silent WAV data URL', () => {
    const url = buildSilentWavDataUrl();
    assert.ok(url.startsWith('data:audio/wav;base64,'));
    const base64 = url.replace('data:audio/wav;base64,', '');
    const buf = Buffer.from(base64, 'base64');
    assert.equal(buf.toString('ascii', 0, 4), 'RIFF');
    assert.equal(buf.toString('ascii', 8, 12), 'WAVE');
    assert.equal(buf.toString('ascii', 36, 40), 'data');
    assert.ok(buf.length > 44);
  });

  it('recovers playback only when hidden, wanted, paused/cued, and under retry cap', () => {
    assert.equal(
      shouldAutoRecoverBackgroundPlayback({
        wantedPlaying: true,
        playerState: 2,
        isHidden: true,
        recoveryAttempts: 0,
      }),
      true
    );
    assert.equal(
      shouldAutoRecoverBackgroundPlayback({
        wantedPlaying: true,
        playerState: 5,
        isHidden: true,
        recoveryAttempts: 5,
      }),
      true
    );
    // Respects user pause
    assert.equal(
      shouldAutoRecoverBackgroundPlayback({
        wantedPlaying: false,
        playerState: 2,
        isHidden: true,
        recoveryAttempts: 0,
      }),
      false
    );
    // Stops after max attempts (default 6)
    assert.equal(
      shouldAutoRecoverBackgroundPlayback({
        wantedPlaying: true,
        playerState: 2,
        isHidden: true,
        recoveryAttempts: 6,
      }),
      false
    );
    // Escalating backoff stays bounded
    assert.equal(getRecoveryDelayMs(0), 250);
    assert.ok(getRecoveryDelayMs(3) > getRecoveryDelayMs(1));
    assert.equal(getRecoveryDelayMs(99), 5000);
    // Never interferes when foregrounded or ended
    assert.equal(
      shouldAutoRecoverBackgroundPlayback({
        wantedPlaying: true,
        playerState: 2,
        isHidden: false,
        recoveryAttempts: 0,
      }),
      false
    );
    assert.equal(
      shouldAutoRecoverBackgroundPlayback({
        wantedPlaying: true,
        playerState: 0,
        isHidden: true,
        recoveryAttempts: 0,
      }),
      false
    );
  });

  it('clamps resumed playback position sensibly', () => {
    assert.equal(clampResumeSeconds(0.5, 180), 0);
    assert.equal(clampResumeSeconds(42.9, 180), 42);
    assert.equal(clampResumeSeconds(178, 180), 0);
    assert.equal(clampResumeSeconds(NaN, 180), 0);
  });

  it('throttles Media Session position updates while flushing jumps and forced updates', () => {
    assert.equal(
      shouldSyncMediaPosition({
        lastSyncedSec: 10,
        nextSec: 10.3,
        lastSyncedAtMs: 1000,
        nowMs: 1300,
      }),
      false
    );
    assert.equal(
      shouldSyncMediaPosition({
        lastSyncedSec: 10,
        nextSec: 11,
        lastSyncedAtMs: 1000,
        nowMs: 2100,
      }),
      true
    );
    assert.equal(
      shouldSyncMediaPosition({
        lastSyncedSec: 10,
        nextSec: 45,
        lastSyncedAtMs: 1000,
        nowMs: 1100,
      }),
      true
    );
    assert.equal(
      shouldSyncMediaPosition({
        lastSyncedSec: 10,
        nextSec: 10.1,
        lastSyncedAtMs: 1000,
        nowMs: 1050,
        force: true,
      }),
      true
    );
  });
});
