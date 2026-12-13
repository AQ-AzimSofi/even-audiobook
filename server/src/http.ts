import fs from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream';
import type http from 'node:http';

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json',
  '.m4a': 'audio/mp4',
  '.m4b': 'audio/mp4',
  '.mp3': 'audio/mpeg',
  '.aac': 'audio/aac',
  '.wav': 'audio/wav',
};

export function contentTypeFor(filePath: string): string {
  return CONTENT_TYPES[path.extname(filePath).toLowerCase()] ?? 'application/octet-stream';
}

export function sendJson(res: http.ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
  });
  res.end(JSON.stringify(body));
}

type ByteRange = { first: number; last: number };

function parseRange(header: string | undefined, sizeBytes: number): ByteRange | 'none' | 'invalid' {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header ?? '');
  if (!match) return 'none';
  const isSuffixRange = match[1] === '';
  const first = isSuffixRange ? Math.max(0, sizeBytes - Number(match[2])) : Number(match[1]);
  const last = match[2] && !isSuffixRange ? Math.min(Number(match[2]), sizeBytes - 1) : sizeBytes - 1;
  return first <= last ? { first, last } : 'invalid';
}

// pipeline closes the file when the client goes away; Safari aborts a range request on every seek, so that case is not logged.
function sendFileStream(source: fs.ReadStream, res: http.ServerResponse): void {
  pipeline(source, res, (error) => {
    if (!error || error.code === 'ERR_STREAM_PREMATURE_CLOSE') return;
    console.error('file stream failed', error.message);
  });
}

// Safari will not play or seek media served without byte ranges.
export function streamFileWithRanges(req: http.IncomingMessage, res: http.ServerResponse, filePath: string): void {
  const sizeBytes = fs.statSync(filePath).size;
  const headers = { 'Content-Type': contentTypeFor(filePath), 'Accept-Ranges': 'bytes' };
  const range = parseRange(req.headers.range, sizeBytes);
  if (range === 'invalid') {
    res.writeHead(416, { 'Content-Range': `bytes */${sizeBytes}` });
    res.end();
    return;
  }
  if (range === 'none') {
    res.writeHead(200, { ...headers, 'Content-Length': sizeBytes });
    sendFileStream(fs.createReadStream(filePath), res);
    return;
  }
  res.writeHead(206, {
    ...headers,
    'Content-Range': `bytes ${range.first}-${range.last}/${sizeBytes}`,
    'Content-Length': range.last - range.first + 1,
  });
  sendFileStream(fs.createReadStream(filePath, { start: range.first, end: range.last }), res);
}

// Single-page app: unknown paths fall back to index.html; paths that escape the folder are refused.
export function serveStatic(res: http.ServerResponse, rootDir: string, pathname: string): void {
  const requested = path.resolve(rootDir, `.${decodeURIComponent(pathname)}`);
  const isInsideRoot = requested === rootDir || requested.startsWith(rootDir + path.sep);
  if (!isInsideRoot) return sendJson(res, 403, { error: 'forbidden' });
  const isFile = fs.existsSync(requested) && fs.statSync(requested).isFile();
  const filePath = isFile ? requested : path.join(rootDir, 'index.html');
  if (!fs.existsSync(filePath)) return sendJson(res, 503, { error: 'Player not built yet: run npm run build -w web' });
  res.writeHead(200, { 'Content-Type': contentTypeFor(filePath), 'Cache-Control': 'no-cache' });
  sendFileStream(fs.createReadStream(filePath), res);
}
