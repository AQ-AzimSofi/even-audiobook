import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const VERSION_EPOCH_MS = Date.UTC(2026, 11, 1);

const relayArg = process.argv[2];
if (!relayArg) {
  console.error('usage: npm run pack:beta -- https://<your-tunnel>.trycloudflare.com');
  process.exit(1);
}
const relayOrigin = new URL(relayArg).origin;
if (!relayOrigin.startsWith('https://')) {
  console.error(`relay must be https for a Beta build, got ${relayOrigin}`);
  process.exit(1);
}

// The whitelist takes one exact origin and each tunnel run gets a new one, so every pack needs a newer version.
const minutesSinceEpoch = Math.floor((Date.now() - VERSION_EPOCH_MS) / 60000);
const version = `0.1.${minutesSinceEpoch}`;

const manifest = {
  package_id: 'dev.evenaudiobook.lockedtest',
  edition: '202601',
  name: 'Locked Test',
  version,
  min_sdk_version: '0.0.16',
  entrypoint: 'index.html',
  permissions: [
    { name: 'network', desc: 'Reads the playback position from the test relay and reports test results to it.', whitelist: [relayOrigin] },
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
run('npx', ['vite', 'build'], { VITE_RELAY_URL: relayOrigin });
run('evenhub', ['pack', 'app.json', 'dist', '-o', 'locked-test.ehpk']);

console.log(`\npacked locked-test.ehpk version ${version} for ${relayOrigin}`);
console.log('first time:  evenhub create locked-test.ehpk --name "Locked Test" --tagline "Lock-screen spike"');
console.log('later:       evenhub upload locked-test.ehpk -m "new relay URL"');
console.log(`then:        evenhub promote ${version} --to beta`);
