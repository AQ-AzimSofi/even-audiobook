import crypto from 'node:crypto';

export type AccessDecision = 'allow' | 'forbidden' | 'unauthorized';

type AccessRequest = {
  isFromTunnel: boolean;
  pathname: string;
  token: string | null;
  expectedToken: string;
};

// The glasses app is the only client outside the home network; it needs the relay and the book text, never the audio.
const TUNNEL_PATHS = [/^\/ws$/, /^\/api\/books\/[^/]+\/timings$/];

function tokensMatch(token: string, expectedToken: string): boolean {
  const given = Buffer.from(token);
  const expected = Buffer.from(expectedToken);
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

export function checkAccess({ isFromTunnel, pathname, token, expectedToken }: AccessRequest): AccessDecision {
  if (!isFromTunnel) return 'allow';
  if (!TUNNEL_PATHS.some((pattern) => pattern.test(pathname))) return 'forbidden';
  if (!token) return 'unauthorized';
  return tokensMatch(token, expectedToken) ? 'allow' : 'unauthorized';
}
