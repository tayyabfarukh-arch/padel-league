import Link from "next/link";
import { ArrowUpRight, Crown, CalendarDays, Layers, ArrowRight } from "lucide-react";
import { EmptyState } from "@/components/EmptyState";
import { Scoreboard, Spotlight } from "@/components/Matchday";
import type { Team, Player } from "@/lib/types";
import { PlayerAvatar, TeamAvatar } from "@/components/Avatar";
import { getAmericanoMatches, getCourtStreams, getMatches, getPlayerRatings, getPlayers, getPredictions, getTournamentTeams, getTournaments } from "@/lib/data";
import { courtStreamUrl, teamLabel, stageLabel } from "@/lib/format";
import { calculatePlayerStats, calculateTeamStats } from "@/lib/scoring";
import { applyPlayerRatings, applyTeamRatings } from "@/lib/ratings";
import { applyPlayerRankMovement, applyTeamRankMovement } from "@/lib/rank-movement";
import { applyLatestPredictionOutcomes } from "@/lib/prediction-outcomes";
import { playersFromTeams, teamsFromTournamentTeams } from "@/lib/scope";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function Home() {
  const [players, tournamentTeams, tournaments, matches, americanoMatches, courtStreams, ratings, predictions] = await Promise.all([
    getPlayers(),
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

  const active=tournaments.find(t=>t.status==="active");
  const next=tournaments.filter(t=>t.status==="upcoming").sort((a,b)=>a.start_date.localeCompare(b.start_date))[0];
  const event=active||next||tournaments[0];
  if(!event) return <EmptyState title="No tournaments in this circle" body="Choose a different circle above to see more matches." />;
  const link=(t:typeof event)=>t.status==="completed"?"/tournaments/"+t.id:(t.status==="active"?"/current":"/upcoming")+"?tournament="+t.id;
  const date=(d:string)=>new Date(d.slice(0,10)+"T12:00:00Z").toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"});
  const side=(team?:Team|null,p?:Player|null,q?:Player|null)=>({
    name:team ? teamLabel(team) : [p?.name,q?.name].filter(Boolean).join(" / ") || "TBD",
    pic:team?.team_photo_url || team?.player_1?.photo_url || p?.photo_url || "",
    second:team?.team_photo_url ? "" : team?.player_2?.photo_url || q?.photo_url || ""
  });
  const index = new Map(tournaments.map(t=>[t.id,t]));
  const feed=[
    ...matches.map(m=>({id:m.id,tid:m.tournament_id,court:m.court_number,when:m.played_at||m.submitted_at||m.created_at,
      stage:m.stage==="group"?"Group "+(m.group_name||"") :stageLabel(m.stage),round:m.round_number,
      a:side(m.team_1),b:side(m.team_2),x:m.team_1_games,y:m.team_2_games,win:m.winner_team_id===m.team_1_id?1:m.winner_team_id===m.team_2_id?2:0,
      video:courtStreamUrl(m,courtStreams)})),
    ...americanoMatches.map(m=>({id:m.id,tid:m.tournament_id,court:m.court_number,when:m.played_at||m.submitted_at||m.created_at,
      stage:"Round "+m.round_number,round:m.round_number,
      a:side(m.side_1_team,m.side_1_player_1,m.side_1_player_2),b:side(m.side_2_team,m.side_2_player_1,m.side_2_player_2),
      x:m.side_1_points,y:m.side_2_points,win:m.winner_side||0,video:courtStreamUrl(m,courtStreams)}))
  ].flatMap(m=>{
    const t=index.get(m.tid);
    if(!t || (m.x==null && t.status==="completed")) return [];
    return [{...m,href:link(t),event:t.name,date:date(t.start_date),start:t.start_date,status:t.status}];
  });
  const people=playerStats.map((s,i)=>({
    id:s.player.id,name:s.player.name,photo:s.player.photo_url,rank:i+1,rating:s.rating?.toFixed(2)??"—",
    wins:s.wins,played:s.played,losses:s.losses,draws:s.draws,titles:s.titles,points:s.points,
    finals:s.finalsPlayed,semis:s.semifinalsPlayed,partner:s.bestPartner?.name
  }));
  return <div className="matchday">
    <div className="centre">
      <section className="feature">
        <div className="tag">{active?"In progress":next?"Up next":"Latest tournament"}</div>
        <h1>{event.name}</h1>
        <div className="meta"><CalendarDays size={15}/>{date(event.start_date)} <Layers size={15}/>{event.tournament_format==="regular"?"Doubles":event.tournament_format==="team_americano"?"Team Americano":"Singles Americano"}</div>
        <Link href={link(event)}>View tournament <ArrowUpRight size={17}/></Link>
      </section>
      <Scoreboard rows={feed}/>
      <section className="box leaders">
        <div className="boxhead"><h2>Team rankings</h2><Link href="/teams">All teams <ArrowRight size={15}/></Link></div>
        <div className="clubrow"><span>#</span><span>Team</span><span>Wins</span><span>Pts</span><span>Rating</span></div>
        {teamStats.slice(0,5).map((s,i)=><Link className="clubrow" key={s.team.id} href={"/teams/"+s.team.id}>
          <b>{i+1}</b><div><TeamAvatar team={s.team} size={34}/><strong>{teamLabel(s.team)}</strong></div>
          <span>{s.wins}</span><span>{s.points}</span><b>{s.rating?.toFixed(2)??"—"}</b></Link>)}
        {!teamStats.length&&<p className="p-4">No ranked teams in this circle.</p>}
      </section>
    </div>
    <aside className="insight">
      {people.length>0&&<Spotlight people={people}/>}
      <section className="box">
        <div className="boxhead"><h2>Top players</h2><Link href="/players">View all <ArrowRight size={14}/></Link></div>
        {playerStats.slice(0,5).map((s,i)=><Link className="mini" key={s.player.id} href={"/players/"+s.player.id}><span>{i+1}</span><PlayerAvatar player={s.player} size={33}/><b>{s.player.name}</b><strong>{s.rating?.toFixed(2)??"—"}</strong></Link>)}
        {!people.length&&<p className="p-4">No ranked players yet.</p>}
      </section>
      {lastChampion&&<section className="box">
        <div className="boxhead"><h2>Champions</h2><Crown size={18} color="#eab956"/></div>
        {completed.filter(t=>t.champion).slice(0,3).map(t=><Link className="mini" href={link(t)} key={t.id}><TeamAvatar team={t.champion} size={36}/><b>{teamLabel(t.champion)}<small>{t.name}</small></b></Link>)}
      </section>}
    </aside>
  </div>
}
