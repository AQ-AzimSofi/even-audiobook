# Results

## 2026-12-13, iPhone Safari tab, AirPods, served from a PC on home Wi-Fi

| Test | Result | Evidence |
| --- | --- | --- |
| 1. Audio keeps playing while locked | Pass | Locked 16:09:46 to 16:17:42. Audio moved 454.6 s in 455 s |
| 2. AirPods buttons reach the page and the server while locked | Pass | 8 pause and 6 play presses, 2 next track. Each reached the server within 0.04 s, by both fetch and beacon |
| 3. Even Hub Beta app keeps polling while locked | Pass | Run 2 below: 2 polls/s, 0 failures, ticks never more than 5 s apart while locked |

Other findings:
- While audio plays, Safari keeps the locked page's timers running: a 2 s tick never gapped more than 3 s over 8 minutes.
  So a command from the glasses would likely reach Safari within a second while locked and playing.
- After a pause while locked, the ticks stopped within about 9 s. A glasses command sent while paused and locked
  would likely wait until an AirPods press or an unlock wakes the page.
- The phone's clock was 7.8 s behind the PC's. The report now corrects delays for that offset.

## 2026-12-13 run 2, Even Hub Beta build 0.1.17727 on the glasses, relay through a Cloudflare quick tunnel

- Locked from 16:43 to 16:45. The glasses app polled the anchor 2 times a second with 0 failures,
  and its 5 s report never gapped. 69 of the 72 Safari events were sent while locked.
- 15 glasses inputs (tap, swipe up, swipe down) while locked: every one changed the audio.

Where the glasses-to-audio lag comes from:

| Hop | Measured | Why |
| --- | --- | --- |
| Glasses tap to server | 0 to 50 ms | Even app to tunnel to PC |
| Server to Safari | 95 to 1979 ms, about 1 s on average | Safari polls for commands once a second; resuming from a pause took longest (1.3 to 2 s), likely because iOS slows a paused page's timers |
| Safari to glasses text | up to about 0.5 s more | The glasses app polls the anchor every 500 ms |

Ideas for later, not done: push commands to Safari over Server-Sent Events instead of polling,
and update the glasses straight away on a swipe instead of waiting for the round trip.
