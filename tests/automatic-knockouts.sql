begin;
create temp table tournaments (like public.tournaments including defaults);
create temp table tournament_teams (tournament_id uuid, team_id uuid,group_name text);
create temp table teams (id uuid, team_name text);
create temp table matches (id uuid default gen_random_uuid(),tournament_id uuid,team_1_id uuid,team_2_id uuid,team_1_games int,team_2_games int,winner_team_id uuid,stage text,round_number int,court_number int, created_at timestamptz default now());
create temp table outcomes (setup int, stage text, matches int);
-- Existing tournaments stay manual. The create form opts regular events in.
alter table pg_temp.tournaments
  add column auto_knockouts boolean not null default false,
  add column auto_third_place boolean not null default false;

-- Lock per tournament before reading completed rounds, including concurrent court submissions.
create function pg_temp.ppc_match_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  stages text[] := array['group','prequarterfinal','quarterfinal','semifinal','final','third_place'];
begin
  perform 1 from pg_temp.tournaments where id=new.tournament_id and auto_knockouts
    and tournament_format='regular' and status='active' for no key update;
  if not found then return new; end if;
  if new.stage not in ('final','third_place') and exists(
    select from pg_temp.matches m where m.tournament_id=new.tournament_id
      and array_position(stages,m.stage)>array_position(stages,new.stage)
  ) then
    raise exception 'The next round already exists. Review the bracket and switch off automatic progression before correcting an earlier result.';
  end if;
  if tg_op='INSERT' and new.stage<>'group' and exists(
    select from pg_temp.matches m where m.tournament_id=new.tournament_id and m.stage=new.stage
      and (new.stage in ('final','third_place') or m.round_number=new.round_number
        or m.team_1_id in (new.team_1_id,new.team_2_id) or m.team_2_id in (new.team_1_id,new.team_2_id))
  ) then raise exception 'This knockout fixture already exists. Refresh the bracket.'; end if;
  return new;
end $$;
revoke all on function pg_temp.ppc_match_guard() from public, anon, authenticated;
create trigger ppc_insert_guard before insert on pg_temp.matches
for each row execute function pg_temp.ppc_match_guard();
create trigger ppc_result_guard before update of team_1_games,team_2_games,winner_team_id on pg_temp.matches
for each row when ((old.team_1_games,old.team_2_games,old.winner_team_id) is distinct from
(new.team_1_games,new.team_2_games,new.winner_team_id)) execute function pg_temp.ppc_match_guard();

create function pg_temp.ppc_next_round() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  t pg_temp.tournaments%rowtype;
  seeds uuid[] := '{}';
  pool uuid[];
  losers uuid[];
  pairs integer[];
  target text;
  take_n integer;
  expected integer;
  g text;
  i integer;
  n integer;
