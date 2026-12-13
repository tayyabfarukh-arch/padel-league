import { ArrowDown, ArrowUp, Minus } from "lucide-react";

export type RankingJourneyPoint = {
  tournamentId: string;
  tournamentName: string;
  date: string;
  rank: number;
  fieldSize: number;
  movement: number | null;
};

export function RankingJourneyChart({ points }: { points: RankingJourneyPoint[] }) {
  if (!points.length) return null;

  const width = Math.min(1800, Math.max(720, Math.max(1, points.length - 1) * 150 + 84));
  const height = 250;
  const paddingX = 48;
  const paddingY = 34;
  const ranks = points.map((point) => point.rank);
  const minimum = Math.max(1, Math.min(...ranks) - 1);
  const maximum = Math.max(...ranks, minimum + 2) + 1;
  const x = (index: number) => points.length === 1
    ? width / 2
    : paddingX + (index / (points.length - 1)) * (width - paddingX * 2);
  const y = (rank: number) => paddingY + ((rank - minimum) / (maximum - minimum)) * (height - paddingY * 2);
  const chartPoints = points.map((point, index) => `${x(index)},${y(point.rank)}`).join(" ");
  const latestMovement = points.at(-1)?.movement ?? 0;

  return (
    <div className="sport-card overflow-hidden p-4 sm:p-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div><p className="text-xs font-black uppercase text-slate-500">Ranking journey</p><p className="text-sm font-semibold text-slate-600">Position after each completed tournament. A lower rank number is better.</p></div>
        <MovementBadge movement={latestMovement} />
      </div>
      <div className="overflow-x-auto">
        <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full" style={{ minWidth: `${Math.max(560, width)}px` }} role="img" aria-label="Player ranking after each completed tournament">
          {[0, 1, 2, 3].map((line) => {
            const lineY = paddingY + (line / 3) * (height - paddingY * 2);
            const lineRank = Math.round(minimum + (line / 3) * (maximum - minimum));
            return <g key={line}><line x1={paddingX} x2={width - paddingX} y1={lineY} y2={lineY} stroke="#e2e8f0" strokeWidth="1" /><text x="6" y={lineY + 4} fill="#64748b" fontSize="12" fontWeight="800">#{lineRank}</text></g>;
          })}
          {points.length > 1 ? <polyline className="rating-line" points={chartPoints} fill="none" stroke="#087f5b" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round" /> : null}
          {points.map((point, index) => (
            <g key={point.tournamentId}>
              <circle className="rating-dot" style={{ animationDelay: `${index * 90}ms` }} cx={x(index)} cy={y(point.rank)} r="8" fill="#c8f135" stroke="#111a17" strokeWidth="3" />
              <text x={x(index)} y={y(point.rank) - 14} textAnchor="middle" fill="#111a17" fontSize="12" fontWeight="900">#{point.rank}</text>
              <text x={x(index)} y={height - 7} textAnchor="middle" fill="#64748b" fontSize="11" fontWeight="800">{shortTournamentName(point.tournamentName)}</text>
              <title>{point.tournamentName}: rank #{point.rank} of {point.fieldSize}</title>
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
}

export function MovementBadge({ movement }: { movement: number | null }) {
  if (movement == null || movement === 0) {
    return <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2.5 py-1 text-sm font-black text-slate-600"><Minus className="h-4 w-4" /> No change</span>;
  }
  const improved = movement > 0;
  return (
    <span className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-sm font-black ${improved ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`}>
      {improved ? <ArrowUp className="h-4 w-4" /> : <ArrowDown className="h-4 w-4" />}
      {Math.abs(movement)} {Math.abs(movement) === 1 ? "place" : "places"}
    </span>
  );
}

function shortTournamentName(name: string) {
  const edition = name.match(/edition\s*(\d+)/i);
  if (edition) return `E${edition[1]}`;
  return name.length > 12 ? `${name.slice(0, 10)}…` : name;
}
