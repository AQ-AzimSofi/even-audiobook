import type { Anchor, Cue, LineAction } from './protocol.ts';

const LINE_OFFSETS: Record<LineAction, number> = { previousLine: -1, replayLine: 0, nextLine: 1 };

export function computePositionSecs(anchor: Anchor, nowMs: number): number {
  if (!anchor.playing) return anchor.positionSecs;
  return anchor.positionSecs + ((nowMs - anchor.atMs) / 1000) * anchor.rate;
}

// The last cue that has started stays on screen through the silence that follows it.
export function findCueIndex(cues: readonly Cue[], timeSecs: number): number {
  if (cues.length === 0) return -1;
  const search = (low: number, high: number): number => {
    if (low >= high) return low;
    const mid = (low + high + 1) >> 1;
    return cues[mid].start <= timeSecs ? search(mid, high) : search(low, mid - 1);
  };
  return search(0, cues.length - 1);
}

export function resolveLineTarget(cues: readonly Cue[], currentIndex: number, action: LineAction): number {
  if (cues.length === 0) throw new Error('resolveLineTarget needs at least one cue');
  const target = currentIndex + LINE_OFFSETS[action];
  return Math.max(0, Math.min(target, cues.length - 1));
}
