import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const VERSION_EPOCH_MS = Date.UTC(2026, 11, 1);

function fail(message) {
  console.error(message);
  process.exit(1);
}

const rawOrigin = process.env.RELAY_ORIGIN ?? '';
const relayOrigin = URL.canParse(rawOrigin) ? new URL(rawOrigin).origin : '';
const relayToken = process.env.RELAY_TOKEN ?? '';
if (!relayOrigin.startsWith('https://')) fail('Set RELAY_ORIGIN to the https address of the tunnel, e.g. https://abc.trycloudflare.com');
if (relayToken.length < 16) fail('Set RELAY_TOKEN to the same value the server uses (16+ characters).');

// The network whitelist holds one exact origin, so a new tunnel address needs a newer build version.
const version = `0.2.${Math.floor((Date.now() - VERSION_EPOCH_MS) / 60000)}`;

const manifest = {
  package_id: 'dev.evenaudiobook.reader',
  edition: '202601',
  name: 'Even Audiobook',
  version,
  min_sdk_version: '0.0.16',
  entrypoint: 'index.html',
  permissions: [
    { name: 'network', desc: 'Follows the audiobook playing on your phone and loads its text from your own server.', whitelist: [relayOrigin] },
  ],
  supported_languages: ['en', 'ja'],
};
fs.writeFileSync(path.join(APP_DIR, 'app.json'), JSON.stringify(manifest, null, 2));

// Windows starts npx and evenhub through .cmd shims, which Node only runs with a shell. The arguments are fixed strings.
const run = (command, args, env = {}) => execFileSync(command, args, {
  cwd: APP_DIR,
  stdio: 'inherit',
  env: { ...process.env, ...env },
  shell: process.platform === 'win32',
});
run('npx', ['vite', 'build'], { VITE_RELAY_ORIGIN: relayOrigin, VITE_RELAY_TOKEN: relayToken });
run('npx', ['evenhub', 'pack', 'app.json', 'dist', '-o', 'even-audiobook.ehpk']);

console.log(`\npacked glasses/even-audiobook.ehpk version ${version} for ${relayOrigin}`);
