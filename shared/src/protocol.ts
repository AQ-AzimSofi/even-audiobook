export type Cue = { index: number; start: number; end: number; text: string };

export type Book = { id: string; title: string };

export type Anchor = {
  bookId: string;
  playing: boolean;
  positionSecs: number;
  atMs: number;
  rate: number;
};

// Sent by a reader that plays sentence by sentence (yomi-sapo), so the glasses show its text
// directly instead of working it out from an audio position and a timings file.
export type Lines = { previous: string; current: string; next: string };

export type LineAction = 'previousLine' | 'nextLine' | 'replayLine';
export type PlayerAction = 'toggle' | LineAction;

export type ClientRole = 'player' | 'glasses';

// A player sends its current state (an anchor, or lines while reading) right after every hello,
// including reconnects: the relay sends glasses commands to the player that spoke last, not to one that only said hello.
export type ClientMessage =
  | { type: 'hello'; role: ClientRole }
  | { type: 'anchor'; anchor: Anchor }
  // null when the reader stops, so the glasses do not keep a closed book's sentence
  | { type: 'lines'; lines: Lines | null }
  | { type: 'command'; action: PlayerAction };

export type ServerMessage =
  | { type: 'anchor'; anchor: Anchor | null }
  | { type: 'lines'; lines: Lines | null }
  | { type: 'command'; action: PlayerAction; issuedMs: number };

export const PLAYER_ACTIONS: readonly PlayerAction[] = ['toggle', 'previousLine', 'nextLine', 'replayLine'];
