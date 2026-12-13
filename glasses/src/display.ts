import { CreateStartUpPageContainer, StartUpPageCreateResult, TextContainerProperty, TextContainerUpgrade } from '@evenrealities/even_hub_sdk';
import type { EvenAppBridge } from '@evenrealities/even_hub_sdk';
import type { Cue, Lines } from '@even-audiobook/shared';

// The canvas is 576 x 288. Neighbouring lines are cut to one row so the current line keeps most of the space.
const NEIGHBOUR_MAX_CHARS = 30;
const DIM = 1;
const BRIGHT = 4;
// The SDK has no timeout of its own; a reply lost during a Bluetooth reconnect would otherwise block the slot for good.
const SEND_TIMEOUT_MS = 2_000;

const SLOTS = {
  previous: { containerID: 1, containerName: 'previous', yPosition: 4, height: 48, textColor: DIM },
  current: { containerID: 2, containerName: 'current', yPosition: 56, height: 176, textColor: BRIGHT },
  next: { containerID: 3, containerName: 'next', yPosition: 236, height: 48, textColor: DIM },
} as const;

type SlotName = keyof typeof SLOTS;
type Screen = Record<SlotName, string>;

// null means the glasses may show anything: a send failed or timed out and could still have been applied late.
const shown: Record<SlotName, string | null> = { previous: '', current: '', next: '' };
const inFlight = new Set<SlotName>();

function truncate(text: string, maxChars: number): string {
  const characters = Array.from(text);
  return characters.length > maxChars ? `${characters.slice(0, maxChars - 1).join('')}…` : text;
}

export function screenForCue(cues: readonly Cue[], index: number): Screen {
  return {
    previous: truncate(cues[index - 1]?.text ?? '', NEIGHBOUR_MAX_CHARS),
    current: cues[index]?.text ?? '',
    next: truncate(cues[index + 1]?.text ?? '', NEIGHBOUR_MAX_CHARS),
  };
}

export function screenForLines(lines: Lines): Screen {
  return {
    previous: truncate(lines.previous, NEIGHBOUR_MAX_CHARS),
    current: lines.current,
    next: truncate(lines.next, NEIGHBOUR_MAX_CHARS),
  };
}

export function screenForMessage(message: string): Screen {
  return { previous: '', current: message, next: '' };
}

export async function createDisplay(bridge: EvenAppBridge): Promise<void> {
  const textObject = (Object.keys(SLOTS) as SlotName[]).map((name) => new TextContainerProperty({
    ...SLOTS[name],
    xPosition: 8,
    width: 560,
    content: ' ',
    isEventCapture: name === 'current' ? 1 : 0,
  }));
  const result = await bridge.createStartUpPageContainer(new CreateStartUpPageContainer({ containerTotalNum: textObject.length, textObject }));
  if (result !== StartUpPageCreateResult.success) throw new Error(`Glasses refused the page layout: ${StartUpPageCreateResult[result]}`);
}

async function sendSlot(bridge: EvenAppBridge, name: SlotName, text: string): Promise<void> {
  const { containerID, containerName } = SLOTS[name];
  inFlight.add(name);
  shown[name] = null;
  try {
    const timedOut = new Promise<boolean>((resolve) => setTimeout(() => resolve(false), SEND_TIMEOUT_MS));
    const upgrade = bridge.textContainerUpgrade(new TextContainerUpgrade({ containerID, containerName, content: text || ' ' }));
    const isApplied = await Promise.race([upgrade, timedOut]);
    if (isApplied) shown[name] = text;
  } catch (error) {
    console.error('textContainerUpgrade failed', error);
  } finally {
    inFlight.delete(name);
  }
}

// Only slots whose text changed are sent, so a line change costs at most three small Bluetooth messages.
// A slot is marked shown only once the glasses accept it, and is not resent while a send is pending,
// so a failed send is retried by the next tick instead of being lost.
export async function showScreen(bridge: EvenAppBridge, screen: Screen): Promise<void> {
  const changed = (Object.keys(SLOTS) as SlotName[]).filter((name) => !inFlight.has(name) && shown[name] !== screen[name]);
  await Promise.all(changed.map((name) => sendSlot(bridge, name, screen[name])));
}
