# Locked iPhone tests

Three tests decide whether the web-app version works with the iPhone locked:

1. Safari keeps playing an `<audio>` element while the phone is locked.
2. AirPods and lock-screen buttons reach the page, and the page can reach the server.
3. The Even Hub app (Beta build) keeps polling the server and updating the glasses while the phone is locked.

These only give a real answer on a real iPhone. The iOS Simulator does not apply the
iPhone's background suspension rules, and evenhub-simulator does not model locking.

## Parts

| Part | Runs on | Does |
| --- | --- | --- |
| `server/server.mjs` | Mac | Serves the audio and the Safari player, relays the anchor and commands, records events |
| `server/player.html` | iPhone Safari | Plays the audio, posts an anchor on play/pause/seek, handles AirPods buttons, logs |
| `hub-app/` | Even app (Beta build) | Polls the anchor, works out the line, updates the glasses, sends swipes as commands |
| `server/report.html` | Mac browser | Turns the recorded events into a pass/fail table per test |

Lines are fake: one line every 5 s of audio. The tests are about timing, not text.

## Setup (once)

```sh
brew install cloudflared
npm install -g @evenrealities/evenhub-cli
evenhub login
cd spike/locked-tests/hub-app && npm install
```

Turn on Developer Mode in the Even app (Even Hub tab). You need an MP3 of at least 15 minutes.

## Each test session

1. Start the server and a tunnel, in two terminals:

   ```sh
   AUDIO_FILE=~/Music/book.mp3 node spike/locked-tests/server/server.mjs
   cloudflared tunnel --url http://localhost:8787
   ```

   Copy the `https://<random>.trycloudflare.com` URL that cloudflared prints.

2. Build the glasses app for that URL and put it on the Beta channel.
   It must be a Beta build: QR-loaded and Private builds stop when the phone locks.

   ```sh
   cd spike/locked-tests/hub-app
   npm run pack:beta -- https://<random>.trycloudflare.com
   evenhub create locked-test.ehpk --name "Locked Test" --tagline "Lock-screen spike"   # first time only
   evenhub upload locked-test.ehpk -m "new relay URL"                                   # every later time
   evenhub promote <version printed by pack> --to beta
   evenhub testers add <your Even account email>                                        # first time only
   ```

   Install it from the Beta channel in the Even app. The tunnel URL changes every time cloudflared
   starts, so keep it running for the whole session, and repeat this step if you restart it.

3. On the iPhone, on the same Wi-Fi as the PC, open `http://<PC LAN IP>:8787/player` in a Safari tab (not a Home Screen icon).
   The tunnel only carries `/api` routes, for the glasses app; it answers 403 to the player and the audio.
   Connect your AirPods. Open Locked Test on the glasses. Tap Start in Safari.
   The glasses should show `Line 1`, `Line 2`, ... every 5 s.

## Procedure (about 20 minutes)

Do the two lock periods separately: pressing buttons during period A would spoil test 1.

**Lock period A: tests 1 and 3**
1. Lock the phone and put it in your pocket. Press nothing.
2. Listen for 5 minutes. Note whether the lines on the glasses keep changing.
3. Unlock and bring the Safari tab back to the front. This records the test 1 measurement.

**Lock period B: test 2 and glasses controls**
1. Lock the phone again.
2. AirPods (stem press): once to pause, wait 10 s, once to play, twice for next track, three times for previous track.
   Each time, note whether the glasses follow.
3. Swipe up and down on the glasses and tap once. Note whether the audio reacts.
4. Wait 1 minute, then unlock and bring Safari to the front.

**Read the results** at `http://localhost:8787/report` on the Mac.

To watch Safari's own log live during a run, connect the iPhone with a cable and use
Safari on the Mac: Develop > (your iPhone) > the player tab.
To debug the glasses layout without hardware: `npm run dev` in `hub-app`, then
`npx @evenrealities/evenhub-simulator http://localhost:5173` (set `VITE_RELAY_URL` first).

## How to read it

| Test | Pass | What a fail means |
| --- | --- | --- |
| 1 | Ratio of at least 0.9 in lock period A | Safari stopped the audio. Use a native player |
| 2 | Button rows arrive within 3 s with `Locked: true`, via fetch or beacon | Buttons work but the server only hears about them on unlock, so the glasses go wrong after a pause or skip |
| 3 | No tick gap over 15 s while locked, and the line counter keeps rising | The glasses app was suspended. Even's Beta claim does not hold on your phone |
| Swipes | Small delays with `Page hidden: true` | Expected to fail: Safari pauses scripts while locked, so glasses controls wait until unlock |

Everything passes: the web-app version works locked. Only the swipes fail: use the AirPods buttons
while locked. Test 1 or 3 fails: the web-app version cannot work locked on this phone.
