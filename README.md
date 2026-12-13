# even-audiobook

Read what your iPhone is reading, line by line, on Even Realities G2 glasses, with the phone locked.

```
yomi-sapo reader (Safari)  --lines-->   relay  --lines-->   glasses app (Even Hub)
  plays the audio          <-command--         <-command--   shows previous / current / next line
```

- The main reader is [yomi-sapo](https://yomi-sapo.click). It sends the sentence it reads; taps and swipes on the
  glasses come back as play/pause, previous, next and replay.
- The relay runs on AWS as part of yomi-sapo (`wss://relay.yomi-sapo.click/ws`). The PC relay in `server/` is the
  original version and still serves the first Safari player in `web/`, which plays a local audiobook and sends
  playback anchors instead of text.

Why this shape, and the lock-screen test results: `HANDOFF.md`, `spike/locked-tests/RESULTS.md`,
`spike/yomi-lock-test/RESULTS.md`. Working notes for Claude Code: `CLAUDE.md`.

## Packages

| Folder | What |
| --- | --- |
| `shared/` | Message types, timeline maths, reconnecting relay client |
| `server/` | Library, audio streaming, WebSocket relay (Node 24, no build step) |
| `web/` | Safari player (Vite) |
| `glasses/` | Even Hub app (Vite + `@evenrealities/even_hub_sdk`) |

## Setup

For the PC relay and the Safari player: Node 24+, an Even Hub developer account, and a library folder:

```
library/
  自分を否定しない習慣/
    自分を否定しない習慣.m4b
    自分を否定しない習慣.timings.json
```

```sh
npm install
cp .env.example .env        # set LIBRARY_DIR and RELAY_TOKEN
npm test
npm run build               # builds the Safari player
npm start                   # server on http://localhost:8787
```

## Use

With yomi-sapo (normal use):
1. Install Even Audiobook from the Beta list in the Even app.
2. In Safari on the iPhone, open https://yomi-sapo.click/glasses-link and tap **Use the yomi-sapo relay**.
3. Play a book in yomi-sapo with the audiobook on, open Even Audiobook on the glasses, and lock the phone.

With the PC relay and the Safari player:
1. Make the PC reachable over https (Tailscale serve, or `cloudflared tunnel --url http://localhost:8787`)
   and put that address in `.env` as `RELAY_ORIGIN`.
2. `npm run pack`, upload `glasses/even-audiobook.ehpk` at hub.evenrealities.com and promote it to Beta.
3. Open the player from the phone and pick a book. `/pair` links yomi-sapo to this relay instead.

| Control | Action |
| --- | --- |
| Glasses tap | Play / pause |
| Glasses swipe up / down | Previous / next line |
| Glasses double tap | Replay the current line |
| AirPods press twice / three times | Next / previous line |

The token is baked into the glasses package, so never publish the `.ehpk`; change the token (and re-pack)
if it leaks. On the PC relay, only `/ws` and the timings are reachable from outside the home network, and
only with `RELAY_TOKEN`.
