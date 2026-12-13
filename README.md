# even-audiobook

Listen to an audiobook on your iPhone and read it line by line on Even Realities G2 glasses,
with the phone locked.

```
Safari player (iPhone)  --anchor-->  server  --anchor-->  glasses app (Even Hub)
   plays the audio       <-command--  relay  <-command--   shows previous / current / next line
```

- The **Safari player** plays the audio and publishes an anchor (`playing`, position, time) on play, pause and seek.
- The **glasses app** works out the current line from the anchor and the phone's clock, so text moves with no traffic.
- Swipes and taps on the glasses go back through the server to the player.
- Line timings come from yomi-sapo (`align-transcript.py` writes `<audio>.timings.json`).

Why this shape, and the lock-screen test results: `HANDOFF.md`, `spike/locked-tests/RESULTS.md`.

## Packages

| Folder | What |
| --- | --- |
| `shared/` | Message types, timeline maths, reconnecting relay client |
| `server/` | Library, audio streaming, WebSocket relay (Node 24, no build step) |
| `web/` | Safari player (Vite) |
| `glasses/` | Even Hub app (Vite + `@evenrealities/even_hub_sdk`) |

## Setup

Needs Node 24+, `cloudflared`, an Even Hub developer account, and a library folder:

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

1. Start a tunnel for the glasses app, and put its address in `.env` as `RELAY_ORIGIN`:
   `cloudflared tunnel --url http://localhost:8787`
2. `npm run pack`, then upload `glasses/even-audiobook.ehpk` at hub.evenrealities.com,
   promote it to Beta, and install it from the Even app. A new tunnel address needs a new pack.
3. On the iPhone, on the same Wi-Fi, open `http://<computer-ip>:8787` in Safari and pick a book.
4. Open Even Audiobook on the glasses. Lock the phone and listen.

| Control | Action |
| --- | --- |
| Glasses tap | Play / pause |
| Glasses swipe up / down | Previous / next line |
| Glasses double tap | Replay the current line |
| AirPods press twice / three times | Next / previous line |

Through the tunnel only `/ws` and the timings are reachable, and only with `RELAY_TOKEN`.
Audio and the player stay on the home network. The token is baked into the glasses package,
so change it (and re-pack) if the package leaks.
