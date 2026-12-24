import Link from "next/link";
import { ArrowDown, ArrowUp, BadgeCheck, ChevronDown } from "lucide-react";
import { formatPercent, teamLabel } from "@/lib/format";
import type { PlayerStats, TeamStats } from "@/lib/types";
import { PlayerAvatar, TeamAvatar } from "./Avatar";

type DetailItem = [string, string | number];

export function TeamLeaderboard({ rows, limit, showRating = false }: { rows: TeamStats[]; limit?: number; showRating?: boolean }) {
  const displayRows = limit ? rows.slice(0, limit) : rows;

  return (
    <div className="leaderboard-table sport-card overflow-hidden">
      <div className="md:hidden">
        {displayRows.map((row, index) => (
          <MobileTeamRow key={row.team.id} row={row} index={index} showRating={showRating} />
        ))}
      </div>

      <div className="leaderboard-scroll hidden overflow-x-auto md:block">
        <div className={`leaderboard-grid ${showRating ? "leaderboard-grid--rated min-w-[1184px]" : "leaderboard-grid--standard min-w-[1112px]"}`}>
          <Header label="Team" showRating={showRating} />
          {displayRows.map((row, index) => (
            <Link
              href={`/teams/${row.team.id}`}
              key={row.team.id}
              data-search={[teamLabel(row.team), row.team.player_1?.name, row.team.player_2?.name].join(" ")}
              className={`leaderboard-row rank-row rank-row--${index + 1} grid ${showRating ? "leaderboard-grid--rated grid-cols-[56px_260px_repeat(14,72px)]" : "leaderboard-grid--standard grid-cols-[56px_260px_repeat(13,72px)]"} border-b border-slate-100 transition last:border-b-0 hover:bg-emerald-50/60`}
            >
              <RankCell index={index} movement={row.rankMovement} tournamentName={row.rankMovementTournamentName} />
              <div className="leaderboard-identity flex min-w-0 items-center gap-3 p-3">
                <TeamAvatar team={row.team} size={42} />
                <div className="min-w-0">
                  <p className="truncate font-black text-slate-950">{teamLabel(row.team)}</p>
                  <p className="truncate text-xs font-semibold text-slate-500">{row.gamesWon}-{row.gamesLost} score</p>
                </div>
              </div>
              {teamDetails(row, showRating).slice(0, showRating ? 14 : 13).map(([label, value]) => (
                <TableMetric key={label} value={value} featured={label === (showRating ? "Rating" : "Pts")} />
              ))}
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}

export function PlayerLeaderboard({ rows, limit, showRating = false }: { rows: PlayerStats[]; limit?: number; showRating?: boolean }) {
  const displayRows = limit ? rows.slice(0, limit) : rows;

  return (
    <div className="leaderboard-table sport-card overflow-hidden">
      <div className="md:hidden">
        {displayRows.map((row, index) => (
          <MobilePlayerRow key={row.player.id} row={row} index={index} showRating={showRating} />
        ))}
      </div>

      <div className="leaderboard-scroll hidden overflow-x-auto md:block">
        <div className={`leaderboard-grid ${showRating ? "leaderboard-grid--rated min-w-[1184px]" : "leaderboard-grid--standard min-w-[1112px]"}`}>
          <Header label="Player" showRating={showRating} />
          {displayRows.map((row, index) => (
            <Link
              href={`/players/${row.player.id}`}
              key={row.player.id}
              data-search={row.player.name}
              className={`leaderboard-row rank-row rank-row--${index + 1} grid ${showRating ? "leaderboard-grid--rated grid-cols-[56px_260px_repeat(14,72px)]" : "leaderboard-grid--standard grid-cols-[56px_260px_repeat(13,72px)]"} border-b border-slate-100 transition last:border-b-0 hover:bg-emerald-50/60`}
            >
              <RankCell index={index} movement={row.rankMovement} tournamentName={row.rankMovementTournamentName} />
              <div className="leaderboard-identity flex min-w-0 items-center gap-3 p-3">
                <PlayerAvatar player={row.player} size={42} />
                <div className="min-w-0">
                  <p className="flex min-w-0 items-center gap-1 font-black text-slate-950"><span className="truncate">{row.player.name}</span><VerifiedPlayer player={row.player} /><ChampionEmoji champion={row.latestTournamentChampion} /><PredictionEmoji outcome={row.predictionOutcome} /></p>
                  <p className="truncate text-xs font-semibold text-slate-500">{row.gamesWon}-{row.gamesLost} score</p>
                </div>
              </div>
              {playerDetails(row, showRating).slice(0, showRating ? 14 : 13).map(([label, value]) => (
                <TableMetric key={label} value={value} featured={label === (showRating ? "Rating" : "Pts")} dark />
              ))}
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}

function MobileTeamRow({ row, index, showRating }: { row: TeamStats; index: number; showRating: boolean }) {
  const name = teamLabel(row.team);

  return (
    <details data-search={[name, row.team.player_1?.name, row.team.player_2?.name].join(" ")} className={`rank-row rank-row--${index + 1} group border-b border-slate-100 last:border-b-0`}>
      <summary className="grid min-h-[66px] cursor-pointer list-none grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-1.5 p-3 transition hover:bg-emerald-50/60 [&::-webkit-details-marker]:hidden">
        <RankBadge index={index} movement={row.rankMovement} tournamentName={row.rankMovementTournamentName} />
        <div className="flex min-w-0 items-center gap-2">
          <TeamAvatar team={row.team} size={38} />
          <div className="min-w-0">
            <p className="truncate whitespace-nowrap text-[13px] font-black leading-none text-slate-950">{name}</p>
            <p className="truncate text-xs font-semibold text-slate-500">{row.gamesWon}-{row.gamesLost} score</p>
          </div>
        </div>
        <MobileSummaryStats wins={row.wins} points={row.points} rating={row.rating} showRating={showRating} />
        <ChevronDown className="h-4 w-4 text-slate-400 transition group-open:rotate-180" />
      </summary>
      <ExpandedDetails href={`/teams/${row.team.id}`} title={name} items={teamDetails(row, showRating)} />
    </details>
  );
}

function MobilePlayerRow({ row, index, showRating }: { row: PlayerStats; index: number; showRating: boolean }) {
  return (
    <details data-search={row.player.name} className={`rank-row rank-row--${index + 1} group border-b border-slate-100 last:border-b-0`}>
      <summary className="grid cursor-pointer list-none grid-cols-[auto_1fr_auto_auto] items-center gap-2 p-3 transition hover:bg-emerald-50/60 [&::-webkit-details-marker]:hidden">
        <RankBadge index={index} movement={row.rankMovement} tournamentName={row.rankMovementTournamentName} />
        <div className="flex min-w-0 items-center gap-3">
          <PlayerAvatar player={row.player} size={42} />
          <div className="min-w-0">
            <p className="flex min-w-0 items-center gap-1 font-black text-slate-950"><span className="truncate">{row.player.name}</span><VerifiedPlayer player={row.player} /><ChampionEmoji champion={row.latestTournamentChampion} /><PredictionEmoji outcome={row.predictionOutcome} /></p>
            <p className="truncate text-xs font-semibold text-slate-500">{row.gamesWon}-{row.gamesLost} score</p>
          </div>
        </div>
        <MobileSummaryStats wins={row.wins} points={row.points} rating={row.rating} showRating={showRating} dark />
        <ChevronDown className="h-4 w-4 text-slate-400 transition group-open:rotate-180" />
      </summary>
      <ExpandedDetails href={`/players/${row.player.id}`} items={playerDetails(row, showRating)} />
    </details>
  );
}

function Header({ label, showRating }: { label: string; showRating: boolean }) {
  const columns = [...(showRating ? ["Rating"] : []), "MP", "W", "D", "L", "Win %", "For", "Against", "Diff", "Pts", "SF", "SFW", "F", "Titles"];
  return (
    <div className={`leaderboard-header grid ${showRating ? "leaderboard-grid--rated grid-cols-[56px_260px_repeat(14,72px)]" : "leaderboard-grid--standard grid-cols-[56px_260px_repeat(13,72px)]"} border-b border-white/10 bg-ink text-[10px] font-black uppercase text-slate-300`}>
      <div className="p-3">Rank</div>
      <div className="p-3">{label}</div>
      {columns.map((column) => (
        <div key={column} className="p-3 text-center">{column}</div>
      ))}
    </div>
  );
}

function ExpandedDetails({ href, items, title }: { href: string; items: DetailItem[]; title?: string }) {
  return (
    <div className="border-t border-slate-100 bg-slate-50/80 p-3">
      {title ? <p className="mb-3 break-words text-base font-black text-slate-950">{title}</p> : null}
      <div className="grid grid-cols-2 gap-2">
        {items.map(([label, value]) => (
          <div key={label} className="rounded-md bg-white p-3 ring-1 ring-slate-200">
            <p className="text-[10px] font-black uppercase text-slate-500">{label}</p>
            <p className="mt-1 text-base font-black text-slate-950">{value}</p>
          </div>
        ))}
      </div>
      <Link href={href} className="btn-secondary mt-3 w-full">
        View full profile
      </Link>
    </div>
  );
}

function RankCell({ index, movement, tournamentName }: { index: number; movement?: number | null; tournamentName?: string }) {
  return (
    <div className="grid place-items-center p-3">
      <RankBadge index={index} movement={movement} tournamentName={tournamentName} />
    </div>
  );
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
      <span className={`rank-badge--${index + 1} grid h-8 w-8 place-items-center rounded-md bg-slate-100 text-sm font-black text-slate-600`}>
        #{index + 1}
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

function MobileSummaryStats({
  wins,
  points,
  rating,
  showRating,
  dark = false
}: {
  wins: number;
  points: number;
  rating?: number | null;
  showRating: boolean;
  dark?: boolean;
}) {
  return (
    <div className="flex shrink-0 items-center gap-1.5">
      <span className="min-w-9 rounded-md bg-slate-100 px-1.5 py-1 text-center">
        <span className="block text-[9px] font-black uppercase text-slate-500">W</span>
        <span className="block text-sm font-black leading-none text-slate-950">{wins}</span>
      </span>
      <span className={`min-w-11 rounded-md px-1.5 py-1 text-center text-white shadow-sm ${dark ? "bg-ink" : "bg-court"}`}>
        <span className="block text-[9px] font-black uppercase opacity-75">{showRating ? "Rating" : "Pts"}</span>
        <span className="block text-sm font-black leading-none">{showRating ? formatRating(rating) : signed(points)}</span>
      </span>
    </div>
  );
}

function TableMetric({ value, featured = false, dark = false }: { value: string | number; featured?: boolean; dark?: boolean }) {
  return (
    <div className={`leaderboard-metric grid place-items-center p-3 text-center text-sm font-black ${featured ? (dark ? "text-ink" : "text-court") : "text-slate-700"}`}>
      {value}
    </div>
  );
}

function teamDetails(row: TeamStats, showRating = false): DetailItem[] {
  return [
    ...(showRating ? [["Rating", formatRating(row.rating)] as DetailItem] : []),
    ["MP", row.played],
    ["W", row.wins],
    ["D", row.draws],
    ["L", row.losses],
    ["Win %", formatPercent(row.wins, row.played)],
    ["Score for", row.gamesWon],
    ["Score against", row.gamesLost],
    ["Score diff", signed(row.gameDiff)],
    ["Pts", signed(row.points)],
    ["SF", row.semifinalsPlayed],
    ["SFW", row.semifinalsWon],
    ["F", row.finalsPlayed],
    ["Titles", row.titles],
    ["Best finish", row.bestFinish]
  ];
}

function playerDetails(row: PlayerStats, showRating = false): DetailItem[] {
  return [
    ...(showRating ? [["Rating", formatRating(row.rating)] as DetailItem] : []),
    ["MP", row.played],
    ["W", row.wins],
    ["D", row.draws],
    ["L", row.losses],
    ["Win %", formatPercent(row.wins, row.played)],
    ["Score for", row.gamesWon],
    ["Score against", row.gamesLost],
    ["Score diff", signed(row.gameDiff)],
    ["Pts", signed(row.points)],
    ["SF", row.semifinalsPlayed],
    ["SFW", row.semifinalsWon],
    ["F", row.finalsPlayed],
    ["Titles", row.titles],
    ["Best finish", row.bestFinish]
  ];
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
