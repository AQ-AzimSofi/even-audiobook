# Results (2026-12-13, iPhone, Safari, locked)

| Mode | Locked for | Sentences started while locked | Refused `play()` | Gap between sentence starts |
| --- | --- | --- | --- | --- |
| 1. TTS now (new element per sentence) | 130 s | 23 | 0 | 5.8 s |
| 2. TTS one reused element, prefetched | 67 s | 13 | 0 | 5.5 s |
| 3. Recording now (pause, seek, play) | 35 s | 6 | 0 | 6.1 s |

Clips are 5 s long, so the gap minus 5 s is the time lost per sentence boundary: about 0.8 s, 0.5 s and 1.1 s.
In modes 1 and 2 that is silence. In mode 3 it is partly silence (pause, seek, `play()`) and partly repeated audio: the cue end is noticed on `timeupdate`, a few times a second, so playback overruns the boundary and the seek replays the overrun.

## What it means

- Locking did not stop any of the three patterns. iOS let every new sentence start.
- Every mode also had Media Session metadata and handlers set, which yomi-sapo does not have today. So this shows the patterns survive locking with a Media Session, not yomi-sapo exactly as it is.
- The problem is smoothness, not locking. Each pattern leaves a short silence at every sentence boundary.
  - Mode 1 waits for the clip fetch after the previous one ends.
  - Mode 3 pauses at the cue end, then seeks and calls `play()` again, and replays the overrun.
- The cut-off words heard in the test come from the test clips, which are cut every 5 s regardless of words. Real TTS clips are whole sentences.

## For yomi-sapo

- Recordings: play continuously and follow the current cue by `currentTime`, instead of pausing at each cue end.
- TTS: start fetching the next clip before the current one ends (the existing prefetch), and keep one element.
- Add Media Session handlers so the lock screen and AirPods can pause, resume and skip.
