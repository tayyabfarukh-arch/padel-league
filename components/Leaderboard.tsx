import Link from "next/link";
import { ArrowDown, ArrowUp, BadgeCheck, ChevronDown, Trophy, Target, Activity } from "lucide-react";
import { formatPercent, teamLabel } from "@/lib/format";
import type { Match, PlayerStats, TeamStats } from "@/lib/types";
import { PlayerAvatar, TeamAvatar } from "./Avatar";

type Standing = TeamStats | PlayerStats;
const label=(s:Standing)=>"player" in s?s.player.name:teamLabel(s.team);
const profile=(s:Standing)=>"player" in s?"/players/"+s.player.id:"/teams/"+s.team.id;
function Portrait({row,size=38}:{row:Standing;size?:number}){
  return "player" in row?<PlayerAvatar player={row.player} size={size}/>:<TeamAvatar team={row.team} size={size}/>;
}

export function RecordStrip({rows}:{rows:Standing[]}){
  const metrics=[["wins","Most wins",Target],["titles","Most titles",Trophy],["played","Most matches",Activity]] as const;
  if(!rows.some(s=>s.played))return null;
  return <section className="record-strip" aria-label="Stat leaders">
    {metrics.map(([key,title,Icon])=>{
      const high=Math.max(...rows.map(s=>s[key]));
      const tied=rows.filter(s=>s[key]===high);
      if(!high)return null;
      return <article key={key}>
        <div><Icon size={15}/>{title}</div>
        <div><Portrait row={tied[0]} size={34}/><Link prefetch={false} href={profile(tied[0])}>{label(tied[0])}</Link><strong>{high}</strong></div>
        {tied.length>1&&<details><summary>{tied.length-1} more tied</summary>{tied.slice(1).map(s=><Link prefetch={false} key={profile(s)} href={profile(s)}>{label(s)}</Link>)}</details>}
      </article>
    })}
  </section>;
}

type Options={limit?:number;showRating?:boolean};
export function TeamLeaderboard({rows,limit,showRating=false,matches}:{rows:TeamStats[];matches?:Match[]}&Options){
  return <Board rows={rows.slice(0,limit)} rating={showRating} matches={matches} title="Team"/>;
}
export function PlayerLeaderboard({rows,limit,showRating=false}:{rows:PlayerStats[]}&Options){
  return <Board rows={rows.slice(0,limit)} rating={showRating} title="Player"/>;
}

function Form({teamId,games}:{teamId:string;games:Match[]}){
  const results=games.filter(m=>m.team_1_id===teamId||m.team_2_id===teamId).slice(-5);
  return <span className="streak" title="Last five matches, newest on the right">
    {Array.from({length:5},(_,i)=>{
      const m=results[i+results.length-5];
      if(!m)return <i key={i} aria-hidden="true">·</i>;
      const result=!m.winner_team_id?"Draw":m.winner_team_id===teamId?"Win":"Loss";
      return <i key={i} data-result={result} aria-label={result} title={result}>{result[0]}</i>
    })}
  </span>;
}

