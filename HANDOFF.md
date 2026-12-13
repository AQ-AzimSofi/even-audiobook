# even-audiobook handoff (2026-12-13)

Goal: an Even Realities G2 app that shows an audiobook's transcript line by line,
in sync with audio playing from the iPhone through AirPods.

## Explainers
- How it works: explainer.html (superseded by the lock tests)
- Locked iPhone: locked-iphone.html

## Decisions so far
- The glasses never keep time. One clock (the audio player) decides the line,
  and the display app sends only the line that changed (`textContainerUpgrade`).
- Line timings come from yomi-sapo: `scripts/audio/align-transcript.py` writes
  `<audio>.timings.json` as `[{index, start, end, text}]`. With no book text, use
  SubPlz/Whisper segments in the same shape. `build-narration.ts` is not needed.
- Controls: swipe up = back a line, swipe down = forward, tap = play/pause,
  double tap = replay line, long press = rephrased line.

## Locked iPhone findings
- Even Hub Beta builds keep running while locked (App Submission docs).
  QR dev loads die on lock. Private builds fail the 5-minute lock test.
- Audio played inside the Even Hub WebView freezes on iOS lock
  (everything-evenhub issue #26, no fix from Even). Reported to work on Android.
- Chosen plan for a locked phone, tested and built: a Safari page plays the audio, and the Even Hub
  Beta app shows the lines. They share an anchor `{playing, position_secs, at_ms, rate}` through a
  small relay, sent on play/pause/seek. The display computes
  `position_secs + (Date.now() - at_ms) / 1000 * rate`.
  The lock tests (`spike/locked-tests/RESULTS.md`) passed: audio keeps playing, AirPods presses reach
  the server within 0.04 s, and glasses taps and swipes control the audio while locked (with about
  1 to 2 s of lag).
- Fallback if Safari ever stops working: a native iOS player (AVPlayer, background audio mode) with the
  same relay.

## Next steps (on the Mac)
1. Spike plan A: Vite + `@evenrealities/even_hub_sdk`, play `<audio>`, push lines;
   load with `evenhub qr --url http://<lan-ip>:5173`.
2. Run `spike/locked-tests` (README there) on the iPhone. Then the native hybrid tests if needed: (1) Beta build keeps setInterval + fetch alive 10 min locked,
   (2) native player keeps playing and posting anchors while locked,
   (3) drift/latency over 30 min (subtract AVAudioSession.outputLatency).
3. Native app install: Xcode + free Apple ID (7-day re-sign, Developer Mode on the iPhone),
   or $99/yr account for 1-year installs and TestFlight.

## Resuming on another machine
Start a new Claude Code session in this folder and say "read HANDOFF.md".
