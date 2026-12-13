import assert from 'node:assert/strict';
import test from 'node:test';
import { buildReaderLink, renderPairPage } from './pairing.ts';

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
