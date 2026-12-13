import type http from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocket, WebSocketServer } from 'ws';
import { computePositionSecs } from '@even-audiobook/shared';
import type { Anchor, ClientMessage, ClientRole, ServerMessage } from '@even-audiobook/shared';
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
  const state = { anchor: null as Anchor | null, anchorReceivedMs: 0 };

  const send = (socket: WebSocket, message: ServerMessage) => {
    if (socket.readyState !== WebSocket.OPEN) return;
    socket.send(JSON.stringify(message));
  };

  const broadcast = (role: ClientRole, message: ServerMessage) => {
    roles.forEach((socketRole, socket) => {
      if (socketRole === role) send(socket, message);
    });
  };

  const handlers: MessageHandlers = {
    hello: (socket, message) => {
      roles.set(socket, message.role);
      send(socket, { type: 'anchor', anchor: state.anchor });
    },
    anchor: (_socket, message) => {
      state.anchor = message.anchor;
      state.anchorReceivedMs = Date.now();
      broadcast('glasses', { type: 'anchor', anchor: message.anchor });
    },
    command: (_socket, message) => broadcast('player', { type: 'command', action: message.action, issuedMs: Date.now() }),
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
