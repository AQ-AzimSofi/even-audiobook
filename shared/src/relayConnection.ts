import type { ClientMessage, ClientRole, ServerMessage } from './protocol.ts';

export type RelayStatus = 'connecting' | 'open' | 'closed';

export type RelayConnection = {
  send: (message: ClientMessage) => void;
};

type RelayOptions = {
  url: string;
  role: ClientRole;
  onMessage: (message: ServerMessage) => void;
  onStatus: (status: RelayStatus) => void;
};

const FIRST_RETRY_MS = 1_000;
const MAX_RETRY_MS = 10_000;
export const KEEPALIVE_MS = 15_000;

// Reconnects forever with backoff; callers resend their state when the status becomes 'open'.
export function connectRelay({ url, role, onMessage, onStatus }: RelayOptions): RelayConnection {
  const state = {
    socket: null as WebSocket | null,
    retryMs: FIRST_RETRY_MS,
    keepaliveTimer: undefined as ReturnType<typeof setInterval> | undefined,
  };

  const connect = () => {
    onStatus('connecting');
    const socket = new WebSocket(url);
    state.socket = socket;
    socket.addEventListener('open', () => {
      state.retryMs = FIRST_RETRY_MS;
      socket.send(JSON.stringify({ type: 'hello', role } satisfies ClientMessage));
      clearInterval(state.keepaliveTimer);
      state.keepaliveTimer = setInterval(() => {
        if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'keepalive' } satisfies ClientMessage));
      }, KEEPALIVE_MS);
      onStatus('open');
    });
    socket.addEventListener('message', (event) => onMessage(JSON.parse(String(event.data)) as ServerMessage));
    socket.addEventListener('close', () => {
      clearInterval(state.keepaliveTimer);
      onStatus('closed');
      setTimeout(connect, state.retryMs);
      state.retryMs = Math.min(state.retryMs * 2, MAX_RETRY_MS);
    });
  };

  connect();

  return {
    send: (message) => {
      if (state.socket?.readyState !== WebSocket.OPEN) return;
      state.socket.send(JSON.stringify(message));
    },
  };
}
