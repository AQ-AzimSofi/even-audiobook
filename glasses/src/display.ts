import { CreateStartUpPageContainer, TextContainerProperty, TextContainerUpgrade } from '@evenrealities/even_hub_sdk';
import type { EvenAppBridge } from '@evenrealities/even_hub_sdk';
import type { Cue } from '@even-audiobook/shared';

// The canvas is 576 x 288. Neighbouring lines are cut to one row so the current line keeps most of the space.
const NEIGHBOUR_MAX_CHARS = 30;
const DIM = 1;
const BRIGHT = 4;

const SLOTS = {
  previous: { containerID: 1, containerName: 'previous', yPosition: 4, height: 48, textColor: DIM },
  current: { containerID: 2, containerName: 'current', yPosition: 56, height: 176, textColor: BRIGHT },
  next: { containerID: 3, containerName: 'next', yPosition: 236, height: 48, textColor: DIM },
} as const;

type SlotName = keyof typeof SLOTS;
type Screen = Record<SlotName, string>;

const shown: Screen = { previous: '', current: '', next: '' };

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
  await bridge.createStartUpPageContainer(new CreateStartUpPageContainer({ containerTotalNum: textObject.length, textObject }));
}

// Only slots whose text changed are sent, so a line change costs at most three small Bluetooth messages.
export async function showScreen(bridge: EvenAppBridge, screen: Screen): Promise<void> {
  const changed = (Object.keys(SLOTS) as SlotName[]).filter((name) => shown[name] !== screen[name]);
  await Promise.all(changed.map((name) => {
    shown[name] = screen[name];
    const { containerID, containerName } = SLOTS[name];
    return bridge.textContainerUpgrade(new TextContainerUpgrade({ containerID, containerName, content: screen[name] || ' ' }));
  }));
}
