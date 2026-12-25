begin;

create or replace function public.submit_race_result(p_race_id uuid, p_positions jsonb)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
    target_competition_id uuid;
    race_status text;
    roster text[];
    roster_size integer;
    valid_results boolean;
    updated_rows bigint;
begin
    select c.id into target_competition_id
    from public.competitions c
    join public.races r on r.competition_id = c.id
    where r.id = p_race_id
    for update of c;

    if not found then
        raise exception using errcode = 'PGR02', message = 'Race not found';
    end if;

    select r.status into race_status
    from public.races r
    where r.id = p_race_id and r.competition_id = target_competition_id
    for update;

    if not found then
        raise exception using errcode = 'PGR02', message = 'Race not found';
    end if;
    if race_status is distinct from 'pending' then
        raise exception using errcode = 'PGR03', message = 'Race is not pending';
    end if;

    roster := array(
        select rp.player_id::text
        from public.race_participants rp
        where rp.race_id = p_race_id
        order by rp.id
        for update
    );
    roster_size := cardinality(roster);

    if jsonb_typeof(p_positions) is distinct from 'array' then
        raise exception using errcode = 'PGR01', message = 'Expected an array of race results';
    end if;
    if roster_size = 0 or jsonb_array_length(p_positions) <> roster_size then
        raise exception using errcode = 'PGR01', message = 'Results must cover the entire race roster';
    end if;
    if exists (
        select 1
        from jsonb_array_elements(p_positions) as positions(entry)
        where jsonb_typeof(entry) is distinct from 'object'
            or jsonb_typeof(entry->'playerId') is distinct from 'string'
            or jsonb_typeof(entry->'rank') is distinct from 'number'
            or jsonb_typeof(entry->'extraPoint') is distinct from 'boolean'
            or (entry ? 'fastestLap' and jsonb_typeof(entry->'fastestLap') is distinct from 'boolean')
    ) then
        raise exception using errcode = 'PGR01', message = 'Invalid race result fields';
    end if;

    select count(distinct player_id) = roster_size
        and count(distinct rank) = roster_size
        and bool_and(player_id = any (roster) and rank = trunc(rank) and rank between 1 and roster_size)
        and count(*) filter (where fastest_lap) <= 1
    into valid_results
    from (
        select entry->>'playerId' as player_id,
            (entry->>'rank')::numeric as rank,
            (entry->>'fastestLap')::boolean as fastest_lap
        from jsonb_array_elements(p_positions) as positions(entry)
    ) as results;

    if valid_results is distinct from true then
        raise exception using errcode = 'PGR01', message = 'Invalid roster, ranks or fastest lap';
    end if;

    update public.race_participants rp
    set result_rank = (entry->>'rank')::numeric::integer,
        result_points = roster_size - (entry->>'rank')::numeric::integer + 1
            + case when (entry->>'fastestLap')::boolean then 3 else 0 end,
        extra_point = (entry->>'extraPoint')::boolean
    from jsonb_array_elements(p_positions) as positions(entry)
    where rp.race_id = p_race_id and rp.player_id::text = entry->>'playerId';

    get diagnostics updated_rows = row_count;
    if updated_rows <> roster_size then
        raise exception using errcode = 'PGR04', message = 'Could not save all participant results';
    end if;

    update public.races
    set status = 'finished'
    where id = p_race_id and competition_id = target_competition_id and status = 'pending';

    if not found then
        raise exception using errcode = 'PGR04', message = 'Could not finish race';
    end if;
    return true;
end;
$$;

create or replace function public.undo_last_race(p_competition_id uuid)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
    target_race_id uuid;
    roster_size bigint;
    updated_rows bigint;
begin
    perform c.id
    from public.competitions c
    where c.id = p_competition_id
    for update;

    if not found then
        return false;
    end if;

    select r.id into target_race_id
    from public.races r
    where r.competition_id = p_competition_id and r.status = 'finished'
    order by r.order_index desc, r.id desc
    limit 1
    for update;

    if not found then
        return false;
    end if;

    select count(*) into roster_size
    from (
        select rp.id
        from public.race_participants rp
        where rp.race_id = target_race_id
        order by rp.id
        for update
    ) as locked_participants;

    update public.race_participants
    set result_rank = null, result_points = null, extra_point = false
    where race_id = target_race_id;

    get diagnostics updated_rows = row_count;
    if updated_rows <> roster_size then
        raise exception using errcode = 'PGR04', message = 'Could not reset all participant results';
    end if;

    update public.races
    set status = 'pending'
    where id = target_race_id and competition_id = p_competition_id and status = 'finished';

    if not found then
        raise exception using errcode = 'PGR04', message = 'Could not reopen race';
    end if;
    return true;
end;
$$;

commit;
