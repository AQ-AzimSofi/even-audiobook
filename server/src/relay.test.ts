import assert from 'node:assert/strict';
import test from 'node:test';
import type { Anchor } from '@even-audiobook/shared';
import { pauseAnchorAfter } from './relay.ts';

const PLAYING: Anchor = { bookId: 'book', playing: true, positionSecs: 10, atMs: 1_000, rate: 1 };

test('pauseAnchorAfter_playing_stopsAtElapsedPosition', () => {
  assert.deepEqual(pauseAnchorAfter(PLAYING, 4_000), { ...PLAYING, playing: false, positionSecs: 14, atMs: 5_000 });
});

test('pauseAnchorAfter_fastRate_scalesElapsedTime', () => {
  assert.equal(pauseAnchorAfter({ ...PLAYING, rate: 1.5 }, 2_000).positionSecs, 13);
});
