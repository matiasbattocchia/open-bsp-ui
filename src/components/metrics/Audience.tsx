import { useTranslation } from "@/hooks/useTranslation";
import { formatNumber } from "@/i18n/numbers";
import type { MetricRow } from "@/utils/metrics";

// The breakdowns shown, in order: what Instagram and TikTok both split by.
const DIMENSIONS = ["age", "gender", "country", "city"];
// A breakdown shows its largest parts.
const PARTS_SHOWN = 10;

function dimensionLabel(dimension: string, t: (text: string) => string) {
  switch (dimension) {
    case "age":
      return t("Edad");
    case "gender":
      return t("Género");
    case "country":
      return t("País");
    default:
      return t("Ciudad");
  }
}

/** A part as a person reads it: a country's name, a gender's word. */
function partLabel(
  dimension: string,
  part: string,
  t: (text: string) => string,
  language: string,
) {
  if (dimension === "gender") {
    if (part === "F" || part === "Female") return t("Mujeres");
    if (part === "M" || part === "Male") return t("Hombres");
    return t("Otros");
  }
  if (dimension === "country") {
    try {
      return (
        new Intl.DisplayNames([language], { type: "region" }).of(part) ?? part
      );
    } catch {
      return part;
    }
  }
  // Instagram names a city with its region: the city is what tells it.
  if (dimension === "city") return part.split(",")[0];
  return part;
}

/**
 * Who follows an account, as last read: each breakdown's largest parts as
 * shares of the whole (Instagram counts followers, TikTok gives shares), ages
 * in their order. Instagram tells it only past 100 followers.
 */
export default function Audience({ rows }: { rows: MetricRow[] }) {
  const { translate: t, currentLanguage } = useTranslation();

  const groups = DIMENSIONS.flatMap((dimension) => {
    const parts = rows.filter((row) => row.dimension === dimension);
    if (!parts.length) return [];
    const total = parts.reduce((sum, row) => sum + Number(row.value), 0);
    const sorted =
      dimension === "age"
        ? parts.sort((a, b) => a.breakdown!.localeCompare(b.breakdown!))
        : parts.sort((a, b) => Number(b.value) - Number(a.value));
    return [{ dimension, total, parts: sorted.slice(0, PARTS_SHOWN) }];
  });

  if (!groups.length) return null;

  return (
    <div className="flex flex-col gap-[20px]">
      {groups.map(({ dimension, total, parts }) => (
        <div key={dimension} className="flex flex-col gap-[6px]">
          <span className="text-[13px] text-muted-foreground">
            {dimensionLabel(dimension, t)}
          </span>
          {parts.map((row) => {
            const share = total ? Number(row.value) / total : 0;
            return (
              <div
                key={row.breakdown}
                className="grid grid-cols-[minmax(0,40%)_1fr_auto] items-center gap-[8px] text-[13px]"
              >
                <span className="truncate" title={row.breakdown!}>
                  {partLabel(dimension, row.breakdown!, t, currentLanguage)}
                </span>
                <div className="h-[8px] rounded-full bg-accent overflow-hidden">
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: `${share * 100}%` }}
                  />
                </div>
                <span className="w-[40px] text-right tabular-nums text-muted-foreground">
                  {formatNumber(share, {
                    style: "percent",
                    maximumFractionDigits: 0,
                  })}
                </span>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
