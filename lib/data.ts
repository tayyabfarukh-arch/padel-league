import { cache } from "react";
import { unstable_noStore as noStore } from "next/cache";
import { getSelectedFriendCircle } from "./friend-circle-server";
import { supabase } from "./supabase";
import type { AmericanoMatch, AwardCycle, AwardWinner, CourtStream, Match, Player, PlayerRating, Prediction, PublishedAwardVoteTotal, Team, Tournament, TournamentPlayer, TournamentTeam } from "./types";

const teamSelect = "*, player_1:players!teams_player_1_id_fkey(*), player_2:players!teams_player_2_id_fkey(*)";
const matchSelect = `*, team_1:teams!matches_team_1_id_fkey(*), team_2:teams!matches_team_2_id_fkey(*), team_1_player_1:players!matches_team_1_player_1_id_fkey(*), team_1_player_2:players!matches_team_1_player_2_id_fkey(*), team_2_player_1:players!matches_team_2_player_1_id_fkey(*), team_2_player_2:players!matches_team_2_player_2_id_fkey(*), rating_events:rating_events!rating_events_match_id_fkey(player_id,rating_before,rating_change,rating_after,reason,rated_matches_before,provisional_before,created_at)`;
const americanoMatchSelect = `*, side_1_team:teams!americano_matches_side_1_team_id_fkey(${teamSelect}), side_2_team:teams!americano_matches_side_2_team_id_fkey(${teamSelect}), side_1_player_1:players!americano_matches_side_1_player_1_id_fkey(*), side_1_player_2:players!americano_matches_side_1_player_2_id_fkey(*), side_2_player_1:players!americano_matches_side_2_player_1_id_fkey(*), side_2_player_2:players!americano_matches_side_2_player_2_id_fkey(*)`;
const tournamentSelect =
  "*, champion:teams!tournaments_champion_team_id_fkey(*, player_1:players!teams_player_1_id_fkey(*), player_2:players!teams_player_2_id_fkey(*)), runner_up:teams!tournaments_runner_up_team_id_fkey(*, player_1:players!teams_player_1_id_fkey(*), player_2:players!teams_player_2_id_fkey(*)), third_place:teams!tournaments_third_place_team_id_fkey(*, player_1:players!teams_player_1_id_fkey(*), player_2:players!teams_player_2_id_fkey(*))";

export async function getPlayers(includeInactive = false) {
  noStore();
  if (!supabase) return [] as Player[];
  let query = supabase.from("players").select("*").order("name");
  if (!includeInactive) query = query.eq("is_active", true);
  const { data, error } = await query;
  if (error) throw error;
  return data as Player[];
}

export async function getPlayerRatings() {
  noStore();
  if (!supabase) return [] as PlayerRating[];
  const { data, error } = await supabase.from("player_ratings").select("*");
  if (error?.code === "42P01" || error?.code === "PGRST205") return [] as PlayerRating[];
  if (error) throw error;
  return data as PlayerRating[];
}

export async function getTeams(includeInactive = false) {
  noStore();
  if (!supabase) return [] as Team[];
  let query = supabase.from("teams").select(teamSelect).order("created_at", { ascending: false });
  if (!includeInactive) query = query.eq("is_active", true);
  const { data, error } = await query;
  if (error) throw error;
  return data as Team[];
}

export async function getTournaments() {
  noStore();
  if (!supabase) return [] as Tournament[];
  let query = supabase
    .from("tournaments")
    .select(tournamentSelect)
    .order("start_date", { ascending: false });

  const circle = getSelectedFriendCircle();
  if (circle !== "overall") query = query.eq("friend_circle", circle);

  const { data, error } = await query;
  if (error) throw error;
  return data as Tournament[];
}

export async function getMatches(tournamentId?: string) {
  noStore();
  if (!supabase) return [] as Match[];
  let query = supabase.from("matches").select(matchSelect).order("played_at", { ascending: false, nullsFirst: false });
  if (tournamentId) query = query.eq("tournament_id", tournamentId);
  if (!tournamentId) {
    const tournamentIds = await getSelectedTournamentIds();
    if (tournamentIds) {
      if (!tournamentIds.length) return [] as Match[];
      query = query.in("tournament_id", tournamentIds);
    }
  }
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []).map((row) => normalizeMatchRoster(row as Match & MatchRosterRelations));
}

