import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Anchor, Cue } from './protocol.ts';
import { computePositionSecs, findCueIndex, resolveLineTarget } from './timeline.ts';

const CUES: Cue[] = [
  { index: 1, start: 0, end: 4.8, text: 'a' },
  { index: 2, start: 5.3, end: 14.6, text: 'b' },
  { index: 3, start: 15.4, end: 20, text: 'c' },
];

const anchorAt = (overrides: Partial<Anchor>): Anchor => ({
  bookId: 'book',
  playing: true,
  positionSecs: 10,
  atMs: 1_000,
  rate: 1,
  ...overrides,
});

test('computePositionSecs_playing_advancesWithWallClock', () => {
  assert.equal(computePositionSecs(anchorAt({}), 3_500), 12.5);
});

test('computePositionSecs_paused_staysAtAnchor', () => {
  assert.equal(computePositionSecs(anchorAt({ playing: false }), 60_000), 10);
});

test('computePositionSecs_fasterRate_scalesElapsedTime', () => {
  assert.equal(computePositionSecs(anchorAt({ rate: 1.5 }), 3_000), 13);
});

test('findCueIndex_insideCue_returnsThatCue', () => {
  assert.equal(findCueIndex(CUES, 7), 1);
});

test('findCueIndex_inSilenceAfterCue_keepsPreviousCue', () => {
  assert.equal(findCueIndex(CUES, 15), 1);
});

test('findCueIndex_exactlyAtStart_returnsNewCue', () => {
  assert.equal(findCueIndex(CUES, 15.4), 2);
});

test('findCueIndex_pastLastCue_returnsLastCue', () => {
  assert.equal(findCueIndex(CUES, 999), 2);
});

test('findCueIndex_beforeFirstCue_returnsFirstCue', () => {
  assert.equal(findCueIndex(CUES, -1), 0);
});

test('findCueIndex_noCues_returnsMinusOne', () => {
  assert.equal(findCueIndex([], 3), -1);
});

test('resolveLineTarget_previousLine_movesBackOne', () => {
  assert.equal(resolveLineTarget(CUES, 1, 'previousLine'), 0);
});

test('resolveLineTarget_previousLineAtStart_staysAtFirst', () => {
  assert.equal(resolveLineTarget(CUES, 0, 'previousLine'), 0);
});

test('resolveLineTarget_nextLine_movesForwardOne', () => {
  assert.equal(resolveLineTarget(CUES, 1, 'nextLine'), 2);
});

test('resolveLineTarget_nextLineAtEnd_staysAtLast', () => {
  assert.equal(resolveLineTarget(CUES, 2, 'nextLine'), 2);
});

test('resolveLineTarget_replayLine_returnsCurrent', () => {
  assert.equal(resolveLineTarget(CUES, 1, 'replayLine'), 1);
});

test('resolveLineTarget_emptyCues_throws', () => {
  assert.throws(() => resolveLineTarget([], -1, 'nextLine'));
});
