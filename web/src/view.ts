import type { Book, Cue, RelayStatus } from '@even-audiobook/shared';

function byId<T extends Element = HTMLElement>(id: string): T {
  const element = document.querySelector<T>(`#${id}`);
  if (!element) throw new Error(`Missing #${id} in index.html`);
  return element;
}

export const ui = {
  library: byId('library'),
  books: byId<HTMLUListElement>('books'),
  libraryEmpty: byId('library-empty'),
  libraryError: byId('library-error'),
  player: byId('player'),
  back: byId<HTMLButtonElement>('back'),
  status: byId('status'),
  title: byId('title'),
  linePrev: byId('line-prev'),
  lineCurrent: byId('line-current'),
  lineNext: byId('line-next'),
  seek: byId<HTMLInputElement>('seek'),
  elapsed: byId('elapsed'),
  total: byId('total'),
  lineCount: byId('line-count'),
  previousLine: byId<HTMLButtonElement>('previous-line'),
  toggle: byId<HTMLButtonElement>('toggle'),
  nextLine: byId<HTMLButtonElement>('next-line'),
  iconPlay: byId<SVGSVGElement>('icon-play'),
  iconPause: byId<SVGSVGElement>('icon-pause'),
  audio: byId<HTMLAudioElement>('audio'),
};

const STATUS_LABELS: Record<RelayStatus, string> = { connecting: 'connecting', open: 'glasses link on', closed: 'glasses link off' };

export function formatClock(totalSecs: number): string {
  const safeSecs = Number.isFinite(totalSecs) ? Math.max(0, Math.floor(totalSecs)) : 0;
  const hours = Math.floor(safeSecs / 3600);
  const minutes = Math.floor((safeSecs % 3600) / 60);
  const seconds = String(safeSecs % 60).padStart(2, '0');
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}` : `${minutes}:${seconds}`;
}

export function showView(view: 'library' | 'player'): void {
  ui.library.hidden = view !== 'library';
  ui.player.hidden = view !== 'player';
}

export function renderLibraryError(message: string): void {
  ui.libraryError.hidden = message === '';
  ui.libraryError.textContent = message;
}

export function renderBooks(books: Book[], onPick: (book: Book) => void): void {
  ui.libraryEmpty.hidden = books.length > 0;
  ui.books.replaceChildren(...books.map((book) => {
    const item = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = book.title;
    button.addEventListener('click', () => onPick(book));
    item.append(button);
    return item;
  }));
}

export function renderLines(cues: readonly Cue[], index: number): void {
  ui.linePrev.textContent = cues[index - 1]?.text ?? '';
  ui.lineCurrent.textContent = cues[index]?.text ?? '';
  ui.lineNext.textContent = cues[index + 1]?.text ?? '';
  ui.lineCount.textContent = cues.length > 0 ? `${index + 1} / ${cues.length}` : '';
}

export function renderProgress(audio: HTMLAudioElement): void {
  ui.seek.max = String(Math.floor(audio.duration || 0));
  ui.seek.value = String(Math.floor(audio.currentTime));
  ui.elapsed.textContent = formatClock(audio.currentTime);
  ui.total.textContent = formatClock(audio.duration);
}

export function renderPlaying(isPlaying: boolean): void {
  ui.iconPlay.toggleAttribute('hidden', isPlaying);
  ui.iconPause.toggleAttribute('hidden', !isPlaying);
  ui.toggle.setAttribute('aria-label', isPlaying ? 'Pause' : 'Play');
}

export function renderStatus(status: RelayStatus): void {
  ui.status.dataset.status = status;
  ui.status.textContent = STATUS_LABELS[status];
}