begin
  if new.team_1_games is null or new.team_2_games is null or new.stage in ('final','third_place') then return null; end if;
  select * into t from pg_temp.tournaments where id=new.tournament_id and status='active'
    and tournament_format='regular' and auto_knockouts for no key update;
  if not found then return null; end if;
  if exists(select from pg_temp.matches m where m.tournament_id=t.id and m.stage=new.stage
    and (m.team_1_games is null or m.team_2_games is null or (m.stage<>'group' and m.winner_team_id is null))) then return null; end if;

  if new.stage='group' then
    if exists(select from pg_temp.matches where tournament_id=t.id and stage<>'group') then return null; end if;
    if t.knockout_format='prequarterfinal' and t.group_count=4 then
      target:='prequarterfinal'; take_n:=4; pairs:=array[1,8,2,7,3,6,4,5,9,16,10,15,11,14,12,13];
    elsif t.knockout_format='quarterfinal' and t.group_count=2 then
      target:='quarterfinal'; take_n:=4; pairs:=array[1,8,2,7,3,6,4,5];
    elsif t.knockout_format='direct_semifinal' and t.group_count in (1,2) then
      target:='semifinal'; take_n:=4/t.group_count; pairs:=array[1,4,2,3];
    else return null; end if;
    if exists(select from pg_temp.matches m
      left join pg_temp.tournament_teams a on a.tournament_id=t.id and a.team_id=m.team_1_id
      left join pg_temp.tournament_teams b on b.tournament_id=t.id and b.team_id=m.team_2_id
      where m.tournament_id=t.id and (a.group_name is null or b.group_name is distinct from a.group_name
        or a.group_name>chr(64+t.group_count))) then return null; end if;
    for i in 1..t.group_count loop
      g:=chr(64+i);
      -- Count teams ahead using the same pairwise comparison as calculateGroupStandings.
      with members as (
        select tt.team_id id, tm.team_name nm from pg_temp.tournament_teams tt
        join pg_temp.teams tm on tm.id=tt.team_id where tt.tournament_id=t.id and tt.group_name=g
      ), sides as (
        select s.id,s.opponent,s.gf,s.ga,m.winner_team_id=w.id won
        from pg_temp.matches m cross join lateral (values
          (m.team_1_id,m.team_2_id,m.team_1_games,m.team_2_games),
          (m.team_2_id,m.team_1_id,m.team_2_games,m.team_1_games)
        ) s(id,opponent,gf,ga) join members w on w.id=s.id
        where m.tournament_id=t.id and m.stage='group'
      ), totals as (
        select w.id,w.nm,row_number() over(order by w.nm collate pg_catalog."en-US-x-icu",w.id) name_order,count(s.id) played,count(*) filter(where s.won) wins,
          sum(s.gf-s.ga) diff,sum(s.gf) gf
        from members w left join sides s on s.id=w.id group by w.id,w.nm
      ), ranked as (
        select a.*, (select count(*) from totals b where b.id<>a.id and
          (b.wins,b.diff,(select count(*) from sides where id=b.id and opponent=a.id and won),b.gf,-b.name_order)
          > (a.wins,a.diff,(select count(*) from sides where id=a.id and opponent=b.id and won),a.gf,-a.name_order)
          ) ahead
        from totals a
      )
      select array_agg(id order by ahead,nm collate pg_catalog."en-US-x-icu",id) into pool
      from ranked having min(played)>0 and count(*)>=take_n and count(distinct ahead)=count(*);
      if pool is null then return null; end if;
      seeds:=seeds||pool[1:take_n];
    end loop;
  else
    if new.stage='prequarterfinal' then
      expected:=8; target:='quarterfinal'; pairs:=array[1,6,2,5,3,8,4,7];
    elsif new.stage='quarterfinal' then
      expected:=4; target:='semifinal';
      pairs:=case when t.knockout_format='prequarterfinal' then array[1,2,3,4] else array[1,3,2,4] end;
    elsif new.stage='semifinal' then
      expected:=2; target:='final'; pairs:=array[1,2];
    else return null; end if;
    select array_agg(winner_team_id order by round_number,created_at,id),
      array_agg(case when winner_team_id=team_1_id then team_2_id else team_1_id end order by round_number,created_at,id)
      into seeds,losers from pg_temp.matches where tournament_id=t.id and stage=new.stage;
    if cardinality(seeds)<>expected then return null; end if;
  end if;
  n:=cardinality(pairs)/2;
  if (select count(distinct v) from unnest(seeds) x(v))<>2*n then return null; end if;
  if not exists(select from pg_temp.matches where tournament_id=t.id and stage=target) then
    for i in 1..n loop
      insert into pg_temp.matches(tournament_id,team_1_id,team_2_id,stage,round_number,court_number)
      values(t.id,seeds[pairs[2*i-1]],seeds[pairs[2*i]],target,i,1+(i-1)%greatest(t.court_count,1));
    end loop;
  end if;
  if target='final' and t.auto_third_place and not exists(
    select from pg_temp.matches where tournament_id=t.id and stage='third_place') then
    insert into pg_temp.matches(tournament_id,team_1_id,team_2_id,stage,round_number,court_number)
    values(t.id,losers[1],losers[2],'third_place',1,case when t.court_count>1 then 2 else 1 end);
  end if;
  return null;