export async function getTournamentTeams(tournamentId?: string) {
  noStore();
  if (!supabase) return [] as TournamentTeam[];
  let query = supabase
    .from("tournament_teams")
    .select(`*, team:teams(*), player_1:players!tournament_teams_player_1_id_fkey(*), player_2:players!tournament_teams_player_2_id_fkey(*)`)
    .order("created_at", { ascending: true });
  if (tournamentId) query = query.eq("tournament_id", tournamentId);
  if (!tournamentId) {
    const tournamentIds = await getSelectedTournamentIds();
    if (tournamentIds) {
      if (!tournamentIds.length) return [] as TournamentTeam[];
      query = query.in("tournament_id", tournamentIds);
    }
  }
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []).map((entry) => normalizeTournamentTeamRoster(entry as TournamentTeam));
}

type MatchRosterRelations = {
  team_1_player_1?: Player;
  team_1_player_2?: Player;
  team_2_player_1?: Player;
  team_2_player_2?: Player;
};

function normalizeMatchRoster(match: Match & MatchRosterRelations): Match {
  return {
    ...match,
    team_1: match.team_1 ? {
      ...match.team_1,
      player_1_id: match.team_1_player_1_id,
      player_2_id: match.team_1_player_2_id,
      player_1: match.team_1_player_1,
      player_2: match.team_1_player_2
    } : match.team_1,
    team_2: match.team_2 ? {
      ...match.team_2,
      player_1_id: match.team_2_player_1_id,
      player_2_id: match.team_2_player_2_id,
      player_1: match.team_2_player_1,
      player_2: match.team_2_player_2
    } : match.team_2
  };
}

function normalizeTournamentTeamRoster(entry: TournamentTeam): TournamentTeam {
  return {
    ...entry,
    team: entry.team ? {
      ...entry.team,
      player_1_id: entry.player_1_id,
      player_2_id: entry.player_2_id,
      player_1: entry.player_1,
      player_2: entry.player_2
    } : entry.team
  };
}

export async function getTournamentPlayers(tournamentId?: string) {
  noStore();
  if (!supabase) return [] as TournamentPlayer[];
  let query = supabase
    .from("tournament_players")
    .select("*, player:players(*)")
    .order("created_at", { ascending: true });
  if (tournamentId) query = query.eq("tournament_id", tournamentId);
  if (!tournamentId) {
    const tournamentIds = await getSelectedTournamentIds();
    if (tournamentIds) {
      if (!tournamentIds.length) return [] as TournamentPlayer[];
      query = query.in("tournament_id", tournamentIds);
    }
  }
  const { data, error } = await query;
  if (error?.code === "42P01" || error?.code === "PGRST205") return [] as TournamentPlayer[];
  if (error) throw error;
  return data as TournamentPlayer[];
}

export async function getAmericanoMatches(tournamentId?: string) {
  noStore();
  if (!supabase) return [] as AmericanoMatch[];
  let query = supabase
    .from("americano_matches")
    .select(americanoMatchSelect)
    .order("round_number", { ascending: true })
    .order("court_number", { ascending: true });
  if (tournamentId) query = query.eq("tournament_id", tournamentId);
  if (!tournamentId) {
    const tournamentIds = await getSelectedTournamentIds();
    if (tournamentIds) {
      if (!tournamentIds.length) return [] as AmericanoMatch[];
      query = query.in("tournament_id", tournamentIds);
    }
  }
  const { data, error } = await query;
  if (error?.code === "42P01" || error?.code === "PGRST205") return [] as AmericanoMatch[];
  if (error) throw error;
  return data as AmericanoMatch[];
}

export async function getCourtStreams(tournamentId?: string) {
  noStore();
  if (!supabase) return [] as CourtStream[];
  let query = supabase
    .from("tournament_court_streams")
    .select("*")
    .order("court_number", { ascending: true });
  if (tournamentId) query = query.eq("tournament_id", tournamentId);
  if (!tournamentId) {
    const tournamentIds = await getSelectedTournamentIds();
    if (tournamentIds) {
      if (!tournamentIds.length) return [] as CourtStream[];
      query = query.in("tournament_id", tournamentIds);
    }
  }
  const { data, error } = await query;
  if (error?.code === "42P01" || error?.code === "PGRST205") {
    return [] as CourtStream[];
  }
  if (error) throw error;
  return data as CourtStream[];
}

