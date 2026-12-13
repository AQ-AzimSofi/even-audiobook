import type { PlayerAction } from '@even-audiobook/shared';
import { startPlayback } from './audioPlayer.ts';

const MEDIA_ACTIONS: [MediaSessionAction, PlayerAction | 'play' | 'pause'][] = [
  ['play', 'play'],
  ['pause', 'pause'],
  ['previoustrack', 'previousLine'],
  ['nexttrack', 'nextLine'],
];

// iOS ignores handlers registered before playback starts, so this runs on every 'playing' event.
// Previous and next track move by one line, which is what AirPods double and triple presses send.
export function bindMediaSession(audio: HTMLAudioElement, getTitle: () => string, run: (action: PlayerAction) => void): void {
  if (!('mediaSession' in navigator)) return;
  const session = navigator.mediaSession;
  audio.addEventListener('playing', () => {
    session.metadata = new MediaMetadata({ title: getTitle(), artist: 'even-audiobook' });
    MEDIA_ACTIONS.forEach(([mediaAction, action]) => {
      session.setActionHandler(mediaAction, () => {
        if (action === 'play') return startPlayback(audio);
        if (action === 'pause') return audio.pause();
        run(action);
      });
    });
    session.setActionHandler('seekbackward', null);
    session.setActionHandler('seekforward', null);
  });
}