end $$;
revoke all on function pg_temp.ppc_next_round() from public, anon, authenticated;
create trigger ppc_advance after insert or update of team_1_games,team_2_games,winner_team_id
on pg_temp.matches for each row when (new.team_1_games is not null and new.team_2_games is not null)
execute function pg_temp.ppc_next_round();

do $test$
declare
  k int; tid uuid; g int; p int; side int; ids uuid[]; st text; expected int; last_id uuid; actual int;
begin
  for k in 0..4 loop
    g:=case k when 2 then 2 when 3 then 2 when 4 then 4 else 1 end;
    side:=case k when 2 then 2 else 4 end;
    insert into pg_temp.tournaments(name,status,group_count,court_count,knockout_format,auto_knockouts,auto_third_place)
    values ('test','active',g,2,case k when 3 then 'quarterfinal' when 4 then 'prequarterfinal' else 'direct_semifinal' end,k<>0,k in (2,4)) returning id into tid;
    ids:='{}';
    for p in 1..(side*g) loop
      ids:=array_append(ids,gen_random_uuid());
      insert into pg_temp.teams values(ids[p],'Test '||p);
      insert into pg_temp.tournament_teams values(tid,ids[p],chr(65+(p-1)/side));
    end loop;
    for p in 1..(side*g) loop
      for j in (p+1)..(side*g) loop
        if (p-1)/side=(j-1)/side then
          insert into pg_temp.matches(tournament_id,stage,team_1_id,team_2_id) values(tid,'group',ids[p],ids[j]) returning id into last_id;
        end if;
      end loop;
    end loop;
    update pg_temp.matches set team_1_games=3,team_2_games=0,winner_team_id=team_1_id where tournament_id=tid and id<>last_id;
    if exists(select from pg_temp.matches where tournament_id=tid and stage<>'group') then raise exception 'early'; end if;
    update pg_temp.matches set team_1_games=3,team_2_games=0,winner_team_id=team_1_id where id=last_id;
    if k=0 then
      if exists(select from pg_temp.matches where tournament_id=tid and stage<>'group') then raise exception 'manual'; end if;
      continue;
    end if;
    if not exists(select from pg_temp.matches where tournament_id=tid and round_number=1 and team_1_id=ids[1] and team_2_id=ids[case when k>=3 then 8 else 4 end]) then raise exception 'bad seeds %',k; end if;
    begin
      update pg_temp.matches set team_1_games=2 where id=last_id;
      raise exception 'correction allowed';
    exception when raise_exception then if sqlerrm not like 'The next round%' then raise; end if; end;
    foreach st in array array['prequarterfinal','quarterfinal','semifinal','final','third_place'] loop
      expected:=case st when 'prequarterfinal' then case when k=4 then 8 else 0 end when 'quarterfinal' then case when k>=3 then 4 else 0 end when 'semifinal' then 2 when 'final' then 1 else case when k in (2,4) then 1 else 0 end end;
      select count(*) into actual from pg_temp.matches where tournament_id=tid and stage=st;
      if actual<>expected then raise exception 'wrong count % % %',k,st,actual; end if;
      if actual=0 then continue; end if;
      update pg_temp.matches set team_1_games=3,team_2_games=1,winner_team_id=team_1_id where tournament_id=tid and stage=st;
      if exists(select from pg_temp.matches where tournament_id=tid and (court_number<1 or court_number>2)) then raise exception 'bad court'; end if;
      insert into outcomes values(k,st,actual);
    end loop;
    begin
      insert into pg_temp.matches(tournament_id,stage,team_1_id,team_2_id) values(tid,'final',ids[1],ids[2]);
      raise exception 'duplicate allowed';
    exception when raise_exception then if sqlerrm not like '%already exists%' then raise; end if; end;
  end loop;
end $test$;
select * from outcomes;
rollback;