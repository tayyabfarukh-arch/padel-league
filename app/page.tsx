import Link from "next/link";
import { ArrowUpRight, Crown, Handshake, Trophy } from "lucide-react";
import { EmptyState } from "@/components/EmptyState";
import { MatchCard } from "@/components/MatchCard";
import { PlayerAvatar, TeamAvatar } from "@/components/Avatar";
import { getAmericanoMatches, getCourtStreams, getMatches, getPlayerRatings, getPlayers, getPredictions, getTournamentPlayers, getTournamentTeams, getTournaments } from "@/lib/data";
import { courtStreamUrl, teamLabel } from "@/lib/format";
import { calculatePlayerStats, calculateTeamStats } from "@/lib/scoring";
import { applyPlayerRatings, applyTeamRatings } from "@/lib/ratings";
import { applyPlayerRankMovement, applyTeamRankMovement } from "@/lib/rank-movement";
import { applyLatestPredictionOutcomes } from "@/lib/prediction-outcomes";
import { playersFromTeams, teamsFromTournamentTeams } from "@/lib/scope";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function Home() {
  const [players, tournamentPlayers, tournamentTeams, tournaments, matches, americanoMatches, courtStreams, ratings, predictions] = await Promise.all([
    getPlayers(),
    getTournamentPlayers(),
    getTournamentTeams(),
    getTournaments(),
    getMatches(),
    getAmericanoMatches(),
    getCourtStreams(),
    getPlayerRatings(),
    getPredictions()
  ]);
  const regularTournamentIds = new Set(tournaments.filter((item) => item.tournament_format === "regular").map((item) => item.id));
  const regularTournamentTeams = tournamentTeams.filter((item) => regularTournamentIds.has(item.tournament_id));
  const teams = teamsFromTournamentTeams(regularTournamentTeams);
  const scopedPlayers = playersFromTeams(players, teams, matches);
  const active = tournaments.find((tournament) => tournament.status === "active");
  const heroTournamentTeams = active
    ? tournamentTeams.filter((entry) => entry.tournament_id === active.id)
    : tournamentTeams;
  const heroTeams = teamsFromTournamentTeams(heroTournamentTeams);
  const heroPlayers = playersFromTeams(players, heroTeams, active ? matches.filter((match) => match.tournament_id === active.id) : matches);
  const heroMatches = active
    ? matches.filter((match) => match.tournament_id === active.id)
    : matches;
  const completed = tournaments.filter((tournament) => tournament.status === "completed" && tournament.tournament_format === "regular");
  const lastChampion = completed[0]?.champion;
  const teamStats = applyTeamRankMovement(
    applyTeamRatings(calculateTeamStats(teams.filter((team) => team.is_active !== false), matches, tournaments), ratings),
    matches,
    tournaments
  );
  const playerStats = applyPlayerRankMovement(
    applyLatestPredictionOutcomes(
      applyPlayerRatings(calculatePlayerStats(scopedPlayers, teams, matches, tournaments), ratings),
      predictions,
      tournaments,
      tournamentTeams
    ),
    matches,
    tournaments
  );
  const latestResults = matches.filter((match) => match.winner_team_id).slice(0, 3);
  const upcoming = matches.filter((match) => !match.winner_team_id).slice(0, 3);
  const activeIsAmericano = Boolean(active && active.tournament_format !== "regular");
  const activeAmericanoMatches = active ? americanoMatches.filter((match) => match.tournament_id === active.id) : [];
  const activeAmericanoPlayers = active ? tournamentPlayers.filter((item) => item.tournament_id === active.id) : [];
  const heroTeamCount = active?.tournament_format === "singles_americano" ? 0 : heroTeams.length;
  const heroPlayerCount = active?.tournament_format === "singles_americano" ? activeAmericanoPlayers.length : heroPlayers.length;
  const heroMatchCount = activeIsAmericano ? activeAmericanoMatches.length : heroMatches.length;

  if (!tournaments.length && !teams.length && !players.length) {
    return <EmptyState title="Connect Supabase to start the league" body="Add your Supabase URL and anon key, then run the schema in supabase/schema.sql." />;
  }

  const rankings = [
    { title: "Top teams", path: "/teams", rows: teamStats.slice(0,5).map(s => ({
      id:s.team.id, name:teamLabel(s.team), avatar:<TeamAvatar team={s.team} size={36}/>, stats:s
    })) },
    { title: "Top players", path: "/players", rows: playerStats.slice(0,5).map(s => ({
      id:s.player.id, name:s.player.name, avatar:<PlayerAvatar player={s.player} size={36}/>, stats:s
    })) }
  ];
  const nextEvent = tournaments.find(t => t.status === "upcoming");
  return (
    <div className="night-home space-y-6">
      <section className="spotlight">
        <div className="eyebrow"><i/>{active ? "Tournament in progress" : "Pakistan Padel Community"}</div>
        <h1>{active?.name ?? <>Padel <em>Night</em></>}</h1>
        {active && <p>{activeIsAmericano
          ? (active.tournament_format === "singles_americano" ? "Singles" : "Team") + " Americano · " + (active.points_scoring_mode === "race_to" ? "Race to " : "Combined total ") + active.americano_target_points
          : "Group · " + (active.points_scoring_mode === "race_to" ? "Race to " : "Combined total ") + active.group_target_points + " / Final · Race to " + active.final_target_games}</p>}
        <div className="actions">
          <Link href={active ? "/current" : nextEvent ? "/upcoming" : "/tournaments"}>{active ? "Match centre" : nextEvent ? "Upcoming events" : "Tournament history"} <ArrowUpRight size={17}/></Link>
          <Link href="/partnerships"><Handshake size={17}/> Partnerships</Link>
        </div>
        <div className="counters">
          {active?.tournament_format !== "singles_americano" && <Link href="/teams"><b>{heroTeamCount}</b> Teams</Link>}
          <Link href="/players"><b>{heroPlayerCount}</b> Players</Link>
          <Link href={active ? "/current" : "/tournaments"}><b>{heroMatchCount}</b> {active ? "Matches" : "Regular matches"}</Link>
        </div>
      </section>
      {lastChampion && <Link className="champ-strip" href={"/tournaments/"+completed[0].id}>
        <TeamAvatar team={lastChampion} size={48}/>
        <div><small><Crown size={15}/> Defending champions</small><strong>{teamLabel(lastChampion)}</strong></div>
        <span>{completed[0].name}</span><ArrowUpRight size={20}/>
      </Link>}
      <div className="grid gap-6 lg:grid-cols-2">
        {rankings.map(board => <section key={board.path}>
          <div className="board-title"><h2 className="section-title">{board.title}</h2><Link href={board.path}>Full rankings <ArrowUpRight size={15}/></Link></div>
          <div className="sport-card compact">
            <div className="line"><span>#</span><span>{board.path === "/teams" ? "Team" : "Player"}</span><span>Wins</span><span>Pts</span><span>Rating</span></div>
            {board.rows.map(({id,name,avatar,stats},i) =>
              <Link className="line" href={board.path+"/"+id} key={id}>
                <b>{i+1}</b><div>{avatar}<strong>{name}</strong></div>
                <span>{stats.wins}</span><span>{stats.points}</span><b>{stats.rating?.toFixed(2) ?? "—"}</b>
              </Link>)}
            {!board.rows.length && <p className="p-4">Rankings will appear after play begins.</p>}
          </div>
        </section>)}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section>
          <h2 className="section-title">Latest results</h2>
          <div className="space-y-3">
            {!latestResults.length && <p className="sport-card p-5">No results yet.</p>}
            {latestResults.map((match) => (
              <MatchCard key={match.id} match={match} youtubeUrl={courtStreamUrl(match, courtStreams)} />
            ))}
          </div>
        </section>
        <section>
          <h2 className="section-title">Upcoming matches</h2>
          <div className="space-y-3">
            {!upcoming.length && <p className="sport-card p-5">No matches scheduled.</p>}
            {upcoming.map((match) => (
              <MatchCard key={match.id} match={match} youtubeUrl={courtStreamUrl(match, courtStreams)} />
            ))}
          </div>
        </section>
      </div>

      <section>
        <h2 className="section-title flex items-center gap-2">
          <Trophy className="h-5 w-5 text-court" /> Recent champions
        </h2>
        <div className="grid gap-3 md:grid-cols-3">
          {completed.slice(0, 6).map((tournament) => (
            <Link href={`/tournaments/${tournament.id}`} key={tournament.id} className="sport-card winner p-4 transition hover:-translate-y-0.5 hover:shadow-md">
              {tournament.champion && <TeamAvatar team={tournament.champion} size={42}/>}
              <p className="text-sm font-bold text-slate-500">{new Date(tournament.start_date).toLocaleDateString()}</p>
              <p className="mt-1 font-black text-slate-950">{tournament.name}</p>
              <p className="text-sm text-slate-600">{teamLabel(tournament.champion)}</p>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
