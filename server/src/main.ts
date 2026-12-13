import http from 'node:http';
import type { Duplex } from 'node:stream';
import { checkAccess } from './access.ts';
import type { AccessDecision } from './access.ts';
import { loadConfig } from './config.ts';
import { serveStatic, sendJson, streamFileWithRanges } from './http.ts';
import { readCues, scanLibrary } from './library.ts';
import { buildReaderLink, isDirectHost, renderPairPage } from './pairing.ts';
import type { BookFiles } from './library.ts';
import { createRelay } from './relay.ts';

const config = loadConfig();
const relay = createRelay();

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

function handleBookRoute(req: http.IncomingMessage, res: http.ServerResponse, match: RegExpExecArray): void {
  const book = findBook(decodeURIComponent(match[1]));
  if (!book) return sendJson(res, 404, { error: 'book not found' });
  if (match[2] === 'timings') return sendJson(res, 200, readCues(book));
  streamFileWithRanges(req, res, book.audioPath);
}

// Only reachable from the home network or the tailnet: the access check refuses /pair through the tunnel, since the page holds the token.
function sendPairPage(req: http.IncomingMessage, res: http.ServerResponse): void {
  const { readerUrl, relayOrigin, relayToken } = config;
  if (!isDirectHost(req.headers.host, relayOrigin)) return sendJson(res, 403, { error: 'forbidden' });
  const readerLink = relayOrigin ? buildReaderLink({ readerUrl, relayOrigin, token: relayToken }) : null;
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(renderPairPage(readerLink));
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
  if (url.pathname === '/ws') return sendJson(res, 426, { error: 'WebSocket upgrade required' });
  if (url.pathname === '/pair') return sendPairPage(req, res);
  serveStatic(res, config.webDistDir, url.pathname);
}

const server = http.createServer((req, res) => {
  try {
    handleRequest(req, res);
  } catch (error) {
    if (error instanceof URIError) return sendJson(res, 400, { error: 'malformed path' });
    console.error(error);
    sendJson(res, 500, { error: 'internal error' });
  }
});

// end() alone leaves a half-open socket when the client never closes its side, so it is destroyed once the reply is out.
function rejectUpgrade(socket: Duplex, statusLine: string): void {
  socket.once('finish', () => socket.destroy());
  socket.end(`HTTP/1.1 ${statusLine}\r\n\r\n`);
}

server.on('upgrade', (req, socket, head) => {
  // Node drops its own listener when it hands over the socket; a client reset would otherwise end the process.
  socket.on('error', () => socket.destroy());
  if (!URL.canParse(req.url ?? '/', 'http://localhost')) {
    rejectUpgrade(socket, '400 Bad Request');
    return;
  }
  const url = new URL(req.url ?? '/', 'http://localhost');
  const isRelayPath = url.pathname === '/ws';
  if (!isRelayPath || decideAccess(req, url) !== 'allow') {
    rejectUpgrade(socket, '403 Forbidden');
    return;
  }
  relay.handleUpgrade(req, socket, head);
});

server.listen(config.port, () => {
  const books = scanLibrary(config.libraryDir);
  console.log(`even-audiobook server on http://localhost:${config.port}`);
  console.log(`library: ${config.libraryDir} (${books.length} book${books.length === 1 ? '' : 's'})`);
});
