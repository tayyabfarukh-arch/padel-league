import Link from "next/link";
import { TournamentExperience } from "@/components/TournamentExperience";
import { TournamentSwitcher } from "@/components/TournamentSwitcher";
import { getTournaments } from "@/lib/data";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function CurrentTournamentPage({ searchParams }: { searchParams?: { tournament?: string } }) {
  const tournaments = await getTournaments();
  const active = tournaments
    .filter((item) => item.status === "active")
    .sort((a, b) => a.start_date.localeCompare(b.start_date) || a.created_at.localeCompare(b.created_at));
  const tournament = active.find((item) => item.id === searchParams?.tournament) ?? active[0];
  if (!tournament) return <section className="feature"><div className="tag">Between events</div><h1>No live matches</h1><div className="meta">Check the schedule or catch up on results.</div><div className="flex flex-wrap gap-2"><Link href="/upcoming">Upcoming events</Link><Link href="/tournaments">Past results</Link></div></section>;

  return (
    <div className="space-y-5">
      {active.length > 1 ? <TournamentSwitcher tournaments={active} selectedId={tournament.id} basePath="/current" status="active" /> : null}
      <TournamentExperience
        tournament={tournament}
        allowScoreEntry={tournament.public_scoring_enabled === true}
      />
    </div>
  );
}
