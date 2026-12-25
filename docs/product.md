# Product overview

Scalextric GP manages in-person slot-car tournaments. The operator sets up teams and drivers, generates a race queue, and manually records finishing positions and bonuses. The app calculates standings from those results. Its clock shows local time and its queue times are estimates; the app does not time the cars or detect the fastest lap.

Queue estimates use the last valid minutes-per-race value (five minutes by default, with a minimum of 0.1). An empty or invalid edit does not replace that value. An estimate that cannot be represented as a time is shown as a dash.

| Screen | What you can do |
| --- | --- |
| `/` ([source](../src/app/page.tsx)) | Name a new competition or reopen one of the ten most recently created. History links use the saved competition status to choose setup or live. |
| `/competition/[id]/setup` ([source](../src/app/competition/[id]/setup/page.tsx)) | Add or remove teams and drivers, edit team colors, and reuse a driver profile by name. Drivers have a competition-specific number and an optional avatar. Choose one or two drivers per team on track and start once at least two teams have equally sized rosters that can fill the grid. |
| `/competition/[id]/live` ([source](../src/app/competition/[id]/live/page.tsx)) | Enter one finishing position per driver, toggle extra points, and optionally select one fastest lap. See the next lineup, queue and estimates, team and driver standings, and driver cards. The layout widens at six participants. Before the queue is exhausted, an extra round can be appended. Undo reopens the finished race with the highest order index. |
| `/stats` and `/stats/[id]` ([directory](../src/app/stats/page.tsx), [profile](../src/app/stats/[id]/page.tsx)) | Browse the alphabetical driver directory. Open a global profile for race history, rivals, wins, podiums and win rate, or to change its avatar. A driver in the current race links to their profile when a global ID exists. |

### Finish and share

- The live view displays a completion banner and, if a team is ranked, a winner dialog when no pending races with participants are returned and there are participant rows. It replaces the running view, including the standings and extra-round control. The header still offers undo. This screen does not persist a finished competition status.
- The [QR display](../src/components/QRComponents.tsx) appears only when enabled and at the `xl` breakpoint or wider; its toggle is also available on smaller screens. [PersistentQR](../src/components/PersistentQR.tsx) captures the full current page URL on mount. It opens the same live view, not registration or a separate spectator screen. The scanning device must be able to reach that URL: `localhost` on a phone does not address the operator's computer.
- [Leaderboard stories](../src/components/LeaderboardStory.tsx) export up to the first three ranked teams or drivers as a 9:16 PNG. [Driver cards](../src/components/PilotCard.tsx) export as PNG from the competition driver standings and the global profile. Live driver cards use the name and color of the driver's competition team; global profile cards retain their generic branding. Both exports are generated in the browser. Competition export controls are available while races remain pending; after completion, the global profile card remains available separately.

See [tournament rules](domain.md) for what the format, ordering and scoring controls actually do.
