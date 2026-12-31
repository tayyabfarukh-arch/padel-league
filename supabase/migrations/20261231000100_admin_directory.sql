-- Count references across all circles under the same lock used for deletion.
create function public.manage_directory_record(p_kind text, p_id uuid, p_action text, p_expected_name text, p_name text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actual_name text;
  active boolean;
  claimed boolean := false;
  links jsonb;
  new_name text := btrim(regexp_replace(p_name, '[[:space:]]+', ' ', 'g'));
begin
  if public.is_admin() is not true then raise exception 'Admin access required.'; end if;
  if p_kind = 'team' then
    select team_name, is_active into actual_name, active
    from public.teams where id = p_id for update;
    if not found then raise exception 'Record no longer exists. Refresh the page.'; end if;
    links := jsonb_build_object(
      'tournament_teams', (select count(*) from public.tournament_teams where p_id in (team_id)),
      'matches', (select count(*) from public.matches where p_id in (team_1_id, team_2_id, winner_team_id, deciding_point_winner_team_id)),
      'americano_matches', (select count(*) from public.americano_matches where p_id in (side_1_team_id, side_2_team_id)),
      'tournaments', (select count(*) from public.tournaments where p_id in (champion_team_id, runner_up_team_id, third_place_team_id)),
      'predictions', (select count(*) from public.predictions where p_id in (predicted_team_id)),
      'tournament_registrations', (select count(*) from public.tournament_registrations where p_id in (team_id)),
      'tournament_player_replacements', (select count(*) from public.tournament_player_replacements where p_id in (team_id))
    );
  elsif p_kind = 'player' then
    select name, is_active, user_id is not null into actual_name, active, claimed
    from public.players where id = p_id for update;
    if not found then raise exception 'Record no longer exists. Refresh the page.'; end if;
    links := jsonb_build_object(
      'teams', (select count(*) from public.teams where p_id in (player_1_id, player_2_id)),
      'tournament_teams', (select count(*) from public.tournament_teams where p_id in (player_1_id, player_2_id)),
      'matches', (select count(*) from public.matches where p_id in (team_1_player_1_id, team_1_player_2_id, team_2_player_1_id, team_2_player_2_id)),
      'americano_matches', (select count(*) from public.americano_matches where p_id in (side_1_player_1_id, side_1_player_2_id, side_2_player_1_id, side_2_player_2_id)),
      'tournament_players', (select count(*) from public.tournament_players where p_id in (player_id)),
      'player_claims', (select count(*) from public.player_claims where p_id in (player_id)),
      'player_profile_merges', (select count(*) from public.player_profile_merges where p_id in (kept_player_id, removed_player_id)),
      'player_ratings', (select count(*) from public.player_ratings where p_id in (player_id)),
      'rating_events', (select count(*) from public.rating_events where p_id in (player_id)),
      'player_rating_votes', (select count(*) from public.player_rating_votes where p_id in (rated_player_id, voter_player_id)),
      'award_votes', (select count(*) from public.award_votes where p_id in (nominee_player_id, voter_player_id)),
      'award_winners', (select count(*) from public.award_winners where p_id in (player_id)),
      'tournament_player_replacements', (select count(*) from public.tournament_player_replacements where p_id in (outgoing_player_id, replacement_player_id))
    );
  else
    raise exception 'Unknown record type.';
  end if;
  if actual_name is distinct from p_expected_name then raise exception 'The name changed. Refresh and review the record.'; end if;
  if claimed then links := links || '{"linked_account":1}'::jsonb; end if;
  select coalesce(jsonb_object_agg(key,value),'{}'::jsonb) into links from jsonb_each_text(links) where value::bigint > 0;
  if p_action = 'inspect' then
    return jsonb_build_object('links',links,'active',active);
  elsif p_action = 'delete' then
    if links <> '{}'::jsonb then raise exception 'This record is in use. Archive it to preserve its history.'; end if;
    if p_kind = 'team' then delete from public.teams where id = p_id;
    else delete from public.players where id = p_id; end if;
  elsif p_action = 'rename' then
    if new_name is null or length(new_name) not between 1 and 100 then raise exception 'Enter a name of 1 to 100 characters.'; end if;
    if p_kind = 'team' then update public.teams set team_name = new_name where id = p_id;
    else update public.players set name = new_name where id = p_id; end if;
  elsif p_action in ('archive','restore') then
    if p_kind = 'team' then update public.teams set is_active = (p_action = 'restore') where id = p_id;
    else update public.players set is_active = (p_action = 'restore') where id = p_id; end if;
  else
    raise exception 'Unknown directory action.';
  end if;
  return jsonb_build_object('saved', true);
end;
$$;
revoke all on function public.manage_directory_record(text,uuid,text,text,text) from public, anon;
grant execute on function public.manage_directory_record(text,uuid,text,text,text) to authenticated;
