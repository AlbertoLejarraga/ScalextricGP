-- 1. Create the global repository of players
create table if not exists global_players (
  id uuid primary key default uuid_generate_v4(),
  name text unique not null,
  avatar_url text,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 2. Add reference to the localized players table
alter table players 
add column if not exists global_player_id uuid references global_players(id);

-- 3. Policy for global players
alter table global_players enable row level security;
create policy "Allow public access" on global_players for all using (true) with check (true);

-- 4. DATA MIGRATION (Backfill)
-- Insert distinct names from existing players into global_players
insert into global_players (name, avatar_url)
select distinct name, first_value(avatar_url) over (partition by name order by created_at desc)
from players
where name not in (select name from global_players)
on conflict (name) do nothing;

-- 5. Link existing players to global_players
update players p
set global_player_id = g.id
from global_players g
where p.name = g.name
and p.global_player_id is null;
