import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PORT = Number(process.env.PORT ?? 8787);
const AUDIO_FILE = process.env.AUDIO_FILE;
const HERE = path.dirname(fileURLToPath(import.meta.url));
const EVENTS_FILE = path.join(HERE, 'events.jsonl');
const MAX_BODY_BYTES = 64 * 1024;

const AUDIO_TYPES = { '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.wav': 'audio/wav' };
const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

const relay = {
  anchor: { playing: false, position_secs: 0, at_ms: Date.now(), rate: 1 },
  pendingCommands: [],
};

function sendJson(res, status, body) {
  res.writeHead(status, { ...CORS_HEADERS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

function sendFile(res, fileName, contentType) {
  res.writeHead(200, { 'Content-Type': contentType, 'Cache-Control': 'no-store' });
  fs.createReadStream(path.join(HERE, fileName)).pipe(res);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => {
      chunks.push(chunk);
      if (Buffer.concat(chunks).length > MAX_BODY_BYTES) reject(new Error('body too large'));
    });
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8');
      try {
        resolve(text ? JSON.parse(text) : {});
      } catch {
        reject(new Error('body is not JSON'));
      }
    });
    req.on('error', reject);
  });
}

function appendEvent(event) {
  fs.appendFileSync(EVENTS_FILE, JSON.stringify({ ...event, recv_ms: Date.now() }) + '\n');
}

function readEvents() {
  if (!fs.existsSync(EVENTS_FILE)) return [];
  return fs.readFileSync(EVENTS_FILE, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line));
}

// Safari refuses to play or seek media that is not served with byte ranges.
function sendAudio(req, res) {
  if (!AUDIO_FILE) return sendJson(res, 404, { error: 'Start the server with AUDIO_FILE=/path/to/book.mp3' });
  const size_bytes = fs.statSync(AUDIO_FILE).size;
  const contentType = AUDIO_TYPES[path.extname(AUDIO_FILE).toLowerCase()] ?? 'application/octet-stream';
  const baseHeaders = { 'Content-Type': contentType, 'Accept-Ranges': 'bytes' };
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
  if (!range) {
    res.writeHead(200, { ...baseHeaders, 'Content-Length': size_bytes });
    fs.createReadStream(AUDIO_FILE).pipe(res);
    return;
  }
  const isSuffixRange = range[1] === '';
  const first = isSuffixRange ? Math.max(0, size_bytes - Number(range[2])) : Number(range[1]);
  const last = range[2] && !isSuffixRange ? Math.min(Number(range[2]), size_bytes - 1) : size_bytes - 1;
  if (first > last) {
    res.writeHead(416, { 'Content-Range': `bytes */${size_bytes}` });
    res.end();
    return;
  }
  res.writeHead(206, { ...baseHeaders, 'Content-Range': `bytes ${first}-${last}/${size_bytes}`, 'Content-Length': last - first + 1 });
  fs.createReadStream(AUDIO_FILE, { start: first, end: last }).pipe(res);
}

const routes = {
  'GET /': (req, res) => sendFile(res, 'player.html', 'text/html; charset=utf-8'),
  'GET /player': (req, res) => sendFile(res, 'player.html', 'text/html; charset=utf-8'),
  'GET /report': (req, res) => sendFile(res, 'report.html', 'text/html; charset=utf-8'),
  'GET /audio': sendAudio,
  'GET /api/anchor': (req, res) => sendJson(res, 200, relay.anchor),
  'POST /api/anchor': async (req, res) => {
    relay.anchor = await readJsonBody(req);
    sendJson(res, 200, { ok: true });
  },
  'POST /api/command': async (req, res) => {
    const command = { ...(await readJsonBody(req)), issued_ms: Date.now() };
    relay.pendingCommands.push(command);
    appendEvent({ page: 'server', kind: 'command_queued', action: command.action });
    sendJson(res, 200, { ok: true });
  },
  'GET /api/command': (req, res) => sendJson(res, 200, relay.pendingCommands.splice(0)),
  'POST /api/log': async (req, res) => {
    appendEvent(await readJsonBody(req));
    sendJson(res, 200, { ok: true });
  },
  'GET /api/events': (req, res) => sendJson(res, 200, readEvents()),
  'POST /api/reset': (req, res) => {
    fs.rmSync(EVENTS_FILE, { force: true });
    sendJson(res, 200, { ok: true });
  },
};

// The tunnel exists only for the Even Hub app, so the audio and pages stay reachable on the home network only.
function isBlockedTunnelRequest(req, pathname) {
  const isFromTunnel = Boolean(req.headers['cf-connecting-ip']);
  return isFromTunnel && !pathname.startsWith('/api/');
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, CORS_HEADERS);
    res.end();
    return;
  }
  const pathname = new URL(req.url, 'http://localhost').pathname;
  if (isBlockedTunnelRequest(req, pathname)) return sendJson(res, 403, { error: 'only /api is served through the tunnel' });
  const handle = routes[`${req.method} ${pathname}`];
  if (!handle) return sendJson(res, 404, { error: 'not found' });
  try {
    await handle(req, res);
  } catch (error) {
    sendJson(res, 400, { error: error.message });
  }
});

server.listen(PORT, () => {
  console.log(`relay on http://localhost:${PORT}  (player: /player, report: /report)`);
  if (!AUDIO_FILE) console.log('warning: AUDIO_FILE is not set, /audio will return 404');
});
