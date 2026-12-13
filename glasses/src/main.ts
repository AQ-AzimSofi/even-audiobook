import { OsEventTypeList, waitForEvenAppBridge } from '@evenrealities/even_hub_sdk';
import type { EvenAppBridge, EvenHubEvent } from '@evenrealities/even_hub_sdk';
import { computePositionSecs, connectRelay, findCueIndex, resolveLineTarget } from '@even-audiobook/shared';
import type { Anchor, Cue, PlayerAction, RelayConnection, ServerMessage } from '@even-audiobook/shared';
import { createDisplay, screenForCue, screenForMessage, showScreen } from './display.ts';

const RELAY_ORIGIN: string = import.meta.env.VITE_RELAY_ORIGIN ?? '';
const RELAY_TOKEN: string = import.meta.env.VITE_RELAY_TOKEN ?? '';
const TICK_MS = 250;
// A swipe moves the text at once; the player's anchor replaces this guess as soon as it arrives.
const OPTIMISTIC_HOLD_MS = 3_000;

const ACTION_BY_EVENT = new Map<OsEventTypeList, PlayerAction>([
  [OsEventTypeList.CLICK_EVENT, 'toggle'],
  [OsEventTypeList.SCROLL_TOP_EVENT, 'previousLine'],
  [OsEventTypeList.SCROLL_BOTTOM_EVENT, 'nextLine'],
  [OsEventTypeList.DOUBLE_CLICK_EVENT, 'replayLine'],
]);

const state = {
  anchor: null as Anchor | null,
  cues: [] as Cue[],
  cuesBookId: '',
  override: null as { index: number; untilMs: number } | null,
  isRelayOpen: false,
};

const withToken = (urlPath: string) => `${urlPath}?token=${encodeURIComponent(RELAY_TOKEN)}`;

async function loadCues(bookId: string): Promise<void> {
  if (state.cuesBookId === bookId) return;
  state.cuesBookId = bookId;
  try {
    const response = await fetch(withToken(`${RELAY_ORIGIN}/api/books/${encodeURIComponent(bookId)}/timings`));
    if (!response.ok) throw new Error(`timings answered ${response.status}`);
    state.cues = (await response.json()) as Cue[];
  } catch (error) {
    state.cuesBookId = '';
    console.error(error);
  }
}

function displayedCueIndex(nowMs: number): number {
  if (state.override && nowMs < state.override.untilMs) return state.override.index;
  if (!state.anchor) return -1;
  return findCueIndex(state.cues, computePositionSecs(state.anchor, nowMs));
}

function render(bridge: EvenAppBridge): Promise<void> {
  if (!state.anchor) {
    return showScreen(bridge, screenForMessage(state.isRelayOpen ? 'Play a book in the Safari player.' : 'Connecting to the player...'));
  }
  if (state.cues.length === 0) return showScreen(bridge, screenForMessage('Loading the book text...'));
  return showScreen(bridge, screenForCue(state.cues, displayedCueIndex(Date.now())));
}

function onRelayMessage(bridge: EvenAppBridge, message: ServerMessage): void {
  if (message.type !== 'anchor') return;
  state.anchor = message.anchor;
  state.override = null;
  if (message.anchor) void loadCues(message.anchor.bookId).then(() => render(bridge));
  void render(bridge);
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
  if (action === 'toggle' || state.cues.length === 0) return;
  const nowMs = Date.now();
  state.override = { index: resolveLineTarget(state.cues, displayedCueIndex(nowMs), action), untilMs: nowMs + OPTIMISTIC_HOLD_MS };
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
  setInterval(() => void render(bridge), TICK_MS);
}

main().catch((error: unknown) => console.error('glasses app stopped', error));
