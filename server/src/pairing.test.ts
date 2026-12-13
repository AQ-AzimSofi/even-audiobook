import assert from 'node:assert/strict';
import test from 'node:test';
import { buildReaderLink, isDirectHost, renderPairPage } from './pairing.ts';

const OPTIONS = { readerUrl: 'https://reader.example/', relayOrigin: 'https://relay.example', token: 'a&b' };

test('buildReaderLink_putsTheWebSocketAddressAndTokenInTheFragment', () => {
  const link = new URL(buildReaderLink(OPTIONS));
  const fragment = new URLSearchParams(link.hash.slice(1));
  assert.equal(link.origin + link.pathname, 'https://reader.example/glasses-link');
  assert.equal(link.search, '');
  assert.equal(fragment.get('relay'), 'wss://relay.example/ws');
  assert.equal(fragment.get('token'), 'a&b');
});

test('renderPairPage_escapesTheLink', () => {
  assert.match(renderPairPage('https://x.example/#a="b"&c'), /href="https:\/\/x\.example\/#a=&quot;b&quot;&amp;c"/);
});

test('renderPairPage_withoutALink_explainsTheSetting', () => {
  assert.match(renderPairPage(null), /RELAY_ORIGIN/);
});

test('buildReaderLink_originWithATrailingSlash_stillPointsAtWs', () => {
  const link = new URL(buildReaderLink({ ...OPTIONS, relayOrigin: 'https://relay.example/' }));
  assert.equal(new URLSearchParams(link.hash.slice(1)).get('relay'), 'wss://relay.example/ws');
});

const RELAY_ORIGIN = 'https://even-audiobook.tail1234.ts.net';

test('isDirectHost_acceptsIpAddressesAndLocalhost', () => {
  ['192.168.0.2:8787', '100.113.181.39', '[::1]:8787', 'localhost:8787'].forEach((host) => {
    assert.equal(isDirectHost(host, RELAY_ORIGIN), true, host);
  });
});

test('isDirectHost_acceptsTheRelaysTailnetNames', () => {
  assert.equal(isDirectHost('even-audiobook.tail1234.ts.net', RELAY_ORIGIN), true);
  assert.equal(isDirectHost('even-audiobook', RELAY_ORIGIN), true);
});

test('isDirectHost_refusesAnyOtherName', () => {
  assert.equal(isDirectHost('attacker.example:8787', RELAY_ORIGIN), false);
  assert.equal(isDirectHost(undefined, RELAY_ORIGIN), false);
});
