# CLAUDE.md

Even Realities G2 glasses show the sentence being read on the iPhone, line by line, with the phone locked.
This repo holds the glasses app (Even Hub), the first Safari player, and the PC relay. The main reader is
yomi-sapo (https://yomi-sapo.click, repo AQ-AzimSofi/yomi-sapo), which also hosts the cloud relay.

## How the pieces connect (production today)

```
yomi-sapo reader (Safari, iPhone)  --lines-->   cloud relay              --lines-->   glasses app (Even Hub)
  plays audio (recording or TTS)   <-command--  wss://relay.yomi-sapo.click/ws  <-command--  taps and swipes
```

- Cloud relay: API Gateway WebSocket + Lambda + one DynamoDB item, in yomi-sapo `lib/glasses/relay/` and
  `sst.config.ts`, deployed by yomi-sapo's push to main. See yomi-sapo `docs/glasses.md`.
- Pairing: yomi-sapo `/glasses-link` -> "Use the yomi-sapo relay" (signed-in owner only) stores
  `{relayUrl, token}` in localStorage.
- Glasses build v0.2.18015 (Beta) points at `https://relay.yomi-sapo.click`. The cloud relay only speaks the
  `lines` mode, so the Safari player in `web/` (anchor mode) needs the PC relay below.

## Packages

| Folder | What |
| --- | --- |
| `shared/` | Protocol types (`protocol.ts`), timeline maths, reconnecting relay client with 15 s keepalive |
| `server/` | PC relay: library, audio streaming, WebSocket relay, `/pair` page (Node 24, no build step) |
| `web/` | First Safari player (Vite): plays a local audiobook, sends anchors |
| `glasses/` | Even Hub app (Vite + `@evenrealities/even_hub_sdk`): shows `lines`, or works out the line from an anchor + timings |
| `spike/` | Lock-screen tests and results (`spike/*/RESULTS.md`): the evidence behind the design |

Two display modes in the glasses app (`glasses/src/main.ts`):
- `lines`: the reader sends previous / current / next text. Used by yomi-sapo. Works with TTS books.
- `anchor`: `{bookId, playing, positionSecs, atMs, rate}` + `timings.json`; the glasses compute the position from the
  phone clock. Used by `web/`. PC relay only.

## Commands

```sh
npm install
npm test            # node --test, shared + server
npm run typecheck   # all four packages
npm run build       # Safari player
npm start           # PC relay on :8787 (needs .env, see .env.example)
npm run pack        # builds glasses/even-audiobook.ehpk for RELAY_ORIGIN (.env)
```

CI (`.github/workflows/ci.yml`) runs typecheck, tests and builds. Every push to main publishes a GitHub release
(`release.yml`) with the server tarball. The `.ehpk` is never attached: it contains the relay token.

## Shipping a glasses build

1. `.env`: `RELAY_ORIGIN=https://relay.yomi-sapo.click`, `RELAY_TOKEN` = SSM `yomi-sapo-production-GLASSES_RELAY_TOKEN`
   (ap-northeast-1, SecureString). Read it with the aws cli straight into the file; never print it.
2. `npm run pack` (bumps the version in the git-ignored `glasses/app.json`).
3. hub.evenrealities.com -> My projects -> Even Audiobook -> "Upload a build" (the top-level "Upload package"
   creates a new project and fails on the existing package_id). Add a changelog, then the build row's status
   badge -> Beta -> "Promote to Beta". Tester: the owner's Even account is already in the testing group.
4. On the phone: Even app -> My Plugins/Beta -> update. The version shows without dots (0.218015).

The `evenhub` CLI only takes email + password; the account signs in with Google, so uploads go through the portal.
The owner signs in themselves.

## PC relay (optional fallback)

- `npm start` on this PC; reachable over Tailscale as `http://even-audiobook` (player) and
  `https://even-audiobook.<tailnet>.ts.net` (glasses, via `tailscale serve`). Not auto-started.
- Requests from the home network/tailnet skip the token check (`server/src/access.ts`); the tunnel path needs it.
- Copyrighted audio and `timings.json` stay outside git (`LIBRARY_DIR`). Real data lives in yomi-sapo `temp/books/`.

## Things learned the hard way

- iOS freezes a Safari page about 9 s after its audio stops while locked; a frozen page drops its socket.
  yomi-sapo keeps a silent loop on the same `<audio>` element while paused (`lib/audio/silentHold.ts`, 30 min cap).
- Starting a new `<audio>` per sentence works while locked but leaves gaps; yomi-sapo reuses one element.
- Audio inside the Even Hub WebView stops on lock (everything-evenhub issue #26): never play audio in the glasses app.
- Even Hub Beta builds keep running while locked; QR dev loads and private builds do not.
- API Gateway closes every WebSocket at 2 h, never pings, and `$disconnect` is best effort: clients send
  `{"type":"keepalive"}` every 15 s, and a socket silent for 45 s is expired and closed.
- A new API Gateway custom domain can take several minutes after deploy to serve its certificate and mapping.
- A double tap on the glasses can arrive after the single tap that paused; replay must keep reading.
- The iPhone clock was 7.8 s off this PC's: never compare client timestamps across devices.

## Working conventions for this project

- Stacked PRs, small one-line conventional commits, no Claude co-author, no emojis, noreply commit email.
- After opening PRs, run `/pr-automation`: post every confirmed finding as an inline PR comment, fix on the branch
  that introduced it, merge up the stack, reply with the fix commit, repeat until a round is clean, then merge to main.
- Never push to main directly. Never print `RELAY_TOKEN` or any token.
- One mutable state object per module is allowed (an exception to the immutability rule).

History and research: `HANDOFF.md`, `reports/` and `research_notes/` (local only, excluded from git).