function Board({rows,title,rating,matches}:{rows:Standing[];title:string;rating:boolean;matches?:Match[]}){
  const games=matches?.filter(m=>m.team_1_games!=null&&m.team_2_games!=null)
    .sort((a,b)=>(a.played_at||a.submitted_at||a.created_at).localeCompare(b.played_at||b.submitted_at||b.created_at));
  return <section className="standings" aria-label={title+" standings"}>
    <div className="standing-line standing-head">
      <span>#</span><span>{title}</span><span title="Matches played">MP</span><span title="Wins">W</span>
      <span className="fold">D</span><span className="fold">L</span>
      <span className="wide">{games?"Last five":"Win rate"}</span>
      <span className="fold">{games?"For – Ag.":"Titles"}</span>
      <span className="key-stat">{rating?"Rating":"Pts"}</span><span/>
    </div>
    {rows.map((s,index)=>{
      const name=label(s);
      const partners="team" in s?[s.team.player_1?.name,s.team.player_2?.name].filter(Boolean).join(" / "):"";
      const pct=formatPercent(s.wins,s.played);
      const record=[["Played",s.played],["Wins",s.wins],["Draws",s.draws],["Losses",s.losses],["Win rate",pct],["For",s.gamesWon],["Against",s.gamesLost],["Difference",signed(s.gameDiff)],["Points",signed(s.points)]];
      if(!games)record.push(["Semifinals won / played",s.semifinalsWon+" / "+s.semifinalsPlayed],["Finals won / played",s.finalsWon+" / "+s.finalsPlayed],["Titles",s.titles],["Best finish",s.bestFinish]);
      return <details className="rank-row" key={profile(s)} data-search={name+" "+partners}>
        <summary className="standing-line">
          <RankBadge index={index} movement={s.rankMovement} tournamentName={s.rankMovementTournamentName}/>
          <span className="competitor"><Portrait row={s}/>
            <span><span className="identity"><Link prefetch={false} title={name} href={profile(s)}>{name}</Link>
              {"player" in s&&<><VerifiedPlayer player={s.player}/><ChampionEmoji champion={s.latestTournamentChampion}/><PredictionEmoji outcome={s.predictionOutcome}/></>}
            </span><small>{partners||s.gamesWon+" for · "+s.gamesLost+" against"}</small></span>
          </span>
          <span>{s.played}</span><b>{s.wins}</b><span className="fold">{s.draws}</span><span className="fold">{s.losses}</span>
          <span className="wide">{games&&"team" in s?<Form teamId={s.team.id} games={games}/>:<span className="win-meter">{pct}<i><i style={{width:pct}}/></i></span>}</span>
          <span className="fold">{games?s.gamesWon+" – "+s.gamesLost:s.titles}</span>
          <strong className="key-stat">{rating?formatRating(s.rating):signed(s.points)}</strong>
          <ChevronDown size={16} aria-label="Show statistics"/>
        </summary>
        <div className="stat-breakdown">
          <Link prefetch={false} href={profile(s)}>{name} ↗</Link>
          {games&&"team" in s&&<Form teamId={s.team.id} games={games}/>}
          <dl>{record.map(([key,value])=><div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>
        </div>
      </details>
    })}
    {!rows.length&&<p className="p-4">No entries yet.</p>}
  </section>
}

function RankBadge({ index, movement, tournamentName }: { index: number; movement?: number | null; tournamentName?: string }) {
  const movedUp = Number(movement) > 0;
  const movedDown = Number(movement) < 0;
  const movementLabel = movedUp
    ? `Up ${movement} ${movement === 1 ? "rank" : "ranks"}${tournamentName ? ` after ${tournamentName}` : ""}`
    : movedDown
      ? `Down ${Math.abs(Number(movement))} ${Math.abs(Number(movement)) === 1 ? "rank" : "ranks"}${tournamentName ? ` after ${tournamentName}` : ""}`
      : "";
  return (
    <span className="flex w-9 shrink-0 flex-col items-center gap-0.5">
      <span className="place-no">
        {String(index + 1).padStart(2,"0")}
      </span>
      {movedUp || movedDown ? (
        <span
          className={`inline-flex items-center text-[11px] font-black leading-none ${movedUp ? "text-emerald-700" : "text-red-700"}`}
          title={movementLabel}
          aria-label={movementLabel}
        >
          {movedUp ? <ArrowUp className="h-3.5 w-3.5 stroke-[3.5]" aria-hidden="true" /> : <ArrowDown className="h-3.5 w-3.5 stroke-[3.5]" aria-hidden="true" />}
          {Math.abs(Number(movement))}
        </span>
      ) : null}
    </span>
  );
}

function signed(value: number) {
  return value > 0 ? `+${value}` : value;
}

function formatRating(value?: number | null) {
  return value == null ? "-" : value.toFixed(2);
}

function VerifiedPlayer({ player }: { player: PlayerStats["player"] }) {
  if (!player.user_id) return null;
  return <BadgeCheck className="h-4 w-4 shrink-0 fill-emerald-100 text-emerald-600" aria-label="Verified player account" />;
}

function PredictionEmoji({ outcome }: { outcome?: PlayerStats["predictionOutcome"] }) {
  if (!outcome) return null;
  const correct = outcome === "correct";
  const noVote = outcome === "no_vote";
  return (
    <span
      className="shrink-0 text-base leading-none"
      role="img"
      aria-label={correct ? "Correct latest tournament prediction" : noVote ? "No latest tournament prediction" : "Wrong latest tournament prediction"}
      title={correct ? "Correct latest tournament prediction" : noVote ? "No prediction submitted" : "Wrong latest tournament prediction"}
    >
      {correct ? "😎" : noVote ? "🐀" : "🐒"}
    </span>
  );
}

function ChampionEmoji({ champion }: { champion?: boolean }) {
  if (!champion) return null;
  return <span className="shrink-0 text-base leading-none" role="img" aria-label="Latest tournament champion" title="Latest tournament champion">👑</span>;
}
