begin;

create or replace function public.write_competition_schedule(
    p_competition_id uuid,
    p_schedule jsonb,
    p_drivers_per_team integer,
    p_total_races integer default null,
    p_expected_max_order integer default null
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
    competition_status text;
    competition_config jsonb;
    expected_config jsonb;
    configured_drivers jsonb;
    current_max_order integer;
    starting boolean := p_expected_max_order is null;
    base_order integer;
    team_count bigint;
    min_roster_size bigint;
    roster_size bigint;
    expected_races bigint;
    grid jsonb;
    race_offset bigint;
    race_id uuid;
    race_written boolean;
    inserted_participants bigint;
    failed_schema text;
    failed_table text;
    failed_constraint text;
begin
    select c.status, c.config into competition_status, competition_config
    from public.competitions c
    where c.id = p_competition_id
    for update;

    if not found then
        raise exception using errcode = 'PGS02', message = 'Competition not found';
    end if;

    select max(r.order_index) into current_max_order
    from public.races r
    where r.competition_id = p_competition_id;

    if starting then
        if competition_status is distinct from 'setup' or current_max_order is not null then
            raise exception using errcode = 'PGS03', message = 'Competition must be in setup with no races to start';
        end if;
        if p_total_races is null or p_total_races < 1 then
            raise exception using errcode = 'PGS01', message = 'A positive total race count is required to start';
        end if;
        base_order := 0;
    else
        if competition_status is null or competition_status not in ('active', 'finished')
                or current_max_order is null or current_max_order < 1 then
            raise exception using errcode = 'PGS03', message = 'An extra round requires an already-started competition with races';
        end if;
        if current_max_order <> p_expected_max_order then
            raise exception using errcode = 'PGS05', message = 'The race queue changed. Please retry adding the extra round.';
        end if;
        if p_total_races is not null then
            raise exception using errcode = 'PGS01', message = 'An extra round cannot change the configured race count';
        end if;
        base_order := current_max_order;
    end if;

    if p_drivers_per_team is null or p_drivers_per_team < 1 then
        raise exception using errcode = 'PGS01', message = 'Expected a positive drivers-per-team count';
    end if;
    if competition_config is not null and jsonb_typeof(competition_config) not in ('object', 'null') then
        raise exception using errcode = 'PGS01', message = 'Competition config must be an object or null';
    end if;

    if starting then
        expected_config := coalesce(nullif(competition_config, 'null'::jsonb), '{}'::jsonb)
            || jsonb_build_object('drivers_per_team', p_drivers_per_team, 'total_races', p_total_races);
    else
        configured_drivers := coalesce(competition_config->'drivers_per_team', 'null'::jsonb);
        if configured_drivers in ('null'::jsonb, 'false'::jsonb, '0'::jsonb, '""'::jsonb) then
            configured_drivers := '1'::jsonb;
        end if;
        if configured_drivers <> to_jsonb(p_drivers_per_team) then
            raise exception using errcode = 'PGS01', message = 'The configured drivers per team changed. Please retry adding the extra round.';
        end if;
        expected_config := competition_config;
    end if;

    perform t.id
    from public.teams t
    where t.competition_id = p_competition_id
    order by t.id
    for update;

    perform p.id
    from public.players p
    join public.teams t on t.id = p.team_id
    where t.competition_id = p_competition_id
    order by p.id
    for share of p;

    select count(*), min(rosters.player_count), max(rosters.player_count)
    into team_count, min_roster_size, roster_size
    from (
        select count(p.id) as player_count
        from public.teams t
        left join public.players p on p.team_id = t.id
        where t.competition_id = p_competition_id
        group by t.id
    ) as rosters;

    if team_count < 2 or min_roster_size <> roster_size or roster_size < p_drivers_per_team then
        raise exception using errcode = 'PGS01', message = 'Competition needs at least two equally sized teams with enough drivers';
    end if;

    expected_races := case
        when not starting then roster_size
        when p_drivers_per_team = 1 then roster_size * roster_size
        else p_total_races
    end;
    if jsonb_typeof(p_schedule) is distinct from 'array' then
        raise exception using errcode = 'PGS01', message = 'Expected an array of race grids';
    end if;
    if jsonb_array_length(p_schedule) <> expected_races then
        raise exception using errcode = 'PGS01', message = 'Unexpected number of race grids';
    end if;

    for grid, race_offset in
        select grids.entry, grids.ordinality
        from jsonb_array_elements(p_schedule) with ordinality as grids(entry, ordinality)
    loop
        if jsonb_typeof(grid) is distinct from 'array' then
            raise exception using errcode = 'PGS01', message = 'Expected each grid to be an array of entrants';
        end if;
        if jsonb_array_length(grid) <> team_count * p_drivers_per_team then
            raise exception using errcode = 'PGS01', message = 'Unexpected number of entrants in a race grid';
        end if;
        if team_count <> (
            select count(*)
            from (
                select t.id
                from jsonb_array_elements(grid) as entrants(entry)
                join public.teams t on t.id::text = entry->>'team_id' and t.competition_id = p_competition_id
                join public.players p on p.id::text = entry->>'player_id' and p.team_id = t.id
                group by t.id
                having count(*) = p_drivers_per_team and count(distinct p.id) = p_drivers_per_team
            ) as fielded_teams
        ) then
            raise exception using errcode = 'PGS01', message = 'Each grid must field the expected number of distinct drivers from each competition team';
        end if;

        insert into public.races as r (competition_id, order_index, status)
        values (p_competition_id, base_order + race_offset, 'pending')
        returning r.id, r.competition_id = p_competition_id
            and r.order_index = base_order + race_offset and r.status = 'pending'
        into race_id, race_written;

        if not found or race_written is distinct from true then
            raise exception using errcode = 'PGS04', message = 'Could not save race at the requested position';
        end if;

        begin
            insert into public.race_participants (race_id, team_id, player_id)
            select race_id, (entry->>'team_id')::uuid, (entry->>'player_id')::uuid
            from jsonb_array_elements(grid) as entrants(entry);

            get diagnostics inserted_participants = row_count;
        exception when sqlstate '23505' then
            get stacked diagnostics failed_schema = schema_name, failed_table = table_name,
                failed_constraint = constraint_name;
            if failed_schema = 'public' and failed_table = 'race_participants'
                    and failed_constraint = 'race_participants_race_id_team_id_key' then
                raise exception using errcode = 'PGS06', message = 'Migration 02 is required to field multiple drivers per team';
            end if;
            raise;
        end;

        if inserted_participants <> team_count * p_drivers_per_team then
            raise exception using errcode = 'PGS04', message = 'Could not save all race participants';
        end if;
    end loop;

    if starting then
        update public.competitions c set status = 'active', config = expected_config
        where c.id = p_competition_id;
    else
        update public.competitions c set status = 'active'
        where c.id = p_competition_id;
    end if;

    if not found then
        raise exception using errcode = 'PGS04', message = 'Could not update competition status and config';
    end if;

    select c.status, c.config into competition_status, competition_config
    from public.competitions c
    where c.id = p_competition_id;

    if not found or competition_status is distinct from 'active' or competition_config is distinct from expected_config then
        raise exception using errcode = 'PGS04', message = 'Competition status or config did not persist';
    end if;

    return true;
end;
$$;

commit;
