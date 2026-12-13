import { findCueIndex, resolveLineTarget } from '@even-audiobook/shared';
import type { Anchor, Book, Cue, LineAction, PlayerAction } from '@even-audiobook/shared';

export type AudioPlayer = {
  load: (book: Book, cues: Cue[], startSecs: number) => void;
  run: (action: PlayerAction) => void;
  anchor: () => Anchor | null;
  currentCueIndex: () => number;
  cues: () => readonly Cue[];
};

// 'playing' and 'waiting' mark when sound actually starts and stalls, so the glasses stop extrapolating while it buffers.
const ANCHOR_EVENTS = ['play', 'playing', 'waiting', 'pause', 'seeked', 'ratechange'];

// iOS rejects play() without a recent user gesture; the glasses then simply see no change.
export function startPlayback(audio: HTMLAudioElement): void {
  audio.play().catch((error: unknown) => console.warn('play() was refused', error));
}

export function audioUrl(book: Book): string {
  return `/api/books/${encodeURIComponent(book.id)}/audio`;
}

export function createAudioPlayer(audio: HTMLAudioElement, onAnchorChange: (anchor: Anchor) => void): AudioPlayer {
  const session = { book: null as Book | null, cues: [] as Cue[] };

  const anchor = (): Anchor | null => {
    if (!session.book) return null;
    const isSounding = !audio.paused && audio.readyState >= audio.HAVE_FUTURE_DATA;
    return { bookId: session.book.id, playing: isSounding, positionSecs: audio.currentTime, atMs: Date.now(), rate: audio.playbackRate };
  };

  const currentCueIndex = () => findCueIndex(session.cues, audio.currentTime);

  const moveByLine = (action: LineAction) => {
    if (session.cues.length === 0) return;
    audio.currentTime = session.cues[resolveLineTarget(session.cues, currentCueIndex(), action)].start;
  };

  const actions: Record<PlayerAction, () => void> = {
    toggle: () => {
      if (audio.paused) return startPlayback(audio);
      audio.pause();
    },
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
    run: (action) => {
      if (!session.book) return;
      actions[action]();
    },
    anchor,
    currentCueIndex,
    cues: () => session.cues,
  };
}
