import { findCueIndex, resolveLineTarget } from '@even-audiobook/shared';
import type { Anchor, Book, Cue, LineAction, PlayerAction } from '@even-audiobook/shared';

export type AudioPlayer = {
  load: (book: Book, cues: Cue[], startSecs: number) => void;
  run: (action: PlayerAction) => void;
  anchor: () => Anchor | null;
  currentCueIndex: () => number;
  cues: () => readonly Cue[];
};

const ANCHOR_EVENTS = ['play', 'pause', 'seeked', 'ratechange'];

export function audioUrl(book: Book): string {
  return `/api/books/${encodeURIComponent(book.id)}/audio`;
}

export function createAudioPlayer(audio: HTMLAudioElement, onAnchorChange: (anchor: Anchor) => void): AudioPlayer {
  const session = { book: null as Book | null, cues: [] as Cue[] };

  const anchor = (): Anchor | null => {
    if (!session.book) return null;
    return { bookId: session.book.id, playing: !audio.paused, positionSecs: audio.currentTime, atMs: Date.now(), rate: audio.playbackRate };
  };

  const currentCueIndex = () => findCueIndex(session.cues, audio.currentTime);

  const moveByLine = (action: LineAction) => {
    if (session.cues.length === 0) return;
    audio.currentTime = session.cues[resolveLineTarget(session.cues, currentCueIndex(), action)].start;
  };

  const actions: Record<PlayerAction, () => void> = {
    toggle: () => (audio.paused ? void audio.play() : audio.pause()),
    previousLine: () => moveByLine('previousLine'),
    nextLine: () => moveByLine('nextLine'),
    replayLine: () => moveByLine('replayLine'),
  };

  ANCHOR_EVENTS.forEach((name) => audio.addEventListener(name, () => {
    const current = anchor();
    if (current) onAnchorChange(current);
  }));

  return {
    load: (book, cues, startSecs) => {
      session.book = book;
      session.cues = cues;
      audio.src = audioUrl(book);
      audio.addEventListener('loadedmetadata', () => { audio.currentTime = startSecs; }, { once: true });
    },
    run: (action) => actions[action](),
    anchor,
    currentCueIndex,
    cues: () => session.cues,
  };
}
