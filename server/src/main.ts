import http from 'node:http';
import type { Cue } from '@even-audiobook/shared';
import { checkAccess } from './access.ts';
import type { AccessDecision } from './access.ts';
import { loadConfig } from './config.ts';
import { serveStatic, sendJson, streamFileWithRanges } from './http.ts';
import { readCues, scanLibrary } from './library.ts';
import type { BookFiles } from './library.ts';
import { createRelay } from './relay.ts';

const config = loadConfig();
const relay = createRelay();
const cueCache = new Map<string, Cue[]>();

const ACCESS_ERRORS: Record<Exclude<AccessDecision, 'allow'>, number> = { forbidden: 403, unauthorized: 401 };

// Any proxy header means the request came through the tunnel rather than the home network.
function isProxied(req: http.IncomingMessage): boolean {
  return Boolean(req.headers['cf-connecting-ip'] ?? req.headers['x-forwarded-for']);
}

function decideAccess(req: http.IncomingMessage, url: URL): AccessDecision {
  return checkAccess({
    isFromTunnel: isProxied(req),
    pathname: url.pathname,
    token: url.searchParams.get('token'),
    expectedToken: config.relayToken,
  });
}

function findBook(bookId: string): BookFiles | undefined {
  return scanLibrary(config.libraryDir).find((book) => book.id === bookId);
}

function cuesFor(book: BookFiles): Cue[] {
  const cached = cueCache.get(book.id);
  if (cached) return cached;
  const cues = readCues(book);
  cueCache.set(book.id, cues);
  return cues;
}

function handleBookRoute(req: http.IncomingMessage, res: http.ServerResponse, match: RegExpExecArray): void {
  const book = findBook(decodeURIComponent(match[1]));
  if (!book) return sendJson(res, 404, { error: 'book not found' });
  if (match[2] === 'timings') return sendJson(res, 200, cuesFor(book));
  streamFileWithRanges(req, res, book.audioPath);
}

function handleRequest(req: http.IncomingMessage, res: http.ServerResponse): void {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const access = decideAccess(req, url);
  if (access !== 'allow') return sendJson(res, ACCESS_ERRORS[access], { error: access });
  if (req.method !== 'GET') return sendJson(res, 405, { error: 'method not allowed' });
  if (url.pathname === '/api/books') {
    return sendJson(res, 200, scanLibrary(config.libraryDir).map(({ id, title }) => ({ id, title })));
  }
  if (url.pathname === '/api/anchor') return sendJson(res, 200, relay.latestAnchor());
  const bookRoute = /^\/api\/books\/([^/]+)\/(timings|audio)$/.exec(url.pathname);
  if (bookRoute) return handleBookRoute(req, res, bookRoute);
  if (url.pathname.startsWith('/api/')) return sendJson(res, 404, { error: 'not found' });
  serveStatic(res, config.webDistDir, url.pathname);
}

const server = http.createServer((req, res) => {
  try {
    handleRequest(req, res);
  } catch (error) {
    console.error(error);
    sendJson(res, 500, { error: 'internal error' });
  }
});

server.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const isRelayPath = url.pathname === '/ws';
  if (!isRelayPath || decideAccess(req, url) !== 'allow') {
    socket.end('HTTP/1.1 403 Forbidden\r\n\r\n');
    return;
  }
  relay.handleUpgrade(req, socket, head);
});

server.listen(config.port, () => {
  const books = scanLibrary(config.libraryDir);
  console.log(`even-audiobook server on http://localhost:${config.port}`);
  console.log(`library: ${config.libraryDir} (${books.length} book${books.length === 1 ? '' : 's'})`);
});
