import { OsEventTypeList, waitForEvenAppBridge } from '@evenrealities/even_hub_sdk';
import type { EvenAppBridge, EvenHubEvent } from '@evenrealities/even_hub_sdk';
import { computePositionSecs, connectRelay, findCueIndex, resolveLineTarget } from '@even-audiobook/shared';
import type { Anchor, Cue, Lines, PlayerAction, RelayConnection, ServerMessage } from '@even-audiobook/shared';
import { createDisplay, screenForCue, screenForLines, screenForMessage, showScreen } from './display.ts';

const RELAY_ORIGIN: string = import.meta.env.VITE_RELAY_ORIGIN ?? '';
const RELAY_TOKEN: string = import.meta.env.VITE_RELAY_TOKEN ?? '';
const TICK_MS = 250;
// A swipe moves the text at once; the player's anchor replaces this guess as soon as it arrives.
const OPTIMISTIC_HOLD_MS = 3_000;
const CUE_RETRY_MS = 5_000;

const ACTION_BY_EVENT = new Map<OsEventTypeList, PlayerAction>([
  [OsEventTypeList.CLICK_EVENT, 'toggle'],
  [OsEventTypeList.SCROLL_TOP_EVENT, 'previousLine'],
  [OsEventTypeList.SCROLL_BOTTOM_EVENT, 'nextLine'],
  [OsEventTypeList.DOUBLE_CLICK_EVENT, 'replayLine'],
]);

const state = {
  anchor: null as Anchor | null,
  // Set while a sentence-by-sentence reader (yomi-sapo) is playing; the relay clears it when the Safari player takes over.
  lines: null as Lines | null,
  loaded: { bookId: '', cues: [] as Cue[] },
  requestingBookId: '',
  failure: null as { bookId: string; retryAtMs: number } | null,
  override: null as { index: number; untilMs: number } | null,
  isRelayOpen: false,
};

const withToken = (urlPath: string) => `${urlPath}?token=${encodeURIComponent(RELAY_TOKEN)}`;

async function fetchCues(bookId: string): Promise<void> {
  state.requestingBookId = bookId;
  try {
    const response = await fetch(withToken(`${RELAY_ORIGIN}/api/books/${encodeURIComponent(bookId)}/timings`));
    if (!response.ok) throw new Error(`timings answered ${response.status}`);
    const cues = (await response.json()) as Cue[];
    if (state.anchor?.bookId !== bookId) return;
    state.loaded = { bookId, cues };
    state.failure = null;
  } catch (error) {
    console.error(error);
    state.failure = { bookId, retryAtMs: Date.now() + CUE_RETRY_MS };
  } finally {
    if (state.requestingBookId === bookId) state.requestingBookId = '';
  }
}

// Runs on every tick, so a failed or superseded load is retried without waiting for the player's next anchor.
function requestCuesIfNeeded(): void {
  const bookId = state.anchor?.bookId;
  if (!bookId || state.loaded.bookId === bookId || state.requestingBookId === bookId) return;
  const isWaitingToRetry = state.failure?.bookId === bookId && Date.now() < state.failure.retryAtMs;
  if (isWaitingToRetry) return;
  void fetchCues(bookId);
}

// Text from another book never shows under this anchor, even while its own text is still loading.
function cuesForAnchor(): readonly Cue[] {
  return state.loaded.bookId === state.anchor?.bookId ? state.loaded.cues : [];
}

function displayedCueIndex(cues: readonly Cue[], nowMs: number): number {
  if (state.override && nowMs < state.override.untilMs) return state.override.index;
  if (!state.anchor) return -1;
  return findCueIndex(cues, computePositionSecs(state.anchor, nowMs));
}

function render(bridge: EvenAppBridge): Promise<void> {
  if (state.lines) return showScreen(bridge, screenForLines(state.lines));
  if (!state.anchor) {
    return showScreen(bridge, screenForMessage(state.isRelayOpen ? 'Play a book in yomi-sapo or the Safari player.' : 'Connecting to the player...'));
  }
  const cues = cuesForAnchor();
  if (cues.length === 0) return showScreen(bridge, screenForMessage('Loading the book text...'));
  return showScreen(bridge, screenForCue(cues, displayedCueIndex(cues, Date.now())));
}

function refresh(bridge: EvenAppBridge): void {
  requestCuesIfNeeded();
  void render(bridge);
}

function onRelayMessage(bridge: EvenAppBridge, message: ServerMessage): void {
  if (message.type === 'lines') {
    state.lines = message.lines;
    refresh(bridge);
    return;
  }
  if (message.type !== 'anchor') return;
  state.anchor = message.anchor;
  state.override = null;
  refresh(bridge);
}

// CLICK_EVENT is 0, and the host can omit a zero-valued field, so an event without eventType is a click.
function readEventType(event: EvenHubEvent): OsEventTypeList | undefined {
  const itemEvent = event.textEvent ?? event.sysEvent;
  if (!itemEvent) return undefined;
  return itemEvent.eventType ?? OsEventTypeList.CLICK_EVENT;
}

function onGlassesInput(bridge: EvenAppBridge, relay: RelayConnection, event: EvenHubEvent): void {
  const eventType = readEventType(event);
  const action = eventType === undefined ? undefined : ACTION_BY_EVENT.get(eventType);
  if (!action) return;
  relay.send({ type: 'command', action });
  const cues = cuesForAnchor();
  if (action === 'toggle' || cues.length === 0) return;
  const nowMs = Date.now();
  state.override = { index: resolveLineTarget(cues, displayedCueIndex(cues, nowMs), action), untilMs: nowMs + OPTIMISTIC_HOLD_MS };
  void render(bridge);
}

async function main(): Promise<void> {
  const bridge = await waitForEvenAppBridge();
  await createDisplay(bridge);
  if (!RELAY_ORIGIN || !RELAY_TOKEN) {
    await showScreen(bridge, screenForMessage('This build has no relay address. Pack it with npm run pack.'));
    return;
  }
  const relay = connectRelay({
    url: withToken(`${RELAY_ORIGIN.replace(/^http/, 'ws')}/ws`),
    role: 'glasses',
    onMessage: (message) => onRelayMessage(bridge, message),
    onStatus: (status) => {
      state.isRelayOpen = status === 'open';
      void render(bridge);
    },
  });
  bridge.onEvenHubEvent((event) => onGlassesInput(bridge, relay, event));
  setInterval(() => refresh(bridge), TICK_MS);
}

main().catch((error: unknown) => console.error('glasses app stopped', error));
