import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { pipeline } from 'node:stream';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CLIPS_DIR = process.env.CLIPS_DIR;
const PORT = Number(process.env.PORT ?? 8788);
// Google TTS answers in a few hundred milliseconds; the fake keeps that gap between sentences.
const TTS_DELAY_MS = 350;
const EVENTS_FILE = path.join(HERE, 'events.jsonl');

if (!CLIPS_DIR || !fs.existsSync(CLIPS_DIR)) {
  console.error('Set CLIPS_DIR to a folder with clip000.mp3... and book.m4a');
  process.exit(1);
}

const clipNames = fs.readdirSync(CLIPS_DIR).filter((name) => /^clip\d+\.mp3$/.test(name)).sort();

function sendText(res, status, body, type = 'text/plain; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(body);
}

function streamWithRanges(req, res, filePath) {
  const sizeBytes = fs.statSync(filePath).size;
  const match = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
  if (!match) {
    res.writeHead(200, { 'Content-Type': 'audio/mp4', 'Content-Length': sizeBytes, 'Accept-Ranges': 'bytes' });
    pipeline(fs.createReadStream(filePath), res, () => {});
    return;
  }
  const first = match[1] ? Number(match[1]) : Math.max(0, sizeBytes - Number(match[2]));
  const last = match[1] && match[2] ? Math.min(Number(match[2]), sizeBytes - 1) : sizeBytes - 1;
  const isSatisfiable = (match[1] || match[2]) && first >= 0 && first <= last;
  if (!isSatisfiable) {
    res.writeHead(416, { 'Content-Range': `bytes */${sizeBytes}` });
    res.end();
    return;
  }
  res.writeHead(206, {
    'Content-Type': 'audio/mp4',
    'Content-Length': last - first + 1,
    'Content-Range': `bytes ${first}-${last}/${sizeBytes}`,
    'Accept-Ranges': 'bytes',
  });
  pipeline(fs.createReadStream(filePath, { start: first, end: last }), res, () => {});
}

function readBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
  });
}

const routes = {
  'GET /': (req, res) => sendText(res, 200, fs.readFileSync(path.join(HERE, 'test.html')), 'text/html; charset=utf-8'),
  'GET /api/clip-count': (req, res) => sendText(res, 200, JSON.stringify({ count: clipNames.length }), 'application/json'),
  'GET /book.m4a': (req, res) => streamWithRanges(req, res, path.join(CLIPS_DIR, 'book.m4a')),
  'GET /api/events': (req, res) => sendText(res, 200, fs.existsSync(EVENTS_FILE) ? fs.readFileSync(EVENTS_FILE) : '', 'application/x-ndjson'),
  'POST /api/log': async (req, res) => {
    const body = await readBody(req);
    const lines = body.split('\n').filter(Boolean).map((line) => JSON.stringify({ ...JSON.parse(line), recv_ms: Date.now() }));
    fs.appendFileSync(EVENTS_FILE, lines.map((line) => `${line}\n`).join(''));
    sendText(res, 204, '');
  },
  'POST /api/reset': (req, res) => {
    fs.rmSync(EVENTS_FILE, { force: true });
    sendText(res, 204, '');
  },
};

http.createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const clipMatch = /^\/api\/tts\/(\d+)$/.exec(url.pathname);
  if (req.method === 'GET' && clipMatch) {
    const name = clipNames[Number(clipMatch[1])];
    if (!name) return sendText(res, 404, '');
    setTimeout(() => sendText(res, 200, fs.readFileSync(path.join(CLIPS_DIR, name)).toString('base64')), TTS_DELAY_MS);
    return;
  }
  const handler = routes[`${req.method} ${url.pathname}`];
  if (!handler) return sendText(res, 404, 'not found');
  try {
    await handler(req, res);
  } catch (error) {
    console.error(error);
    sendText(res, 500, 'error');
  }
}).listen(PORT, () => console.log(`yomi lock test on http://localhost:${PORT} (${clipNames.length} clips)`));
