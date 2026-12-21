import type { Database } from "@/supabase/db_types";
import type { OrganizationAddressRow } from "@/supabase/client";
import { formatNumber } from "@/i18n/numbers";

/**
 * A value a service gave of an account or of one of its posts, as the
 * services' metrics functions write it (see the metrics table): under the
 * service's own name, read again into a new row while the service settles it.
 */
export type MetricRow = Database["public"]["Tables"]["metrics"]["Row"];

/** The services whose accounts have metrics. */
export const METRICS_SERVICES = ["instagram", "tiktok"] as const;

/** Whether an account granted the reading of its metrics (extra.scopes). */
export function readsMetrics(row: OrganizationAddressRow): boolean {
  const scopes = (row.extra as { scopes?: string[] } | null)?.scopes ?? [];
  switch (row.service) {
    case "instagram":
      return scopes.includes("instagram_business_manage_insights");
    case "tiktok":
      return scopes.includes("user.insights");
    default:
      return false;
  }
}

/** A metric under a name a person reads; the service's own when unknown. */
export function metricLabel(
  metric: string,
  t: (text: string) => string,
): string {
  switch (metric) {
    case "followers_count":
    case "daily_total_followers":
      return t("Seguidores");
    case "views":
    case "video_views":
      return t("Visualizaciones");
    case "reach":
      return t("Alcance");
    case "unique_video_views":
      return t("Espectadores únicos");
    case "accounts_engaged":
    case "engaged_audience":
      return t("Cuentas que interactuaron");
    case "total_interactions":
      return t("Interacciones");
    case "likes":
      return t("Me gusta");
    case "comments":
      return t("Comentarios");
    case "shares":
      return t("Compartidos");
    case "saves":
    case "saved":
    case "favorites":
      return t("Guardados");
    case "replies":
      return t("Respuestas");
    case "reposts":
      return t("Republicaciones");
    case "follows":
    case "new_followers":
    case "daily_new_followers":
      return t("Seguidores nuevos");
    case "daily_lost_followers":
      return t("Dejaron de seguir");
    case "profile_visits":
    case "profile_views":
      return t("Visitas al perfil");
    case "profile_links_taps":
      return t("Toques en enlaces del perfil");
    case "bio_link_clicks":
      return t("Clics en el enlace de la biografía");
    case "link_clicks":
      return t("Clics en el enlace");
    case "ig_reels_avg_watch_time":
    case "average_time_watched":
      return t("Tiempo medio de reproducción");
    case "ig_reels_video_view_total_time":
    case "total_time_watched":
      return t("Tiempo total de reproducción");
    case "full_video_watched_rate":
      return t("Vistas completas");
    default:
      return metric;
  }
}

/**
 * How an account's day values add up over a range: counts of what happened
 * add up; how many accounts were reached, a day's unique count, averages (a
 * month's reach is not the sum of its days'); a level is its last value.
 */
export type Aggregate = "sum" | "average" | "level";

export type AccountMetric = {
  metric: string;
  aggregate: Aggregate;
  /** Instagram reads followers as a total each day, not as a day's value. */
  lifetime?: boolean;
};

/** What an account's page shows of it, in order, by service. */
export const ACCOUNT_METRICS: Record<string, AccountMetric[]> = {
  instagram: [
    { metric: "followers_count", aggregate: "level", lifetime: true },
    { metric: "views", aggregate: "sum" },
    { metric: "reach", aggregate: "average" },
    { metric: "accounts_engaged", aggregate: "average" },
    { metric: "total_interactions", aggregate: "sum" },
    { metric: "likes", aggregate: "sum" },
    { metric: "comments", aggregate: "sum" },
    { metric: "shares", aggregate: "sum" },
    { metric: "saves", aggregate: "sum" },
    { metric: "profile_links_taps", aggregate: "sum" },
  ],
  tiktok: [
    { metric: "daily_total_followers", aggregate: "level" },
    { metric: "video_views", aggregate: "sum" },
    { metric: "unique_video_views", aggregate: "average" },
    { metric: "engaged_audience", aggregate: "average" },
    { metric: "profile_views", aggregate: "sum" },
    { metric: "likes", aggregate: "sum" },
    { metric: "comments", aggregate: "sum" },
    { metric: "shares", aggregate: "sum" },
    { metric: "bio_link_clicks", aggregate: "sum" },
  ],
};

