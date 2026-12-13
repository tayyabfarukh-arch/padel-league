import { TrendingDown, TrendingUp } from "lucide-react";
import { buildMonthTicks } from "@/lib/chart-axis";

export function RatingJourneyChart({
  values,
  labels,
  titles,
  dates,
  heading = "Rating journey",
  description = "Starting rating plus every completed match"
}: {
  values: number[];
  labels?: string[];
  titles?: string[];
  dates?: Array<string | null | undefined>;
  heading?: string;
  description?: string;
}) {
  if (values.length < 2) return null;

  const width = 720;
  const height = 260;
  const paddingX = 48;
  const paddingTop = 26;
  const paddingBottom = 48;
  const minimum = Math.min(...values);
  const maximum = Math.max(...values);
  const range = Math.max(maximum - minimum, 0.2);
  const lower = minimum - range * 0.18;
  const upper = maximum + range * 0.18;
  const x = (index: number) => paddingX + (index / (values.length - 1)) * (width - paddingX * 2);
  const chartBottom = height - paddingBottom;
  const y = (value: number) => paddingTop + ((upper - value) / (upper - lower)) * (chartBottom - paddingTop);
  const points = values.map((value, index) => `${x(index)},${y(value)}`).join(" ");
  const areaPoints = `${paddingX},${chartBottom} ${points} ${width - paddingX},${chartBottom}`;
  const gained = values[values.length - 1] >= values[0];
  const monthTicks = buildMonthTicks(dates ?? []);
  const pointRadius = values.length > 70 ? 2.25 : values.length > 35 ? 3 : values.length > 18 ? 4 : 5.5;

  return (
    <div className="sport-card overflow-hidden p-4 sm:p-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div><p className="text-xs font-black uppercase text-slate-500">{heading}</p><p className="text-sm font-semibold text-slate-600">{description}</p></div>
        <span className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-sm font-black ${gained ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`}>
          {gained ? <TrendingUp className="h-4 w-4" /> : <TrendingDown className="h-4 w-4" />}
          {signed(values[values.length - 1] - values[0])}
        </span>
      </div>
      <div className="w-full">
        <svg viewBox={`0 0 ${width} ${height}`} className="block h-auto w-full" role="img" aria-label={description}>
          <defs>
            <linearGradient id="rating-area" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="#0aa678" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#0aa678" stopOpacity="0.02" />
            </linearGradient>
          </defs>
          {[0, 1, 2, 3].map((line) => {
            const lineY = paddingTop + (line / 3) * (chartBottom - paddingTop);
            const lineValue = upper - (line / 3) * (upper - lower);
            return <g key={line}><line x1={paddingX} x2={width - paddingX} y1={lineY} y2={lineY} stroke="#e2e8f0" strokeWidth="1" /><text x="4" y={lineY + 4} fill="#64748b" fontSize="12" fontWeight="700">{lineValue.toFixed(2)}</text></g>;
          })}
          {monthTicks.map((tick) => <line key={`month-${tick.index}`} x1={x(tick.index)} x2={x(tick.index)} y1={paddingTop} y2={chartBottom} stroke="#e2e8f0" strokeWidth="1" />)}
          <polygon points={areaPoints} fill="url(#rating-area)" />
          <polyline className="rating-line" points={points} fill="none" stroke="#087f5b" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round" />
          {values.map((value, index) => (
            <g key={`${index}-${value}`}>
              <circle className="rating-dot" style={{ animationDelay: `${Math.min(index * 25, 700)}ms` }} cx={x(index)} cy={y(value)} r={pointRadius} fill={index === 0 ? "#111a17" : "#c8f135"} stroke="#111a17" strokeWidth={pointRadius > 3 ? 2.5 : 1.5} />
              <title>{titles?.[index] ?? (index === 0 ? "Start" : `Match ${index}`)}: {value.toFixed(3)}</title>
              {!monthTicks.length && (labels?.[index] ?? (index === 0 ? "Start" : `M${index}`)) ? (
                <text x={x(index)} y={height - 6} textAnchor="middle" fill="#64748b" fontSize="11" fontWeight="800">{labels?.[index] ?? (index === 0 ? "Start" : `M${index}`)}</text>
              ) : null}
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

function signed(value: number) {
  const rounded = value.toFixed(2);
  return value > 0 ? `+${rounded}` : rounded;
}
