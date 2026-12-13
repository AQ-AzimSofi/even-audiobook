import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkAccess } from './access.ts';

const TOKEN = 'correct-token-123456';
const fromTunnel = (pathname: string, token: string | null) => checkAccess({ isFromTunnel: true, pathname, token, expectedToken: TOKEN });

test('checkAccess_homeNetwork_allowsEverything', () => {
  assert.equal(checkAccess({ isFromTunnel: false, pathname: '/api/books/x/audio', token: null, expectedToken: TOKEN }), 'allow');
});

test('checkAccess_tunnelTimingsWithToken_allows', () => {
  assert.equal(fromTunnel('/api/books/x/timings', TOKEN), 'allow');
});

test('checkAccess_tunnelWebSocketWithToken_allows', () => {
  assert.equal(fromTunnel('/ws', TOKEN), 'allow');
});

test('checkAccess_tunnelWithoutToken_isUnauthorized', () => {
  assert.equal(fromTunnel('/ws', null), 'unauthorized');
});

test('checkAccess_tunnelWithWrongToken_isUnauthorized', () => {
  assert.equal(fromTunnel('/ws', 'wrong-token-12345678'), 'unauthorized');
});

test('checkAccess_tunnelAudio_isForbiddenEvenWithToken', () => {
  assert.equal(fromTunnel('/api/books/x/audio', TOKEN), 'forbidden');
});

test('checkAccess_tunnelPlayerPage_isForbidden', () => {
  assert.equal(fromTunnel('/', TOKEN), 'forbidden');
});

test('checkAccess_tunnelPairPage_isForbiddenEvenWithToken', () => {
  ['/pair', '/pair/', '/PAIR', '/%70air'].forEach((pathname) => assert.equal(fromTunnel(pathname, TOKEN), 'forbidden', pathname));
});
