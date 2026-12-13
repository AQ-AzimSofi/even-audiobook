import fs from 'node:fs';
import path from 'node:path';
import type { Book, Cue } from '@even-audiobook/shared';

export type BookFiles = Book & { audioPath: string; timingsPath: string };

const AUDIO_EXTENSIONS = ['.m4a', '.m4b', '.mp3', '.aac', '.wav'];
const TIMINGS_SUFFIX = '.timings.json';

function findFile(dir: string, matches: (fileName: string) => boolean): string | undefined {
  const fileName = fs.readdirSync(dir).find(matches);
  return fileName ? path.join(dir, fileName) : undefined;
}

function readBookFolder(libraryDir: string, folderName: string): BookFiles | undefined {
  const dir = path.join(libraryDir, folderName);
  if (!fs.statSync(dir).isDirectory()) return undefined;
  const audioPath = findFile(dir, (name) => AUDIO_EXTENSIONS.includes(path.extname(name).toLowerCase()));
  const timingsPath = findFile(dir, (name) => name.endsWith(TIMINGS_SUFFIX));
  if (!audioPath || !timingsPath) return undefined;
  return { id: folderName, title: folderName, audioPath, timingsPath };
}

// One folder per book, holding one audio file and the *.timings.json yomi-sapo wrote for it.
export function scanLibrary(libraryDir: string): BookFiles[] {
  return fs
    .readdirSync(libraryDir)
    .map((folderName) => readBookFolder(libraryDir, folderName))
    .filter((book): book is BookFiles => book !== undefined);
}

function isCue(value: unknown): value is Cue {
  if (typeof value !== 'object' || value === null) return false;
  const cue = value as Record<string, unknown>;
  return typeof cue.start === 'number' && typeof cue.end === 'number' && typeof cue.text === 'string';
}

export function readCues(book: BookFiles): Cue[] {
  const parsed: unknown = JSON.parse(fs.readFileSync(book.timingsPath, 'utf8'));
  if (!Array.isArray(parsed) || !parsed.every(isCue)) throw new Error(`Not a timings file: ${book.timingsPath}`);
  return parsed;
}
