import { connectRelay } from '@even-audiobook/shared';
import type { Anchor, Book, Cue } from '@even-audiobook/shared';
import { createAudioPlayer } from './audioPlayer.ts';
import { bindMediaSession } from './mediaSession.ts';
import { loadLastBookId, loadPositionSecs, savePosition } from './positionStore.ts';
import { renderBooks, renderLibraryError, renderLines, renderPlaying, renderProgress, renderStatus, showView, ui } from './view.ts';

const SAVE_INTERVAL_MS = 5_000;
const RELAY_URL = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;

const session = { book: null as Book | null, requestedBookId: '', shownIndex: -1, lastSavedMs: 0 };

async function fetchJson<T>(urlPath: string): Promise<T> {
  const response = await fetch(urlPath);
  if (!response.ok) throw new Error(`${urlPath} answered ${response.status}`);
  return (await response.json()) as T;
}

const player = createAudioPlayer(ui.audio, (anchor) => publishAnchor(anchor));

const relay = connectRelay({
  url: RELAY_URL,
  role: 'player',
  onMessage: (message) => {
    if (message.type === 'command') player.run(message.action);
  },
  onStatus: (status) => {
    renderStatus(status);
    if (status === 'open') publishAnchor(player.anchor());
  },
});

function publishAnchor(anchor: Anchor | null): void {
  if (anchor) relay.send({ type: 'anchor', anchor });
}

function saveProgress(): void {
  if (!session.book) return;
  // Until metadata loads, currentTime is the 0 left by swapping the source, not this book's position.
  if (ui.audio.readyState < ui.audio.HAVE_METADATA) return;
  savePosition(session.book.id, ui.audio.currentTime);
  session.lastSavedMs = Date.now();
}

async function openBook(book: Book): Promise<void> {
  session.requestedBookId = book.id;
  // A later tap wins even if this book's timings, or its failure, arrive after it.
  const isStillRequested = () => session.requestedBookId === book.id;
  const cues = await fetchJson<Cue[]>(`/api/books/${encodeURIComponent(book.id)}/timings`).catch((error: unknown) => {
    if (isStillRequested()) throw error;
    return null;
  });
  if (!cues || !isStillRequested()) return;
  session.book = book;
  session.shownIndex = -1;
  ui.title.textContent = book.title;
  player.load(book, cues, loadPositionSecs(book.id));
  renderLines(cues, 0);
  renderLibraryError('');
  showView('player');
}

function showLoadError(error: unknown): void {
  console.error(error);
  renderLibraryError(`Could not load from the server: ${error instanceof Error ? error.message : String(error)}`);
  showView('library');
}

function openBookOrShowError(book: Book): void {
  openBook(book).catch(showLoadError);
}

function onTimeUpdate(): void {
  renderProgress(ui.audio);
  const index = player.currentCueIndex();
  if (index !== session.shownIndex) {
    session.shownIndex = index;
    renderLines(player.cues(), index);
  }
  if (Date.now() - session.lastSavedMs > SAVE_INTERVAL_MS) saveProgress();
}

bindMediaSession(ui.audio, () => session.book?.title ?? 'even-audiobook', player.run);
ui.audio.addEventListener('timeupdate', onTimeUpdate);
ui.audio.addEventListener('seeked', onTimeUpdate);
ui.audio.addEventListener('loadedmetadata', () => renderProgress(ui.audio));
ui.audio.addEventListener('play', () => renderPlaying(true));
ui.audio.addEventListener('pause', () => {
  renderPlaying(false);
  saveProgress();
});
ui.toggle.addEventListener('click', () => player.run('toggle'));
ui.previousLine.addEventListener('click', () => player.run('previousLine'));
ui.nextLine.addEventListener('click', () => player.run('nextLine'));
ui.seek.addEventListener('input', () => { ui.audio.currentTime = Number(ui.seek.value); });
ui.back.addEventListener('click', () => {
  ui.audio.pause();
  showView('library');
});

async function start(): Promise<void> {
  const books = await fetchJson<Book[]>('/api/books');
  renderBooks(books, openBookOrShowError);
  const lastBook = books.find((book) => book.id === loadLastBookId());
  if (lastBook) return openBook(lastBook);
  showView('library');
}

start().catch(showLoadError);
