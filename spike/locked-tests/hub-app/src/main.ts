import {
  CreateStartUpPageContainer,
  OsEventTypeList,
  TextContainerProperty,
  TextContainerUpgrade,
  waitForEvenAppBridge,
  type EvenAppBridge,
  type EvenHubEvent,
} from '@evenrealities/even_hub_sdk';

type Anchor = { playing: boolean; position_secs: number; at_ms: number; rate: number };

const RELAY_URL: string = import.meta.env.VITE_RELAY_URL;
const LINE_SECS = 5;
const POLL_MS = 500;
const TICK_MS = 5000;
const LINE_CONTAINER = { containerID: 1, containerName: 'line' };

const COMMAND_BY_EVENT = new Map<OsEventTypeList, string>([
  [OsEventTypeList.CLICK_EVENT, 'toggle'],
  [OsEventTypeList.SCROLL_TOP_EVENT, 'previoustrack'],
  [OsEventTypeList.SCROLL_BOTTOM_EVENT, 'nexttrack'],
]);

const LIFECYCLE_EVENTS = new Map<OsEventTypeList, string>([
  [OsEventTypeList.FOREGROUND_ENTER_EVENT, 'foreground_enter'],
  [OsEventTypeList.FOREGROUND_EXIT_EVENT, 'foreground_exit'],
  [OsEventTypeList.ABNORMAL_EXIT_EVENT, 'abnormal_exit'],
  [OsEventTypeList.SYSTEM_EXIT_EVENT, 'system_exit'],
]);

const stats = { anchor: null as Anchor | null, shownLine: -1, pollsOk: 0, pollsFailed: 0, updatesSent: 0 };

function postJson(urlPath: string, body: object): Promise<Response | null> {
  return fetch(`${RELAY_URL}${urlPath}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }).catch(() => null);
}

function logEvent(kind: string, extra: object = {}): void {
  postJson('/api/log', { page: 'hub', kind, client_ms: Date.now(), ...extra });
}

function computePositionSecs(anchor: Anchor, now_ms: number): number {
  if (!anchor.playing) return anchor.position_secs;
  return anchor.position_secs + ((now_ms - anchor.at_ms) / 1000) * anchor.rate;
}

function formatClock(total_secs: number): string {
  const minutes = Math.floor(total_secs / 60);
  const seconds = Math.floor(total_secs % 60);
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function renderLine(bridge: EvenAppBridge): void {
  if (!stats.anchor) return;
  const position_secs = computePositionSecs(stats.anchor, Date.now());
  const line = Math.floor(position_secs / LINE_SECS);
  if (line === stats.shownLine) return;
  stats.shownLine = line;
  stats.updatesSent += 1;
  const state = stats.anchor.playing ? 'playing' : 'paused';
  bridge.textContainerUpgrade(new TextContainerUpgrade({
    ...LINE_CONTAINER,
    content: `Line ${line + 1}\n${formatClock(position_secs)}  ${state}\n\nswipe up/down: line\ntap: play/pause`,
  }));
}

async function pollAnchor(bridge: EvenAppBridge): Promise<void> {
  try {
    const response = await fetch(`${RELAY_URL}/api/anchor`, { cache: 'no-store' });
    stats.anchor = await response.json();
    stats.pollsOk += 1;
  } catch {
    stats.pollsFailed += 1;
  }
  renderLine(bridge);
  setTimeout(() => pollAnchor(bridge), POLL_MS);
}

// CLICK_EVENT is 0, and the host can omit a zero-valued field, so a sysEvent without eventType is a click.
function readEventType(event: EvenHubEvent): OsEventTypeList | undefined {
  if (event.textEvent) return event.textEvent.eventType ?? OsEventTypeList.CLICK_EVENT;
  if (event.sysEvent) return event.sysEvent.eventType ?? OsEventTypeList.CLICK_EVENT;
  return undefined;
}

function handleGlassesEvent(event: EvenHubEvent): void {
  const eventType = readEventType(event);
  if (eventType === undefined) return;
  const lifecycle = LIFECYCLE_EVENTS.get(eventType);
  if (lifecycle) return logEvent('lifecycle', { detail: lifecycle });
  const action = COMMAND_BY_EVENT.get(eventType);
  if (!action) return;
  logEvent('glasses_input', { detail: action });
  postJson('/api/command', { action });
}

async function main(): Promise<void> {
  const bridge = await waitForEvenAppBridge();
  await bridge.createStartUpPageContainer(new CreateStartUpPageContainer({
    containerTotalNum: 1,
    textObject: [new TextContainerProperty({
      ...LINE_CONTAINER,
      xPosition: 0,
      yPosition: 0,
      width: 576,
      height: 288,
      paddingLength: 12,
      isEventCapture: 1,
      content: 'Waiting for the Safari player...',
    })],
  }));
  bridge.onEvenHubEvent(handleGlassesEvent);
  logEvent('start', { detail: RELAY_URL });
  setInterval(() => logEvent('tick', {
    line: stats.shownLine + 1,
    updates_sent: stats.updatesSent,
    polls_ok: stats.pollsOk,
    polls_failed: stats.pollsFailed,
  }), TICK_MS);
  pollAnchor(bridge);
}

main();
