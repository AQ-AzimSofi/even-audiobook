import { PLAYER_ACTIONS } from '@even-audiobook/shared';
import type { Anchor, ClientMessage, ClientRole, Lines, PlayerAction } from '@even-audiobook/shared';

const CLIENT_ROLES: readonly ClientRole[] = ['player', 'glasses'];
// Far more than a sentence; it only stops a client from making the relay hold and forward megabytes.
const MAX_LINE_CHARS = 2_000;

type JsonRecord = Record<string, unknown>;

const isRecord = (value: unknown): value is JsonRecord => typeof value === 'object' && value !== null;
const isFiniteNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

function parseAnchor(value: unknown): Anchor | null {
  if (!isRecord(value)) return null;
  const { bookId, playing, positionSecs, atMs, rate } = value;
  if (typeof bookId !== 'string' || typeof playing !== 'boolean') return null;
  if (!isFiniteNumber(positionSecs) || !isFiniteNumber(atMs) || !isFiniteNumber(rate)) return null;
  return { bookId, playing, positionSecs, atMs, rate };
}

function parseLines(value: unknown): Lines | null {
  if (!isRecord(value)) return null;
  const { previous, current, next } = value;
  const texts = [previous, current, next];
  const isValid = texts.every((text) => typeof text === 'string' && text.length <= MAX_LINE_CHARS);
  return isValid ? { previous: previous as string, current: current as string, next: next as string } : null;
}

const PARSERS: Record<string, (message: JsonRecord) => ClientMessage | null> = {
  hello: (message) => (CLIENT_ROLES.includes(message.role as ClientRole) ? { type: 'hello', role: message.role as ClientRole } : null),
  anchor: (message) => {
    const anchor = parseAnchor(message.anchor);
    return anchor ? { type: 'anchor', anchor } : null;
  },
  lines: (message) => {
    if (message.lines === null) return { type: 'lines', lines: null };
    const lines = parseLines(message.lines);
    return lines ? { type: 'lines', lines } : null;
  },
  command: (message) => (PLAYER_ACTIONS.includes(message.action as PlayerAction) ? { type: 'command', action: message.action as PlayerAction } : null),
  keepalive: () => ({ type: 'keepalive' }),
};

export function parseClientMessage(raw: string): ClientMessage | null {
  const message = parseJson(raw);
  if (!isRecord(message) || typeof message.type !== 'string') return null;
  // Own keys only: a type such as 'valueOf' would otherwise reach an Object.prototype method and throw.
  if (!Object.hasOwn(PARSERS, message.type)) return null;
  return PARSERS[message.type](message);
}
