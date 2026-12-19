# Pairing and scoring guidance

Read [Tournament rules](../../../docs/domain.md) and [Verification](../../../docs/verification.md) for context. Treat [pairing.ts](pairing.ts), [scoring.ts](scoring.ts), and their callers as authoritative.

- Preserve lineup composition and appearance counts for each format. With `P` drivers per roster, classic schedules have `P²` races, one driver from each team per race, and `P` starts per driver. The strict solver prevents repeated rival pairings; the fallback tries to reduce repeats, and the order heuristic favors rest and balance. Those heuristics do not guarantee optimality or a hard streak limit.
- With `D` drivers fielded per team in multi-driver mode, preserve the requested race count and `D` distinct starters per team. Full `P`-race rotation cycles give each driver `D` starts; partial cycles may be uneven. Rest applies to generated order when `D < P`; when `D = P`, everyone starts every race.
- Compare scheduling changes with setup, start, extra-round, and reorder behavior in [competition actions](../../actions/competition.ts). Compare scoring changes with [race actions](../../actions/race.ts), the live standings, and global profiles: fastest lap adds three to stored `result_points`; `extra_point` is a separate flag included in competition standings but omitted from global profile totals.
- Run `npm test` for the scheduling and scoring assertions, and verify caller behavior separately where appropriate. The root diagnostics are not part of the suite; report only checks actually performed.
