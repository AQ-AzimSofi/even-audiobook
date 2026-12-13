import net from 'node:net';

type ReaderLinkOptions = {
  readerUrl: string;
  relayOrigin: string;
  token: string;
};

const HTML_ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (character) => HTML_ESCAPES[character]);

/**
 * The link that tells yomi-sapo's reader where the relay is. Both values travel in the
 * fragment, which the browser never sends to the reader's server.
 */
export function buildReaderLink({ readerUrl, relayOrigin, token }: ReaderLinkOptions): string {
  const relayUrl = new URL('/ws', relayOrigin);
  relayUrl.protocol = 'wss:';
  const fragment = new URLSearchParams({ relay: relayUrl.toString(), token }).toString();
  return `${readerUrl.replace(/\/$/, '')}/glasses-link#${fragment}`;
}

/**
 * Whether a Host header names this machine directly: an IP address, localhost, or the relay's own
 * tailnet name. Any other name could be a page's own domain rebound to this machine to read the token.
 */
export function isDirectHost(hostHeader: string | undefined, relayOrigin: string | null): boolean {
  if (!hostHeader || !URL.canParse(`http://${hostHeader}`)) return false;
  const hostname = new URL(`http://${hostHeader}`).hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(hostname) || hostname === 'localhost') return true;
  if (!relayOrigin) return false;
  const relayHost = new URL(relayOrigin).hostname;
  return hostname === relayHost || hostname === relayHost.split('.')[0];
}

export function renderPairPage(readerLink: string | null): string {
  const body = readerLink
    ? `<p>Open this on the iPhone that runs yomi-sapo, then play a book there.</p>
<p><a href="${escapeHtml(readerLink)}">Connect yomi-sapo to the glasses</a></p>`
    : '<p>Set RELAY_ORIGIN in .env (the https address the glasses use) and restart the server.</p>';
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Pair yomi-sapo</title>
<style>body{margin:0;padding:24px;background:#0f1d19;color:#eef5f1;font:17px/1.5 system-ui,sans-serif}a{display:inline-block;margin-top:8px;padding:14px 18px;border-radius:12px;background:#9dffc4;color:#0f1d19;font-weight:600;text-decoration:none}</style>
</head>
<body><h1>Pair yomi-sapo</h1>
${body}
</body>
</html>
`;
}
