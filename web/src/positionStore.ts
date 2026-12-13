const POSITION_PREFIX = 'even-audiobook:position:';
const LAST_BOOK_KEY = 'even-audiobook:last-book';

// Storage can be missing or full in private browsing; losing a resume point is acceptable there.
function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Resume points are a convenience; playback works without them.
  }
}

export function loadPositionSecs(bookId: string): number {
  return Number(readStorage(POSITION_PREFIX + bookId) ?? 0);
}

export function savePosition(bookId: string, positionSecs: number): void {
  writeStorage(POSITION_PREFIX + bookId, positionSecs.toFixed(1));
  writeStorage(LAST_BOOK_KEY, bookId);
}

export function loadLastBookId(): string | null {
  return readStorage(LAST_BOOK_KEY);
}
