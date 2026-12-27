import { FindRows } from "@/components/FindRows";
import Link from "next/link";
import { Activity, Award, Star } from "lucide-react";
import { EmptyState } from "@/components/EmptyState";
import { PlayerLeaderboard, RecordStrip } from "@/components/Leaderboard";
import { getHistoryMatches, getPlayerRatings, getHistoryPlayers, getPredictions, getHistoryEntries, getTournaments } from "@/lib/data";
import { applyLatestPredictionOutcomes } from "@/lib/prediction-outcomes";
import { applyPlayerRankMovement } from "@/lib/rank-movement";
import { applyPlayerRatings } from "@/lib/ratings";
import { calculatePlayerStats } from "@/lib/scoring";
import { playersFromTeams, rankingScope } from "@/lib/scope";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function PlayersPage() {
  const [players, tournamentTeams, results, events, ratings, predictions] = await Promise.all([getHistoryPlayers(), getHistoryEntries(), getHistoryMatches(), getTournaments(), getPlayerRatings(), getPredictions(undefined, false)]);
  const { teams, matches, tournaments } = rankingScope(events, results, tournamentTeams);
  const scopedPlayers = playersFromTeams(players, teams, matches);
  const rows = applyPlayerRankMovement(
    applyLatestPredictionOutcomes(
      applyPlayerRatings(calculatePlayerStats(scopedPlayers, teams, matches, tournaments), ratings),
      predictions,
      events,
      tournamentTeams
    ),
    matches,
    tournaments
  );
  if (!rows.length) return <EmptyState title="No ranked players yet" body="Rankings appear when teams enter a ranked tournament." />;
  return (
    <div className="space-y-4">
      <section className="court-panel rounded-lg p-5 text-white">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div><p className="text-sm font-bold uppercase text-limeball">Individual rankings</p><h1 className="mt-1 text-3xl font-black">Players leaderboard</h1></div>
          <div className="flex flex-wrap gap-2 self-start"><Link href="/awards" className="btn-secondary"><Award className="h-4 w-4" /> Awards</Link><Link href="/performance" className="btn-secondary"><Activity className="h-4 w-4" /> Performance</Link><Link href="/ratings" className="btn-primary"><Star className="h-4 w-4" /> Rate players</Link></div>
        </div>
      </section>
      <RecordStrip rows={rows} />
      <FindRows label="Find a player"><PlayerLeaderboard rows={rows} showRating /></FindRows>
    </div>
  );
}
