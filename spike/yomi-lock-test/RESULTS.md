# Results (2026-12-13, iPhone, Safari, locked)

| Mode | Locked for | Sentences started while locked | Refused `play()` | Gap between sentence starts |
| --- | --- | --- | --- | --- |
| 1. TTS now (new element per sentence) | 130 s | 23 | 0 | 5.8 s |
| 2. TTS one reused element, prefetched | 67 s | 13 | 0 | 5.5 s |
| 3. Recording now (pause, seek, play) | 35 s | 6 | 0 | 6.1 s |

Clips are 5 s long, so the gap minus 5 s is the silence between sentences: about 0.8 s, 0.5 s and 1.1 s.

## What it means

- Locking does not stop any of yomi-sapo's current playback patterns. iOS let every new sentence start.
- The problem is smoothness, not locking. Each pattern leaves a short silence at every sentence boundary.
  - Mode 1 waits for the clip fetch after the previous one ends.
  - Mode 3 pauses at the cue end, then seeks and calls `play()` again, which costs about 1 s.
- The cut-off words heard in the test come from the test clips, which are cut every 5 s regardless of words. Real TTS clips are whole sentences.

## For yomi-sapo

- Recordings: play continuously and follow the current cue by `currentTime`, instead of pausing at each cue end.
- TTS: start fetching the next clip before the current one ends (the existing prefetch), and keep one element.
- Add Media Session handlers so the lock screen and AirPods can pause, resume and skip.
