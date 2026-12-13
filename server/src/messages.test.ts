import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseClientMessage } from './messages.ts';

const VALID_ANCHOR = { bookId: 'b', playing: true, positionSecs: 1, atMs: 2, rate: 1 };
const VALID_LINES = { previous: 'a', current: 'b', next: 'c' };

test('parseClientMessage_hello_returnsMessage', () => {
  assert.deepEqual(parseClientMessage('{"type":"hello","role":"glasses"}'), { type: 'hello', role: 'glasses' });
});

test('parseClientMessage_unknownRole_returnsNull', () => {
  assert.equal(parseClientMessage('{"type":"hello","role":"admin"}'), null);
});

test('parseClientMessage_validAnchor_returnsOnlyKnownFields', () => {
  const raw = JSON.stringify({ type: 'anchor', anchor: { ...VALID_ANCHOR, extra: 'x' } });
  assert.deepEqual(parseClientMessage(raw), { type: 'anchor', anchor: VALID_ANCHOR });
});

test('parseClientMessage_anchorWithStringPosition_returnsNull', () => {
  const raw = JSON.stringify({ type: 'anchor', anchor: { ...VALID_ANCHOR, positionSecs: '1' } });
  assert.equal(parseClientMessage(raw), null);
});

test('parseClientMessage_knownCommand_returnsMessage', () => {
  assert.deepEqual(parseClientMessage('{"type":"command","action":"nextLine"}'), { type: 'command', action: 'nextLine' });
});

test('parseClientMessage_unknownCommand_returnsNull', () => {
  assert.equal(parseClientMessage('{"type":"command","action":"deleteAll"}'), null);
});

test('parseClientMessage_notJson_returnsNull', () => {
  assert.equal(parseClientMessage('nope'), null);
});

test('parseClientMessage_prototypeKeyType_returnsNull', () => {
  ['valueOf', 'toString', 'hasOwnProperty', '__proto__'].forEach((type) => {
    assert.equal(parseClientMessage(JSON.stringify({ type })), null);
  });
});

test('parseClientMessage_validLines_returnsOnlyKnownFields', () => {
  const raw = JSON.stringify({ type: 'lines', lines: { ...VALID_LINES, extra: 'x' } });
  assert.deepEqual(parseClientMessage(raw), { type: 'lines', lines: VALID_LINES });
});

test('parseClientMessage_linesWithMissingText_returnsNull', () => {
  const raw = JSON.stringify({ type: 'lines', lines: { previous: 'a', current: 'b' } });
  assert.equal(parseClientMessage(raw), null);
});

test('parseClientMessage_linesLongerThanTheLimit_returnsNull', () => {
  const raw = JSON.stringify({ type: 'lines', lines: { ...VALID_LINES, current: 'x'.repeat(2_001) } });
  assert.equal(parseClientMessage(raw), null);
});

test('parseClientMessage_linesNull_meansTheReaderStopped', () => {
  assert.deepEqual(parseClientMessage('{"type":"lines","lines":null}'), { type: 'lines', lines: null });
});

test('parseClientMessage_keepalive_returnsMessage', () => {
  assert.deepEqual(parseClientMessage('{"type":"keepalive"}'), { type: 'keepalive' });
});