export async function getTournament(id: string) {
  noStore();
  if (!supabase) return null;
  let query = supabase.from("tournaments").select(tournamentSelect).eq("id", id);
  const circle = getSelectedFriendCircle();
  if (circle !== "overall") query = query.eq("friend_circle", circle);
  const { data, error } = await query.single();
  if (error?.code === "PGRST116") return null;
  if (error) throw error;
  return data as Tournament;
}

export async function getPredictions(tournamentId?: string, includeTeams = true) {
  noStore();
  if (!supabase) return [] as Prediction[];
  let query = supabase
    .from("predictions")
    .select(includeTeams ? `*, predicted_team:teams(${teamSelect})` : "*")
    .order("created_at", { ascending: true });
  if (tournamentId) query = query.eq("tournament_id", tournamentId);
  if (!tournamentId) {
    const tournamentIds = await getSelectedTournamentIds();
    if (tournamentIds) {
      if (!tournamentIds.length) return [] as Prediction[];
      query = query.in("tournament_id", tournamentIds);
    }
  }
  const { data, error } = await query;
  if (error) throw error;
  return data as unknown as Prediction[];
}

export async function getAwardCycles() {
  noStore();
  if (!supabase) return [] as AwardCycle[];
  const { data, error } = await supabase
    .from("award_cycles")
    .select("*, categories:award_categories(*, winners:award_winners(*, player:players(*)))")
    .order("period_end", { ascending: false });
  if (error?.code === "42P01" || error?.code === "PGRST205") return [] as AwardCycle[];
  if (error) throw error;
  return data as AwardCycle[];
}

export async function getPublishedAwardVoteTotals() {
  noStore();
  if (!supabase) return [] as PublishedAwardVoteTotal[];
  const { data, error } = await supabase.rpc("get_published_award_vote_totals");
  if (error?.code === "42883" || error?.code === "PGRST202") return [] as PublishedAwardVoteTotal[];
  if (error) throw error;
  return (data as PublishedAwardVoteTotal[] | null) ?? [];
}

export async function getPlayerAwardWinners(playerId: string) {
  noStore();
  if (!supabase) return [] as AwardWinner[];
  const { data, error } = await supabase
    .from("award_winners")
    .select("*, category:award_categories(*, cycle:award_cycles(*))")
    .eq("player_id", playerId)
    .order("awarded_at", { ascending: false });
  if (error?.code === "42P01" || error?.code === "PGRST205") return [] as AwardWinner[];
  if (error) throw error;
  return data as AwardWinner[];
}

const getSelectedTournamentIds = cache(async function getSelectedTournamentIds() {
  const circle = getSelectedFriendCircle();
  if (circle === "overall") return null;
  if (!supabase) return [] as string[];

  const { data, error } = await supabase
    .from("tournaments")
    .select("id")
    .eq("friend_circle", circle);

  if (error) throw error;
  return data.map((row) => row.id as string);
});

// Shared only during one server render. No live results or circle choices are cached across visits.
const rosterIndex = cache(async () => {
  const players = await getPlayers(true);
  return new Map(players.map(p => [p.id,p]));
});

export async function getHistoryPlayers() {
  return Array.from((await rosterIndex()).values()).filter(p => p.is_active);
}

