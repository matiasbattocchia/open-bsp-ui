import {
  Bookmark,
  Clock3,
  Eye,
  Heart,
  Link,
  type LucideIcon,
  MessageCircle,
  Reply,
  Send,
  UsersRound,
} from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import { formatNumber } from "@/i18n/numbers";
import { type MetricRow, formatValue, metricLabel } from "@/utils/metrics";

const ICONS: Record<string, LucideIcon> = {
  views: Eye,
  video_views: Eye,
  reach: UsersRound,
  likes: Heart,
  comments: MessageCircle,
  shares: Send,
  saved: Bookmark,
  favorites: Bookmark,
  replies: Reply,
  link_clicks: Link,
};

/** How long after it went out a post was read: 23 h, 7 days. */
export function readAfter(posted: string, read: string): string {
  const hours = Math.round((Date.parse(read) - Date.parse(posted)) / 3_600_000);
  return hours < 48
    ? formatNumber(hours, { style: "unit", unit: "hour", unitDisplay: "short" })
    : formatNumber(Math.round(hours / 24), {
        style: "unit",
        unit: "day",
        unitDisplay: "long",
      });
}

/**
 * A post's values in a row, each by its icon (its name on hover), and how
 * long after it went out they were read. What it has none of is left out.
 */
export default function MetricValues({
  metrics,
  values,
  posted,
}: {
  metrics: string[];
  values: Map<string, MetricRow>;
  posted: string;
}) {
  const { translate: t } = useTranslation();
  const shown = metrics.flatMap((metric) => {
    const row = values.get(metric);
    return row ? [row] : [];
  });
  if (!shown.length) return null;

  const read = shown.reduce(
    (last, row) => (row.created_at > last ? row.created_at : last),
    shown[0].created_at,
  );

  return (
    <div className="flex flex-wrap items-center gap-x-[10px] gap-y-[2px] text-[12px] text-muted-foreground tabular-nums">
      {shown.map((row) => {
        const Icon = ICONS[row.metric] ?? Eye;
        return (
          <span
            key={row.metric}
            className="flex items-center gap-[3px]"
            title={`${metricLabel(row.metric, t)}: ${formatNumber(Number(row.value))}`}
          >
            <Icon className="w-[12px] h-[12px]" />
            {formatValue(Number(row.value), row.unit)}
          </span>
        );
      })}
      <span
        className="flex items-center gap-[3px]"
        title={t("Cuánto después de publicada se leyeron")}
      >
        <Clock3 className="w-[12px] h-[12px]" />
        {readAfter(posted, read)}
      </span>
    </div>
  );
}
