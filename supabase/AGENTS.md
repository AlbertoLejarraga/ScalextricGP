# Supabase guidance

Read [Database and storage](../docs/database.md) and [Security and operations](../docs/security-and-operations.md). Treat the checked-in SQL as evidence of repository behavior, not of the live schema.

- Inspect [the base schema](schema.sql), [migrations](migrations/), and relevant app callers together. Keep migration order and existing data in mind. The base schema and unguarded policy statements are not safe to rerun as a blanket procedure.
- Public table policies do not isolate owners. Review actual table grants and policies before making live security claims. [Avatar storage SQL](storage.sql) uses separate bucket and object policies; table cascades do not clean up avatar objects.
- Trace delete and foreign-key effects across competitions, races, team rosters, participants, and global profiles. Cascades can remove historical results.
- Do not inspect a live Supabase project without explicit approval; SQL execution and deployment need separate approval. Keep credentials and data out of reports, and leave all SQL untouched on docs-only tasks.
