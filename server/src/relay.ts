import type http from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocket, WebSocketServer } from 'ws';
import { computePositionSecs } from '@even-audiobook/shared';
import type { Anchor, ClientMessage, ClientRole, Lines, ServerMessage } from '@even-audiobook/shared';
import { parseClientMessage } from './messages.ts';

// Tunnels close idle connections, and a ping also reveals sockets that died while the phone slept.
const HEARTBEAT_MS = 15_000;

type MessageHandlers = { [Type in ClientMessage['type']]: (socket: WebSocket, message: Extract<ClientMessage, { type: Type }>) => void };

export type Relay = {
  handleUpgrade: (req: http.IncomingMessage, socket: Duplex, head: Buffer) => void;
  latestAnchor: () => Anchor | null;
};

// atMs is on the phone's clock, so elapsed time measured on the server is added to it instead of using the server's own clock.
export function pauseAnchorAfter(anchor: Anchor, elapsedMs: number): Anchor {
  const atMs = anchor.atMs + elapsedMs;
  return { ...anchor, playing: false, positionSecs: computePositionSecs(anchor, atMs), atMs };
}

export function createRelay(): Relay {
  const server = new WebSocketServer({ noServer: true });
  const roles = new Map<WebSocket, ClientRole>();
  const aliveSockets = new WeakSet<WebSocket>();
  // The glasses follow whichever player is reading: lines clear the anchor, and a playing anchor clears the lines.
  // A paused anchor does not, since the Safari player resends its saved one on every reconnect.
  // Commands go only to the player the glasses are following, so a tap never also starts a second, paused player.
  const state = {
    anchor: null as Anchor | null,
    anchorReceivedMs: 0,
    lines: null as Lines | null,
    followedPlayer: null as WebSocket | null,
    isClearPending: false,
  };

  const send = (socket: WebSocket, message: ServerMessage) => {
    if (socket.readyState !== WebSocket.OPEN) return;
    socket.send(JSON.stringify(message));
  };

  const broadcast = (role: ClientRole, message: ServerMessage) => {
    roles.forEach((socketRole, socket) => {
      if (socketRole === role) send(socket, message);
    });
  };

  const clearLines = () => {
    state.isClearPending = false;
    if (!state.lines) return;
    state.lines = null;
    broadcast('glasses', { type: 'lines', lines: null });
  };

  const isFollowedPlayerGone = () => !state.followedPlayer || roles.get(state.followedPlayer) !== 'player';

  // An idle reader tab says lines: null on every connect; only the followed reader, or one returning after the
  // followed reader died, may clear what the glasses show.
  // A null from another socket may be the followed reader itself, back on a new socket before the heartbeat has
  // dropped its old one; it is held and applied when that old socket closes. The cost: with a second, idle reader
  // tab open, a locked pause on the reading tab (which also drops off the heartbeat) clears the glasses.
  const clearLinesFrom = (socket: WebSocket) => {
    if (socket === state.followedPlayer || isFollowedPlayerGone()) return clearLines();
    state.isClearPending = true;
  };

  const handlers: MessageHandlers = {
    hello: (socket, message) => {
      roles.set(socket, message.role);
      send(socket, { type: 'anchor', anchor: state.anchor });
      send(socket, { type: 'lines', lines: state.lines });
    },
    anchor: (socket, message) => {
      const takesOverFromLines = state.lines !== null && message.anchor.playing;
      if (state.lines === null || takesOverFromLines) state.followedPlayer = socket;
      state.anchor = message.anchor;
      state.anchorReceivedMs = Date.now();
      if (takesOverFromLines) clearLines();
      broadcast('glasses', { type: 'anchor', anchor: message.anchor });
    },
    lines: (socket, message) => {
      if (!message.lines) return clearLinesFrom(socket);
      state.followedPlayer = socket;
      state.isClearPending = false;
      const hadAnchor = state.anchor !== null;
      state.lines = message.lines;
      state.anchor = null;
      if (hadAnchor) broadcast('glasses', { type: 'anchor', anchor: null });
      broadcast('glasses', { type: 'lines', lines: message.lines });
    },
    command: (_socket, message) => {
      const command: ServerMessage = { type: 'command', action: message.action, issuedMs: Date.now() };
      // A followed player that has gone (Safari reconnects on a new socket) falls back to every player.
      if (state.followedPlayer && !isFollowedPlayerGone()) return send(state.followedPlayer, command);
      broadcast('player', command);
    },
    // This relay's own ping already reveals dead sockets.
    keepalive: () => undefined,
  };

  // A player that vanished mid-play would leave the glasses scrolling forever. Keeping the line (paused) rather than
  // clearing it matters because a locked, paused Safari stops answering pings and is dropped by the heartbeat.
  const freezeAnchorIfPlayerGone = () => {
    const hasPlayer = [...roles.values()].includes('player');
    if (hasPlayer || !state.anchor?.playing) return;
    state.anchor = pauseAnchorAfter(state.anchor, Date.now() - state.anchorReceivedMs);
    broadcast('glasses', { type: 'anchor', anchor: state.anchor });
  };

  const dispatch = (socket: WebSocket, message: ClientMessage) => {
    const handle = handlers[message.type] as (socket: WebSocket, message: ClientMessage) => void;
    handle(socket, message);
  };

  server.on('connection', (socket) => {
    aliveSockets.add(socket);
    socket.on('pong', () => aliveSockets.add(socket));
    socket.on('message', (data) => {
      const message = parseClientMessage(String(data));
      if (message) dispatch(socket, message);
    });
    socket.on('close', () => {
      const wasPlayer = roles.get(socket) === 'player';
      roles.delete(socket);
      if (socket === state.followedPlayer && state.isClearPending) clearLines();
      if (wasPlayer) freezeAnchorIfPlayerGone();
    });
    // ws closes the socket itself after a protocol error; without a listener the error would end the process.
    socket.on('error', (error) => console.error('relay socket error', error.message));
  });

  setInterval(() => {
    server.clients.forEach((socket) => {
      if (!aliveSockets.has(socket)) return socket.terminate();
      aliveSockets.delete(socket);
      socket.ping();
    });
  }, HEARTBEAT_MS).unref();

  return {
    handleUpgrade: (req, socket, head) => server.handleUpgrade(req, socket, head, (ws) => server.emit('connection', ws, req)),
    latestAnchor: () => state.anchor,
  };
}
