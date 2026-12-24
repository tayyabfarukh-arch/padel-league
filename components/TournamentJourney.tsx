"use client";

import { Trophy } from "lucide-react";
import { teamLabel } from "@/lib/format";
import { calculateGroupStandings } from "@/lib/scoring";
import { groupNamesForCount } from "@/lib/tournament-format";
import type { Match, Stage, Team, Tournament, TournamentTeam } from "@/lib/types";

type BracketFixture = { label: string; match?: Match };

export function TournamentJourney({ tournament, tournamentTeams, matches, presentationMode = false }: { tournament: Tournament; tournamentTeams: TournamentTeam[]; matches: Match[]; presentationMode?: boolean }) {
  const hasPrequarters = tournament.knockout_format === "prequarterfinal" || matches.some((match) => match.stage === "prequarterfinal");
  const hasQuarterfinals = hasPrequarters || tournament.knockout_format === "quarterfinal" || matches.some((match) => match.stage === "quarterfinal");

  const groups = groupNamesForCount(tournament.group_count);
  const groupMatches = matches.filter(m => m.stage === "group");
  const rounds: { title: string; games: BracketFixture[] }[] = [];
  if (hasPrequarters) {
    const pre = fixtures(matches, "prequarterfinal", 8, "PQF");
    rounds.push({ title: "Round of 16", games: [0,5,1,4,2,7,3,6].map(i => pre[i]) });
  }
  if (hasQuarterfinals) {
    const q = fixtures(matches, "quarterfinal", 4, "QF");
    rounds.push({ title: "Quarterfinals", games: hasPrequarters ? q : [q[0],q[2],q[1],q[3]] });
  }
  const final = fixtures(matches, "final", 1, "Final");
  rounds.push({ title: "Semifinals", games: fixtures(matches,"semifinal",2,"SF") }, { title: "Final", games: final });
  const champion = tournament.champion ?? winner(final[0].match);
  const third = matches.find(m => m.stage === "third_place");
  const slots = rounds[0].games.length * 2 / groups.length;

  return <section className="ppc-draw" aria-label="Tournament bracket">
    <div className="ppc-heading"><h2>Road to the title</h2>
      {champion && <strong><Trophy size={17}/> {teamLabel(champion)}</strong>}
    </div>
    <div className="ppc-rounds" style={{gridTemplateColumns: "repeat(" + rounds.length + ", minmax(0, 1fr))"}}>
      {rounds.map(({title,games}, r) => <section key={title} className="ppc-round">
        <h3>{r === rounds.length-1 && <Trophy size={15}/>}{title}</h3>
        {games.map((game,i) => <div key={game.label} className="ppc-slot">
          <Game game={game} sources={r ? rounds[r-1].games.slice(i*2,i*2+2) : []}/>
        </div>)}
      </section>)}
    </div>
    {third && <div className="ppc-third"><Game game={{label:"Third place",match:third}} sources={[]}/></div>}
    <details open={presentationMode || !matches.some(m=>m.stage!=="group")}>
      <summary>Group standings</summary>
      <div className="ppc-pools">{groups.map(name => {
        const rows = standingsForGroup(name,tournamentTeams,groupMatches);
        return <section key={name}><h3>Group {name}<small>Wins · Points</small></h3>
          {rows.map(({team,wins,points},i)=><div key={team.id} className={i===slots?"ppc-cut":""}>
            <span>{i+1}</span><b>{teamLabel(team)}</b><span>{wins}</span><strong>{signed(points)}</strong>
          </div>)}
          {!rows.length && <p>Awaiting teams</p>}
        </section>;
      })}</div>
    </details>
  </section>;
}

function Game({game,sources}:{game:BracketFixture; sources:BracketFixture[]}) {
  const m = game.match;
  const names = [m?.team_1,m?.team_2];
  const scores = [m?.team_1_games,m?.team_2_games];
  return <article className="ppc-game">
    <div className="ppc-meta"><span>{game.label}</span><span>{isComplete(m) ? "FT" : m?.court_number ? "Court " + m.court_number : m ? "Scheduled" : ""}</span></div>
    {names.map((team,i)=>{
      const source = sources[i];
      const side = team ?? (!m && source ? winner(source.match) : null);
      const label = side ? teamLabel(side) : source ? "Winner of " + source.label : "Awaiting qualifier";
      return <div key={i} className={side && m?.winner_team_id === side.id ? "ppc-won" : side ? "ppc-side" : "ppc-wait"}>
        <span>{label}</span><strong>{scores[i] ?? "–"}</strong>
      </div>;
    })}
  </article>;
}

function fixtures(matches: Match[], stage: Stage, count: number, prefix: string): BracketFixture[] { const stageMatches = matches.filter((match) => match.stage === stage).sort((a, b) => (a.round_number ?? 99) - (b.round_number ?? 99) || new Date(a.created_at).getTime() - new Date(b.created_at).getTime()); return Array.from({ length: count }, (_, index) => ({ label: prefix === "Final" ? "Final" : prefix === "Third place" ? "Third-place match" : `${prefix}${index + 1}`, match: stageMatches[index] })); }
function winner(match?: Match) { if (!match?.winner_team_id) return null; return match.winner_team_id === match.team_1_id ? match.team_1 : match.winner_team_id === match.team_2_id ? match.team_2 : null; }
function standingsForGroup(groupName: string, tournamentTeams: TournamentTeam[], groupMatches: Match[]) { const assignedTeams = tournamentTeams.filter((entry) => entry.group_name === groupName).map((entry) => entry.team).filter((team): team is Team => Boolean(team)); const teamIds = new Set(assignedTeams.map((team) => team.id)); return calculateGroupStandings(assignedTeams, groupMatches.filter((match) => teamIds.has(match.team_1_id) && teamIds.has(match.team_2_id))); }
function signed(value: number) { return value > 0 ? `+${value}` : String(value); }
function isComplete(match?: Match) { return Boolean(match && match.team_1_games !== null && match.team_2_games !== null); }
