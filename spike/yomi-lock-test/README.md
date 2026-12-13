# yomi-sapo lock test

Checks which of yomi-sapo's playback patterns keep going on a locked iPhone, before changing yomi-sapo.

| Mode | Copies | Question |
| --- | --- | --- |
| 1. TTS now | `useAudioBook` TTS path: a new `Audio` per sentence, started from `ended` after a fetch | Does iOS let a new element start while locked? |
| 2. TTS one element | One element for the session, next clip prefetched and swapped in | Does reusing the element fix it? |
| 3. Recording now | `useAudioBook` narration path: pause at the cue end, seek, `play()` | Does pausing between sentences stop playback while locked? |

```sh
CLIPS_DIR=/path/to/clips PORT=8788 node server.mjs
```

`CLIPS_DIR` holds `clip000.mp3`... (short TTS-like clips) and `book.m4a`. The page logs each sentence start, refused `play()` calls and a tick every 2 s to `events.jsonl`.
