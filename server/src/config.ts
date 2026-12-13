import fs from 'node:fs';
import path from 'node:path';

export type ServerConfig = {
  port: number;
  libraryDir: string;
  relayToken: string;
  // The https address the glasses use; also where yomi-sapo's reader reaches the relay.
  relayOrigin: string | null;
  readerUrl: string;
  webDistDir: string;
};

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Set ${name} before starting the server (see README).`);
  return value;
}

// Normalised to its origin, so a trailing slash or a path cannot end up in the relay address.
function parseRelayOrigin(raw: string | undefined): string | null {
  if (!raw) return null;
  const isHttps = URL.canParse(raw) && new URL(raw).protocol === 'https:';
  if (!isHttps) throw new Error('RELAY_ORIGIN must be an https address, such as https://name.tailnet.ts.net');
  return new URL(raw).origin;
}

export function loadConfig(): ServerConfig {
  const libraryDir = path.resolve(requireEnv('LIBRARY_DIR'));
  if (!fs.existsSync(libraryDir)) throw new Error(`LIBRARY_DIR does not exist: ${libraryDir}`);
  const relayToken = requireEnv('RELAY_TOKEN');
  if (relayToken.length < 16) throw new Error('RELAY_TOKEN must be at least 16 characters.');
  return {
    port: Number(process.env.PORT ?? 8787),
    libraryDir,
    relayToken,
    relayOrigin: parseRelayOrigin(process.env.RELAY_ORIGIN),
    readerUrl: process.env.READER_URL || 'https://yomi-sapo.click',
    webDistDir: path.resolve(import.meta.dirname, '../../web/dist'),
  };
}
