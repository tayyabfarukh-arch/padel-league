import { ArrowDown, ArrowUp, Minus } from "lucide-react";
import { buildMonthTicks } from "@/lib/chart-axis";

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

  const width = 720;
  const height = 260;
  const paddingX = 48;
  const paddingTop = 34;
  const paddingBottom = 48;
  const ranks = points.map((point) => point.rank);
  const minimum = Math.max(1, Math.min(...ranks) - 1);
  const maximum = Math.max(...ranks, minimum + 2) + 1;
  const x = (index: number) => points.length === 1
    ? width / 2
    : paddingX + (index / (points.length - 1)) * (width - paddingX * 2);
  const chartBottom = height - paddingBottom;
  const y = (rank: number) => paddingTop + ((rank - minimum) / (maximum - minimum)) * (chartBottom - paddingTop);
  const chartPoints = points.map((point, index) => `${x(index)},${y(point.rank)}`).join(" ");
  const latestMovement = points.at(-1)?.movement ?? 0;
  const monthTicks = buildMonthTicks(points.map((point) => point.date));
  const pointRadius = points.length > 18 ? 4 : points.length > 10 ? 5.5 : 7;

  return (
    <div className="sport-card overflow-hidden p-4 sm:p-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div><p className="text-xs font-black uppercase text-slate-500">Ranking journey</p><p className="text-sm font-semibold text-slate-600">Position after each completed tournament. A lower rank number is better.</p></div>
        <MovementBadge movement={latestMovement} />
      </div>
      <div className="w-full">
        <svg viewBox={`0 0 ${width} ${height}`} className="block h-auto w-full" role="img" aria-label="Player ranking after each completed tournament">
          {[0, 1, 2, 3].map((line) => {
            const lineY = paddingTop + (line / 3) * (chartBottom - paddingTop);
            const lineRank = Math.round(minimum + (line / 3) * (maximum - minimum));
            return <g key={line}><line x1={paddingX} x2={width - paddingX} y1={lineY} y2={lineY} stroke="#e2e8f0" strokeWidth="1" /><text x="6" y={lineY + 4} fill="#64748b" fontSize="12" fontWeight="800">#{lineRank}</text></g>;
          })}
          {monthTicks.map((tick) => <line key={`month-${tick.index}`} x1={x(tick.index)} x2={x(tick.index)} y1={paddingTop} y2={chartBottom} stroke="#e2e8f0" strokeWidth="1" />)}
          {points.length > 1 ? <polyline className="rating-line" points={chartPoints} fill="none" stroke="#087f5b" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round" /> : null}
          {points.map((point, index) => (
            <g key={point.tournamentId}>
              <circle className="rating-dot" style={{ animationDelay: `${Math.min(index * 60, 700)}ms` }} cx={x(index)} cy={y(point.rank)} r={pointRadius} fill="#c8f135" stroke="#111a17" strokeWidth={pointRadius > 5 ? 3 : 2} />
              {(points.length <= 12 || index === 0 || index === points.length - 1) ? <text x={x(index)} y={y(point.rank) - 13} textAnchor="middle" fill="#111a17" fontSize="12" fontWeight="900">#{point.rank}</text> : null}
              <title>{point.tournamentName}: rank #{point.rank} of {point.fieldSize}</title>
            </g>
          ))}
          {monthTicks.map((tick) => (
            <text key={`label-${tick.index}`} x={x(tick.index)} y={height - 24} textAnchor="middle" fill="#64748b" fontSize="12" fontWeight="800">
              <tspan x={x(tick.index)}>{tick.month}</tspan>
              {tick.year ? <tspan x={x(tick.index)} dy="14" fontSize="10" fill="#94a3b8">{tick.year}</tspan> : null}
            </text>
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