// Historical pages use the four players recorded at match time, not the current roster.
// Keep rating events only where ranking changes or match details are displayed.
export async function getHistoryMatches(withRatings = true): Promise<Match[]> {
  noStore();
  if (!supabase) return [];
  const client = supabase;
  const fetchRows = async () => {
    const ids = await getSelectedTournamentIds();
    if (ids && !ids.length) return [] as Match[];
    const columns = "*";
    const events = "rating_events:rating_events!rating_events_match_id_fkey(player_id,rating_before,rating_change,rating_after,reason,rated_matches_before,provisional_before,created_at)";
    let query = client.from("matches").select(withRatings ? columns + "," + events : columns)
      .order("played_at", { ascending:false, nullsFirst:false });
    if (ids) query = query.in("tournament_id",ids);
    const {data,error} = await query;
    if (error) throw error;
    return (data ?? []) as unknown as Match[];
  };
  const [rows, players, teams] = await Promise.all([fetchRows(), rosterIndex(), teamIndex()]);
  // Preserve the original embedded query if a roster is incomplete or exceeds the API row limit.
  if (rows.some(m => !teams.has(m.team_1_id) || !teams.has(m.team_2_id) || [m.team_1_player_1_id,m.team_1_player_2_id,m.team_2_player_1_id,m.team_2_player_2_id]
    .some(id => id && !players.has(id)))) return getMatches();
  return rows.map(m => normalizeMatchRoster({
    ...m,
    team_1:teams.get(m.team_1_id),
    team_2:teams.get(m.team_2_id),
    team_1_player_1:players.get(m.team_1_player_1_id),
    team_1_player_2:players.get(m.team_1_player_2_id),
    team_2_player_1:players.get(m.team_2_player_1_id),
    team_2_player_2:players.get(m.team_2_player_2_id)
  }));
}

const teamIndex = cache(async () => {
  noStore();
  if (!supabase) return new Map<string, Team>();
  const client = supabase;
  const [{data,error},players] = await Promise.all([
    client.from("teams").select("*").order("created_at",{ascending:false}), rosterIndex()
  ]);
  if (error) throw error;
  const teams = new Map<string,Team>();
  for (const team of (data ?? []) as Team[]) {
    teams.set(team.id,{...team,player_1:players.get(team.player_1_id),player_2:players.get(team.player_2_id)});
  }
  return teams;
});

export async function getHistoryTeams() {
  return Array.from((await teamIndex()).values());
}

export async function getHistoryEntries():Promise<TournamentTeam[]> {
  noStore();
  if (!supabase) return [];
  const client = supabase;
  const fetchRows = async () => {
    const ids = await getSelectedTournamentIds();
    if (ids && !ids.length) return [];
    let query = client.from("tournament_teams").select("*").order("created_at",{ascending:true});
    if (ids) query = query.in("tournament_id",ids);
    const {data,error} = await query;
    if (error) throw error;
    return (data ?? []) as TournamentTeam[];
  };
  const [rows,teams,players] = await Promise.all([fetchRows(),teamIndex(),rosterIndex()]);
  if (rows.some(r=>!teams.has(r.team_id)||!players.has(r.player_1_id)||!players.has(r.player_2_id))) return getTournamentTeams();
  return rows.map(r=>normalizeTournamentTeamRoster({...r,team:teams.get(r.team_id),
    player_1:players.get(r.player_1_id),player_2:players.get(r.player_2_id)}));
}

export async function getHistoryAmericano():Promise<AmericanoMatch[]> {
  noStore();
  if (!supabase) return [];
  const client = supabase;
  const fetchRows = async () => {
    const ids = await getSelectedTournamentIds();
    if (ids && !ids.length) return [];
    let query = client.from("americano_matches").select("*").order("round_number").order("court_number");
    if (ids) query = query.in("tournament_id",ids);
    const {data,error} = await query;
    if (error?.code === "42P01" || error?.code === "PGRST205") return [];
    if (error) throw error;
    return (data ?? []) as AmericanoMatch[];
  };
  const [rows,teams,players] = await Promise.all([fetchRows(),teamIndex(),rosterIndex()]);
  if (rows.some(r=>[r.side_1_team_id,r.side_2_team_id].some(id=>id&&!teams.has(id)) ||
    [r.side_1_player_1_id,r.side_1_player_2_id,r.side_2_player_1_id,r.side_2_player_2_id].some(id=>id&&!players.has(id)))) return getAmericanoMatches();
  return rows.map(r=>({...r,
    side_1_team:teams.get(r.side_1_team_id ?? "") ?? null,
    side_2_team:teams.get(r.side_2_team_id ?? "") ?? null,
    side_1_player_1:players.get(r.side_1_player_1_id ?? "") ?? null,
    side_1_player_2:players.get(r.side_1_player_2_id ?? "") ?? null,
    side_2_player_1:players.get(r.side_2_player_1_id ?? "") ?? null,
    side_2_player_2:players.get(r.side_2_player_2_id ?? "") ?? null
  }));
}
