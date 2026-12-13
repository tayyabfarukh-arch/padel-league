import type { Match, PlayerStats, TeamStats, Tournament } from "./types";

type TournamentContribution = { wins: number; points: number };
type RankingRow = { id: string; name: string; rating?: number | null; wins: number; points: number };

export function applyPlayerRankMovement(rows: PlayerStats[], matches: Match[], tournaments: Tournament[]) {
  const tournament = latestCompletedRegularTournament(tournaments, matches);
  if (!tournament) return rows;

  const tournamentMatches = completedTournamentMatches(matches, tournament.id);
  const ratingChanges = playerRatingChanges(tournamentMatches);
  const contributions = new Map<string, TournamentContribution>();

  tournamentMatches.forEach((match) => {
    addPlayerSideContribution(
      contributions,
      playerIdsForSide(match, 1),
      match.winner_team_id === match.team_1_id,
      Number(match.team_1_games) - Number(match.team_2_games)
    );
    addPlayerSideContribution(
      contributions,
      playerIdsForSide(match, 2),
      match.winner_team_id === match.team_2_id,
      Number(match.team_2_games) - Number(match.team_1_games)
    );
  });

  const beforeRows = rows.map((row) => {
    const contribution = contributions.get(row.player.id) ?? { wins: 0, points: 0 };
    const ratingChange = ratingChanges.get(row.player.id) ?? 0;
    return {
      id: row.player.id,
      name: row.player.name,
      rating: row.rating == null ? null : Number(row.rating) - ratingChange,
      wins: row.wins - contribution.wins,
      points: row.points - contribution.points
    };
  });

  return attachMovements(rows, beforeRows, (row) => row.player.id, tournament.name);
}

export function applyTeamRankMovement(rows: TeamStats[], matches: Match[], tournaments: Tournament[]) {
  const tournament = latestCompletedRegularTournament(tournaments, matches);
  if (!tournament) return rows;

  const rankedRows = rows.filter((row) => row.team.is_active !== false);
  const tournamentMatches = completedTournamentMatches(matches, tournament.id);
  const ratingChanges = playerRatingChanges(tournamentMatches);
  const contributions = new Map<string, TournamentContribution>();

  tournamentMatches.forEach((match) => {
    addContribution(
      contributions,
      match.team_1_id,
      match.winner_team_id === match.team_1_id,
      Number(match.team_1_games) - Number(match.team_2_games)
    );
    addContribution(
      contributions,
      match.team_2_id,
      match.winner_team_id === match.team_2_id,
      Number(match.team_2_games) - Number(match.team_1_games)
    );
  });

  const beforeRows = rankedRows.map((row) => {
    const contribution = contributions.get(row.team.id) ?? { wins: 0, points: 0 };
    const teamRatingChange = (
      (ratingChanges.get(row.team.player_1_id) ?? 0) +
      (ratingChanges.get(row.team.player_2_id) ?? 0)
    ) / 2;
    return {
      id: row.team.id,
      name: row.team.team_name || "",
      rating: row.rating == null ? null : Number(row.rating) - teamRatingChange,
      wins: row.wins - contribution.wins,
      points: row.points - contribution.points
    };
  });

  const rankedWithMovement = attachMovements(rankedRows, beforeRows, (row) => row.team.id, tournament.name);
  const movementByTeam = new Map(rankedWithMovement.map((row) => [row.team.id, row]));
  return rows.map((row) => movementByTeam.get(row.team.id) ?? row);
}

function latestCompletedRegularTournament(tournaments: Tournament[], matches: Match[]) {
  const tournamentIdsWithResults = new Set(
    matches
      .filter((match) => match.team_1_games !== null && match.team_2_games !== null)
      .map((match) => match.tournament_id)
  );
  return [...tournaments]
    .filter(
      (tournament) =>
        tournament.status === "completed" &&
        tournament.tournament_format === "regular" &&
        tournamentIdsWithResults.has(tournament.id)
    )
    .sort((first, second) => {
      const firstDate = new Date(first.end_date ?? first.start_date).getTime();
      const secondDate = new Date(second.end_date ?? second.start_date).getTime();
      return secondDate - firstDate ||
        new Date(second.start_date).getTime() - new Date(first.start_date).getTime() ||
        new Date(second.created_at).getTime() - new Date(first.created_at).getTime();
    })[0];
}

function completedTournamentMatches(matches: Match[], tournamentId: string) {
  return matches.filter(
    (match) =>
      match.tournament_id === tournamentId &&
      match.team_1_games !== null &&
      match.team_2_games !== null
  );
}

function playerRatingChanges(matches: Match[]) {
  const changes = new Map<string, number>();
  matches.forEach((match) => {
    match.rating_events?.forEach((event) => {
      changes.set(event.player_id, (changes.get(event.player_id) ?? 0) + Number(event.rating_change));
    });
  });
  return changes;
}

function addPlayerSideContribution(
  contributions: Map<string, TournamentContribution>,
  playerIds: string[],
  won: boolean,
  points: number
) {
  playerIds.filter(Boolean).forEach((playerId) => addContribution(contributions, playerId, won, points));
}

function playerIdsForSide(match: Match, side: 1 | 2) {
  const snapshotIds = side === 1
    ? [match.team_1_player_1_id, match.team_1_player_2_id]
    : [match.team_2_player_1_id, match.team_2_player_2_id];
  const team = side === 1 ? match.team_1 : match.team_2;
  const playerIds = snapshotIds.filter(Boolean).length
    ? snapshotIds
    : [team?.player_1_id, team?.player_2_id];
  return playerIds.filter((playerId): playerId is string => Boolean(playerId));
}

function addContribution(
  contributions: Map<string, TournamentContribution>,
  id: string,
  won: boolean,
  points: number
) {
  const current = contributions.get(id) ?? { wins: 0, points: 0 };
  contributions.set(id, {
    wins: current.wins + (won ? 1 : 0),
    points: current.points + points
  });
}

function attachMovements<T extends PlayerStats | TeamStats>(
  rows: T[],
  beforeRows: RankingRow[],
  getId: (row: T) => string,
  tournamentName: string
) {
  const beforeRanks = new Map(
    [...beforeRows].sort(compareRankingRows).map((row, index) => [row.id, index + 1])
  );
  const afterRanks = new Map(rows.map((row, index) => [getId(row), index + 1]));

  return rows.map((row) => {
    const id = getId(row);
    const beforeRank = beforeRanks.get(id);
    const afterRank = afterRanks.get(id);
    return {
      ...row,
      rankMovement: beforeRank && afterRank ? beforeRank - afterRank : null,
      rankMovementTournamentName: tournamentName
    };
  });
}

function compareRankingRows(first: RankingRow, second: RankingRow) {
  if (first.rating == null && second.rating != null) return 1;
  if (first.rating != null && second.rating == null) return -1;
  if (first.rating != null && second.rating != null && second.rating !== first.rating) {
    return second.rating - first.rating;
  }
  return second.wins - first.wins || second.points - first.points || first.name.localeCompare(second.name);
}
