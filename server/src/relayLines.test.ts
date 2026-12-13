import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import { WebSocket } from 'ws';
import type { Anchor, ClientMessage, ServerMessage } from '@even-audiobook/shared';
import { createRelay } from './relay.ts';

const ANCHOR: Anchor = { bookId: 'book', playing: true, positionSecs: 1, atMs: 1, rate: 1 };
const LINES = { previous: '前の文。', current: '今の文。', next: '次の文。' };

async function startRelay() {
  const relay = createRelay();
  const server = http.createServer();
  server.on('upgrade', (req, socket, head) => relay.handleUpgrade(req, socket, head));
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return { url: `ws://127.0.0.1:${port}`, close: () => server.close() };
}

/** Connects with a role and records every message it receives. */
async function connect(url: string, role: 'player' | 'glasses') {
  const socket = new WebSocket(url);
  const received: ServerMessage[] = [];
  socket.on('message', (data) => received.push(JSON.parse(String(data)) as ServerMessage));
  await new Promise((resolve) => socket.once('open', resolve));
  const send = (message: ClientMessage) => socket.send(JSON.stringify(message));
  send({ type: 'hello', role });
  return { socket, received, send };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

test('relay_linesFromPlayer_reachTheGlasses', async (t) => {
  const relay = await startRelay();
  t.after(relay.close);
  const glasses = await connect(relay.url, 'glasses');
  const player = await connect(relay.url, 'player');
  t.after(() => [glasses, player].forEach(({ socket }) => socket.close()));

  player.send({ type: 'lines', lines: LINES });
  await settle();

  assert.deepEqual(glasses.received.at(-1), { type: 'lines', lines: LINES });
});

test('relay_linesAfterAnAnchor_clearTheAnchor', async (t) => {
  const relay = await startRelay();
  t.after(relay.close);
  const glasses = await connect(relay.url, 'glasses');
  const player = await connect(relay.url, 'player');
  t.after(() => [glasses, player].forEach(({ socket }) => socket.close()));

  player.send({ type: 'anchor', anchor: ANCHOR });
  player.send({ type: 'lines', lines: LINES });
  await settle();

  assert.deepEqual(glasses.received.slice(-2), [{ type: 'anchor', anchor: null }, { type: 'lines', lines: LINES }]);
});

test('relay_glassesJoiningLate_getTheLatestLines', async (t) => {
  const relay = await startRelay();
  t.after(relay.close);
  const player = await connect(relay.url, 'player');
  player.send({ type: 'lines', lines: LINES });
  await settle();
  const glasses = await connect(relay.url, 'glasses');
  t.after(() => [glasses, player].forEach(({ socket }) => socket.close()));
  await settle();

  assert.deepEqual(glasses.received, [{ type: 'anchor', anchor: null }, { type: 'lines', lines: LINES }]);
});

test('relay_playingAnchorAfterLines_clearsTheLines', async (t) => {
  const relay = await startRelay();
  t.after(relay.close);
  const glasses = await connect(relay.url, 'glasses');
  const player = await connect(relay.url, 'player');
  t.after(() => [glasses, player].forEach(({ socket }) => socket.close()));

  player.send({ type: 'lines', lines: LINES });
  player.send({ type: 'anchor', anchor: ANCHOR });
  await settle();

  assert.deepEqual(glasses.received.slice(-2), [{ type: 'lines', lines: null }, { type: 'anchor', anchor: ANCHOR }]);
});

test('relay_pausedAnchorAfterLines_keepsTheLines', async (t) => {
  const relay = await startRelay();
  t.after(relay.close);
  const player = await connect(relay.url, 'player');
  player.send({ type: 'lines', lines: LINES });
  player.send({ type: 'anchor', anchor: { ...ANCHOR, playing: false } });
  await settle();
  const glasses = await connect(relay.url, 'glasses');
  t.after(() => [glasses, player].forEach(({ socket }) => socket.close()));
  await settle();

  assert.deepEqual(glasses.received.at(-1), { type: 'lines', lines: LINES });
});

test('relay_linesNull_clearsTheLinesAndKeepsTheAnchor', async (t) => {
  const relay = await startRelay();
  t.after(relay.close);
  const glasses = await connect(relay.url, 'glasses');
  const player = await connect(relay.url, 'player');
  t.after(() => [glasses, player].forEach(({ socket }) => socket.close()));

  player.send({ type: 'lines', lines: LINES });
  player.send({ type: 'lines', lines: null });
  await settle();

  assert.deepEqual(glasses.received.slice(-2), [{ type: 'lines', lines: LINES }, { type: 'lines', lines: null }]);
});
