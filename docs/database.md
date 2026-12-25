# Database and storage

The checked-in [Supabase SQL](../supabase) describes the schema expected by the app. It is not evidence of what is deployed in any project.

## SQL dependencies

| File | Role |
| --- | --- |
| [`schema.sql`](../supabase/schema.sql) | Base application schema. Uses `uuid-ossp` for UUID defaults, creates five tables, enables RLS, and adds indexes for the competition race order and participant lookups by race and player. Initially limits a race to one participant per team. |
| [`01_global_players.sql`](../supabase/migrations/01_global_players.sql) | Follows the base schema. Adds `global_players` with a unique, non-null name and adds nullable `players.global_player_id`. Backfills profiles for names without an existing profile, taking the avatar from the newest local row by `created_at` (even if null; no secondary sort for a timestamp tie). It links only locally unlinked rows by exact name. It does not replace existing global profiles or rewrite local avatar URLs. |
| [`02_allow_multiple_players_per_team_in_race.sql`](../supabase/migrations/02_allow_multiple_players_per_team_in_race.sql) | Follows migration 01 in the repository sequence; depends on the base participant table. Drops the unique constraint on `(race_id, team_id)`. The unique constraint on `(race_id, player_id)` remains. The app relies on migration 02 to persist multi-driver lineups. |
| [`03_atomic_race_results.sql`](../supabase/migrations/03_atomic_race_results.sql) | Follows migration 02. The race actions require this migration for submission and undo. It defines `submit_race_result(uuid, jsonb)` and `undo_last_race(uuid)` as security-invoker functions on the existing competition, race and participant tables; it does not change table policies or grants. |
| [`storage.sql`](../supabase/storage.sql) | Separate storage setup, using Supabase's existing storage schema. Creates a public `avatars` bucket if the bucket ID is absent, plus object SELECT and INSERT policies for that bucket. [`uploadAvatar`](../src/actions/storage.ts) uploads objects named from the current millisecond timestamp and the supplied extension and returns their public URLs. |

These are not all repeatable scripts. The base tables, indexes and policies use unguarded creation. Migration 01 guards table/column creation and its backfill avoids replacing existing data, but its policy creation is unguarded. Migration 02 uses `DROP CONSTRAINT IF EXISTS` for its specific constraint name. Storage policy creation is unguarded, and the bucket insert does not repair settings on a pre-existing bucket.

[`04_atomic_competition_schedule.sql`](../supabase/migrations/04_atomic_competition_schedule.sql) defines the `SECURITY INVOKER` RPC used to start a competition or append a round. It locks the competition row before reading the race queue, validates the submitted grids against current team and player rows, and creates the race IDs and participant links in the same transaction as the competition update. Concurrent calls through the RPC serialize on that lock; stale appends must be retried. The RPC does not depend on migration 03. Multi-driver grids still require migration 02; the migration-specific error identifies only the legacy `(race_id, team_id)` unique constraint.

## Ownership and cascades

- `competitions` stores `setup`, `active` or `finished` status and JSONB `config`. The scheduling actions use `drivers_per_team` and `total_races`. The live completion screen is derived separately; submitting the final result does not write `competitions.status = 'finished'`.
- `teams` and `races` belong to a competition. `players` belongs to a team and may reference a global profile. `races.order_index` is indexed with `competition_id` but not unique. Race status is `pending` or `finished`.
- `race_participants` references the race, team and local driver. It holds optional `lane`, `result_rank`, `result_points` and the separate `extra_point` flag (default false). The foreign keys check that the referenced rows exist; there is no composite check that the player's team and race's competition match those references. Unique participation does not enforce unique result ranks.
- Defaults do not imply non-nullability: both `status` columns, `competitions.config`, and `race_participants.extra_point` allow `NULL` in the checked-in schema. Status checks restrict non-null values to the listed states; they do not reject `NULL`.
- Deleting a competition cascades through its teams and races. Deleting a team cascades to its local players and linked participants; deleting a race or local player also deletes linked participants. These deletions can remove historical results. Deleting a local roster or its competition does not delete the global profiles. The global profile reference has no delete cascade, and no table cascade cleans up avatar storage objects.

Every application table in these files enables RLS and has a public `FOR ALL` policy with `USING (true)` and `WITH CHECK (true)`. That imposes no row restriction for roles granted table access. Avatar object policies are scoped to bucket ID; they do not impose an uploader or profile owner check. See [security and operations](security-and-operations.md) for what can and cannot be inferred. No database or SQL operations are authorized by this page; review the target state with explicit approval before proposing changes.
