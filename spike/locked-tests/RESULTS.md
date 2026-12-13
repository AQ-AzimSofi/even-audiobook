# Results

## 2026-12-13, iPhone Safari tab, AirPods, served from a PC on home Wi-Fi

| Test | Result | Evidence |
| --- | --- | --- |
| 1. Audio keeps playing while locked | Pass | Locked 16:09:46 to 16:17:42. Audio moved 454.6 s in 455 s |
| 2. AirPods buttons reach the page and the server while locked | Pass | 8 pause and 6 play presses, 2 next track. Each reached the server within 0.04 s, by both fetch and beacon |
| 3. Even Hub Beta app keeps polling while locked | Not run | Needs a Beta build |

Other findings:
- While audio plays, Safari keeps the locked page's timers running: a 2 s tick never gapped more than 3 s over 8 minutes.
  So a command from the glasses would likely reach Safari within a second while locked and playing.
- After a pause while locked, the ticks stopped within about 9 s. A glasses command sent while paused and locked
  would likely wait until an AirPods press or an unlock wakes the page.
- The phone's clock was 7.8 s behind the PC's. The report now corrects delays for that offset.
