import { EmptyState } from "@/components/EmptyState";
import { TeamLeaderboardFilter } from "@/components/TeamLeaderboardFilter";
import { getHistoryMatches, getPlayerRatings, getHistoryEntries, getTournaments } from "@/lib/data";
import { applyTeamRatings } from "@/lib/ratings";
import { applyTeamRankMovement } from "@/lib/rank-movement";
import { calculateTeamStats } from "@/lib/scoring";
import { rankingScope } from "@/lib/scope";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function TeamsPage() {
  const [tournamentTeams, results, events, ratings] = await Promise.all([getHistoryEntries(), getHistoryMatches(), getTournaments(), getPlayerRatings()]);
  const { teams, matches, tournaments } = rankingScope(events, results, tournamentTeams);
  const rows = applyTeamRankMovement(
    applyTeamRatings(calculateTeamStats(teams, matches, tournaments), ratings),
    matches,
    tournaments
  );
  if (!rows.length) return <EmptyState title="No ranked teams yet" body="Rankings appear when teams enter a ranked tournament." />;
  return (
    <div className="space-y-4">
      <section className="court-panel rounded-lg p-5 text-white">
        <p className="text-sm font-bold uppercase text-limeball">Partnership rankings</p>
        <h1 className="mt-1 text-3xl font-black">Teams leaderboard</h1>
      </section>
      <TeamLeaderboardFilter rows={rows} />
    </div>
  );
}
