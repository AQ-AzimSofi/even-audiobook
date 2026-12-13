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

// A player sends its current state right after every hello, including reconnects: the Safari player its anchor,
// a reader its lines, or lines: null when it is not reading (so a reader that died mid-sentence is cleared when it returns).
// Glasses commands go to the player the glasses follow: the last to send lines or a playing anchor, or any anchor while
// no lines are shown. A socket that only said hello never receives them.
export type ClientMessage =
  | { type: 'hello'; role: ClientRole }
  | { type: 'anchor'; anchor: Anchor }
  // null when the reader stops, so the glasses do not keep a closed book's sentence
  | { type: 'lines'; lines: Lines | null }
  | { type: 'command'; action: PlayerAction }
  // Sent every 15 s: yomi-sapo's API Gateway relay never pings, and drops a client silent for 45 s.
  | { type: 'keepalive' };

export type ServerMessage =
  | { type: 'anchor'; anchor: Anchor | null }
  | { type: 'lines'; lines: Lines | null }
  | { type: 'command'; action: PlayerAction; issuedMs: number };

export const PLAYER_ACTIONS: readonly PlayerAction[] = ['toggle', 'previousLine', 'nextLine', 'replayLine'];
