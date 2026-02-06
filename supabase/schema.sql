
-- Enable necessary extensions
create extension if not exists "uuid-ossp";

-- COMPETITIONS
create table competitions (
  id uuid primary key default uuid_generate_v4(),
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  name text not null,
  status text default 'setup' check (status in ('setup', 'active', 'finished')),
  config jsonb default '{}'::jsonb
);

-- TEAMS
create table teams (
  id uuid primary key default uuid_generate_v4(),
  competition_id uuid references competitions(id) on delete cascade not null,
  name text not null,
  color text default '#000000',
  slug text,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- PLAYERS
create table players (
  id uuid primary key default uuid_generate_v4(),
  team_id uuid references teams(id) on delete cascade not null,
  name text not null,
  number text, -- dorsal
  avatar_url text,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- RACES
create table races (
  id uuid primary key default uuid_generate_v4(),
  competition_id uuid references competitions(id) on delete cascade not null,
  order_index int not null, -- 1, 2, 3...
  status text default 'pending' check (status in ('pending', 'finished')),
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- RACE PARTICIPANTS (The scheduled players for a race)
create table race_participants (
  id uuid primary key default uuid_generate_v4(),
  race_id uuid references races(id) on delete cascade not null,
  player_id uuid references players(id) on delete cascade not null,
  team_id uuid references teams(id) on delete cascade not null,
  lane int, -- Optional: assigned lane
  result_rank int, -- 1 (1st), 2 (2nd), etc. NULL if not run.
  result_points int, -- Configured points. NULL if not run.
  extra_point boolean default false,
  unique(race_id, team_id), -- One player per team per race
  unique(race_id, player_id) -- Player can't double entry
);

-- INDEXES
create index idx_race_order on races(competition_id, order_index);
create index idx_participants_race on race_participants(race_id);
create index idx_participants_player on race_participants(player_id);

-- RLS (Row Level Security) - permissive for now as it's a live app often used by one admin
alter table competitions enable row level security;
alter table teams enable row level security;
alter table players enable row level security;
alter table races enable row level security;
alter table race_participants enable row level security;

create policy "Allow public access" on competitions for all using (true) with check (true);
create policy "Allow public access" on teams for all using (true) with check (true);
create policy "Allow public access" on players for all using (true) with check (true);
create policy "Allow public access" on races for all using (true) with check (true);
create policy "Allow public access" on race_participants for all using (true) with check (true);
