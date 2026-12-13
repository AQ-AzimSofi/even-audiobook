export type Cue = { index: number; start: number; end: number; text: string };

export type Book = { id: string; title: string };

export type Anchor = {
  bookId: string;
  playing: boolean;
  positionSecs: number;
  atMs: number;
  rate: number;
};

export type LineAction = 'previousLine' | 'nextLine' | 'replayLine';
export type PlayerAction = 'toggle' | LineAction;

export type ClientRole = 'player' | 'glasses';

export type ClientMessage =
  | { type: 'hello'; role: ClientRole }
  | { type: 'anchor'; anchor: Anchor }
  | { type: 'command'; action: PlayerAction };

export type ServerMessage =
  | { type: 'anchor'; anchor: Anchor | null }
  | { type: 'command'; action: PlayerAction; issuedMs: number };

export const PLAYER_ACTIONS: readonly PlayerAction[] = ['toggle', 'previousLine', 'nextLine', 'replayLine'];
