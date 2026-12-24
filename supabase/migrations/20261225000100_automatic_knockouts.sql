-- Existing tournaments stay manual. The create form opts regular events in.
alter table public.tournaments
  add column auto_knockouts boolean not null default false,
  add column auto_third_place boolean not null default false;

-- Lock per tournament before reading completed rounds, including concurrent court submissions.
create function public.ppc_match_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  stages text[] := array['group','prequarterfinal','quarterfinal','semifinal','final','third_place'];
begin
  perform 1 from public.tournaments where id=new.tournament_id and auto_knockouts
    and tournament_format='regular' and status='active' for no key update;
  if not found then return new; end if;
  if new.stage not in ('final','third_place') and exists(
    select from public.matches m where m.tournament_id=new.tournament_id
      and array_position(stages,m.stage)>array_position(stages,new.stage)
  ) then
    raise exception 'The next round already exists. Review the bracket and switch off automatic progression before correcting an earlier result.';
  end if;
  if tg_op='INSERT' and new.stage<>'group' and exists(
    select from public.matches m where m.tournament_id=new.tournament_id and m.stage=new.stage
      and (new.stage in ('final','third_place') or m.round_number=new.round_number
        or m.team_1_id in (new.team_1_id,new.team_2_id) or m.team_2_id in (new.team_1_id,new.team_2_id))
  ) then raise exception 'This knockout fixture already exists. Refresh the bracket.'; end if;
  return new;
end $$;
revoke all on function public.ppc_match_guard() from public, anon, authenticated;
create trigger ppc_insert_guard before insert on public.matches
for each row execute function public.ppc_match_guard();
create trigger ppc_result_guard before update of team_1_games,team_2_games,winner_team_id on public.matches
for each row when ((old.team_1_games,old.team_2_games,old.winner_team_id) is distinct from
(new.team_1_games,new.team_2_games,new.winner_team_id)) execute function public.ppc_match_guard();

create function public.ppc_next_round() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  t public.tournaments%rowtype;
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
  select * into t from public.tournaments where id=new.tournament_id and status='active'
    and tournament_format='regular' and auto_knockouts for no key update;
  if not found then return null; end if;
  if exists(select from public.matches m where m.tournament_id=t.id and m.stage=new.stage
    and (m.team_1_games is null or m.team_2_games is null or (m.stage<>'group' and m.winner_team_id is null))) then return null; end if;

  if new.stage='group' then
    if exists(select from public.matches where tournament_id=t.id and stage<>'group') then return null; end if;
    if t.knockout_format='prequarterfinal' and t.group_count=4 then
      target:='prequarterfinal'; take_n:=4; pairs:=array[1,8,2,7,3,6,4,5,9,16,10,15,11,14,12,13];
    elsif t.knockout_format='quarterfinal' and t.group_count=2 then
      target:='quarterfinal'; take_n:=4; pairs:=array[1,8,2,7,3,6,4,5];
    elsif t.knockout_format='direct_semifinal' and t.group_count in (1,2) then
      target:='semifinal'; take_n:=4/t.group_count; pairs:=array[1,4,2,3];
    else return null; end if;
    if exists(select from public.matches m
      left join public.tournament_teams a on a.tournament_id=t.id and a.team_id=m.team_1_id
      left join public.tournament_teams b on b.tournament_id=t.id and b.team_id=m.team_2_id
      where m.tournament_id=t.id and (a.group_name is null or b.group_name is distinct from a.group_name
        or a.group_name>chr(64+t.group_count))) then return null; end if;
    for i in 1..t.group_count loop
      g:=chr(64+i);
      -- Count teams ahead using the same pairwise comparison as calculateGroupStandings.
      with members as (
        select tt.team_id id, tm.team_name nm from public.tournament_teams tt
        join public.teams tm on tm.id=tt.team_id where tt.tournament_id=t.id and tt.group_name=g
      ), sides as (
        select s.id,s.opponent,s.gf,s.ga,m.winner_team_id=w.id won
        from public.matches m cross join lateral (values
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
      into seeds,losers from public.matches where tournament_id=t.id and stage=new.stage;
    if cardinality(seeds)<>expected then return null; end if;
  end if;
  n:=cardinality(pairs)/2;
  if (select count(distinct v) from unnest(seeds) x(v))<>2*n then return null; end if;
  if not exists(select from public.matches where tournament_id=t.id and stage=target) then
    for i in 1..n loop
      insert into public.matches(tournament_id,team_1_id,team_2_id,stage,round_number,court_number)
      values(t.id,seeds[pairs[2*i-1]],seeds[pairs[2*i]],target,i,1+(i-1)%greatest(t.court_count,1));
    end loop;
  end if;
  if target='final' and t.auto_third_place and not exists(
    select from public.matches where tournament_id=t.id and stage='third_place') then
    insert into public.matches(tournament_id,team_1_id,team_2_id,stage,round_number,court_number)
    values(t.id,losers[1],losers[2],'third_place',1,case when t.court_count>1 then 2 else 1 end);
  end if;
  return null;
end $$;
revoke all on function public.ppc_next_round() from public, anon, authenticated;
create trigger ppc_advance after insert or update of team_1_games,team_2_games,winner_team_id
on public.matches for each row when (new.team_1_games is not null and new.team_2_games is not null)
execute function public.ppc_next_round();
