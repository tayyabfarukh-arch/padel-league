export type MonthTick = {
  index: number;
  month: string;
  year: string | null;
};

export function buildMonthTicks(dates: Array<string | null | undefined>, maxTicks = 7): MonthTick[] {
  const candidates: Array<{ index: number; date: Date; key: string }> = [];

  dates.forEach((value, index) => {
    if (!value) return;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return;
    const key = `${date.getFullYear()}-${date.getMonth()}`;
    if (candidates.at(-1)?.key !== key) candidates.push({ index, date, key });
  });

  const selected = candidates.length <= maxTicks
    ? candidates
    : Array.from({ length: maxTicks }, (_, index) => candidates[Math.round((index / (maxTicks - 1)) * (candidates.length - 1))])
        .filter((tick, index, ticks) => index === 0 || tick.index !== ticks[index - 1].index);

  return selected.map((tick, index) => {
    const previous = selected[index - 1]?.date;
    return {
      index: tick.index,
      month: tick.date.toLocaleDateString("en", { month: "short" }),
      year: index === 0 || previous?.getFullYear() !== tick.date.getFullYear() ? String(tick.date.getFullYear()) : null
    };
  });
}
