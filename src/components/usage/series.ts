export type Range = "cycle" | "30d" | "12m";

type UsageRow = { period: string; product_id: string; quantity: number };

export type Point = { period: string; quantity: number };

const iso = (d: Date) => d.toISOString().slice(0, 10);

/**
 * The first day of a billing cycle, for cycles counted from `anchor`: the one
 * `on` falls in, or the `cycles`-th after it. The rule billing.cycle_start_at
 * applies: a cycle starts on the anchor's day of a month, or on its last day
 * when the month has no such day. Dates are UTC days, YYYY-MM-DD.
 */
export function cycleStart(anchor: string, on: string, cycles = 0): string {
  const [ay, am, ad] = anchor.split("-").map(Number);
  const [oy, om] = on.split("-").map(Number);
  const start = (months: number) => {
    const last = new Date(Date.UTC(ay, am - 1 + months + 1, 0)).getUTCDate();
    return iso(new Date(Date.UTC(ay, am - 1 + months, Math.min(ad, last))));
  };

  let months = (oy - ay) * 12 + (om - am);
  if (start(months) > on) months -= 1;
  return start(months + cycles);
}

/**
 * The periods a range covers, oldest first: the days of the current billing
 * cycle so far, the last 30 days, or the first day of each of the last 12
 * cycles. In UTC, the calendar the database dates usage rows with.
 */
export function rangePeriods(range: Range, anchor: string): string[] {
  const today = iso(new Date());

  if (range === "12m")
    return Array.from({ length: 12 }, (_, i) =>
      cycleStart(anchor, today, i - 11),
    );

  const first =
    range === "cycle"
      ? Date.parse(cycleStart(anchor, today))
      : Date.parse(today) - 29 * 86_400_000;
  const days = (Date.parse(today) - first) / 86_400_000 + 1;
  return Array.from({ length: days }, (_, i) =>
    iso(new Date(first + i * 86_400_000)),
  );
}

/**
 * One point per period: what was used in it, zero for a period without a row.
 */
export function fillSeries(
  periods: string[],
  usage: UsageRow[] | undefined,
  productId: string,
): Point[] {
  const map = new Map(
    (usage ?? [])
      .filter((r) => r.product_id === productId)
      .map((r) => [r.period, r.quantity]),
  );
  return periods.map((period) => ({ period, quantity: map.get(period) ?? 0 }));
}

/**
 * The level at the end of each period, for a balance or gauge. Usage rows
 * record what changed in a period, never the level itself, so it is worked
 * back from the current level: minus every change recorded after the period.
 */
export function levelSeries(
  periods: string[],
  usage: UsageRow[] | undefined,
  productId: string,
  current: number,
): Point[] {
  const rows = (usage ?? []).filter((r) => r.product_id === productId);
  return periods.map((period) => {
    const later = rows
      .filter((r) => r.period > period)
      .reduce((sum, r) => sum + r.quantity, 0);
    // Rounded to shed float noise from summing decimals (0.35 - 0.17).
    return { period, quantity: Math.round((current - later) * 1e6) / 1e6 };
  });
}

/**
 * The running total of a daily series, starting over on the first day of each
 * billing cycle like the cycle's allowance does.
 */
export function accumulate(series: Point[], anchor: string): Point[] {
  let total = 0;
  return series.map(({ period, quantity }) => {
    if (cycleStart(anchor, period) === period) total = 0;
    total += quantity;
    return { period, quantity: total };
  });
}