/** The metric an account is counted by, followers, on each service. */
export function followersMetric(service: string): AccountMetric | undefined {
  return ACCOUNT_METRICS[service]?.[0];
}

/** What a post's line shows of it, by what it is. */
export function postMetrics(service: string, kind: string): string[] {
  if (service === "tiktok") {
    return ["video_views", "reach", "likes", "comments", "shares", "favorites"];
  }
  if (kind === "story") {
    return ["views", "reach", "replies", "shares", "link_clicks"];
  }
  return ["views", "reach", "likes", "comments", "shares", "saved"];
}

/** Of the rows that say the same, the newest read. */
export function newest(rows: MetricRow[]): MetricRow[] {
  const kept = new Map<string, MetricRow>();
  for (const row of rows) {
    const key = [
      row.conversation_id,
      row.metric,
      row.dimension,
      row.breakdown,
      row.period,
      row.timestamp,
    ].join("|");
    const was = kept.get(key);
    if (!was || row.created_at >= was.created_at) kept.set(key, row);
  }
  return [...kept.values()];
}

/** A post's values as last read, by metric (totals only). */
export function lastRead(rows: MetricRow[]): Map<string, MetricRow> {
  const values = new Map<string, MetricRow>();
  for (const row of rows) {
    if (row.dimension !== null) continue;
    const was = values.get(row.metric);
    if (!was || row.created_at >= was.created_at) values.set(row.metric, row);
  }
  return values;
}

/** A day's values of one metric, oldest first: [date, value]. */
export function daySeries(
  rows: MetricRow[],
  metric: string,
): { period: string; quantity: number }[] {
  return rows
    .filter((row) => row.metric === metric && row.dimension === null)
    .map((row) => ({
      period: row.timestamp.slice(0, 10),
      quantity: Number(row.value),
    }))
    .sort((a, b) => a.period.localeCompare(b.period));
}

/**
 * A level read once a day (a lifetime total), one per day: the day's last
 * read, by its UTC date.
 */
export function levelSeries(
  rows: MetricRow[],
  metric: string,
): { period: string; quantity: number }[] {
  const days = new Map<string, MetricRow>();
  for (const row of rows) {
    if (row.metric !== metric || row.dimension !== null) continue;
    const day = row.timestamp.slice(0, 10);
    const was = days.get(day);
    if (!was || row.timestamp >= was.timestamp) days.set(day, row);
  }
  return [...days]
    .map(([period, row]) => ({ period, quantity: Number(row.value) }))
    .sort((a, b) => a.period.localeCompare(b.period));
}

/**
 * A metric over a range: its sum, its daily average or its last level, and
 * for a level how much it moved. Undefined when the range has no value.
 */
export function aggregate(
  series: { period: string; quantity: number }[],
  how: Aggregate,
): { value: number; change?: number } | undefined {
  if (!series.length) return undefined;
  const total = series.reduce((sum, day) => sum + day.quantity, 0);
  switch (how) {
    case "sum":
      return { value: total };
    case "average":
      return { value: total / series.length };
    case "level":
      return {
        value: series[series.length - 1].quantity,
        change: series[series.length - 1].quantity - series[0].quantity,
      };
  }
}

/** A count short: 950, 12,4 mil, 1,2 M (in the app's language). */
export function compact(n: number): string {
  return formatNumber(n, {
    notation: "compact",
    maximumFractionDigits: n < 1000 ? 0 : 1,
  });
}

/** A value in its unit, short: 1,2 mil, 42 %, 9,5 s, 12 min. */
export function formatValue(value: number, unit: string): string {
  switch (unit) {
    case "ratio":
      return formatNumber(value, {
        style: "percent",
        maximumFractionDigits: 0,
      });
    case "milliseconds":
      return duration(value / 1000);
    case "seconds":
      return duration(value);
    default:
      return compact(value);
  }
}

function duration(seconds: number): string {
  if (seconds < 120) {
    return formatNumber(seconds, {
      style: "unit",
      unit: "second",
      unitDisplay: "narrow",
      maximumFractionDigits: 1,
    });
  }
  if (seconds < 7200) {
    return formatNumber(seconds / 60, {
      style: "unit",
      unit: "minute",
      unitDisplay: "short",
      maximumFractionDigits: 0,
    });
  }
  return formatNumber(seconds / 3600, {
    style: "unit",
    unit: "hour",
    unitDisplay: "short",
    maximumFractionDigits: 0,
  });
}
