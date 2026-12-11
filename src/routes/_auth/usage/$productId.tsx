import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import SectionHeader from "@/components/SectionHeader";
import SectionBody from "@/components/SectionBody";
import PillToggle from "@/components/PillToggle";
import { QuotaBar, QuotaLegend } from "@/components/usage/QuotaBar";
import QuotaAlert from "@/components/usage/QuotaAlert";
import UsageChart, { type Reference } from "@/components/usage/UsageChart";
import {
  quotaAmount,
  quotaRange,
  quotaSegments,
  productExplainer,
  translateProductName,
} from "@/components/usage/quota";
import {
  accumulate,
  fillSeries,
  levelSeries,
  rangePeriods,
  type Range,
} from "@/components/usage/series";
import { useTranslation } from "@/hooks/useTranslation";
import {
  useQuotas,
  useSubscription,
  useUsage,
  type Quota,
} from "@/queries/useBilling";

export const Route = createFileRoute("/_auth/usage/$productId")({
  component: ProductUsage,
});

type View = "period" | "cumulative";

/**
 * A billing cycle by its first day: the month alone when cycles start on the
 * 1st ("Dic"), the day and the month otherwise ("11 Dic").
 */
function formatCycle(period: string, t: (s: string) => string) {
  const names = [
    t("Ene"),
    t("Feb"),
    t("Mar"),
    t("Abr"),
    t("May"),
    t("Jun"),
    t("Jul"),
    t("Ago"),
    t("Sep"),
    t("Oct"),
    t("Nov"),
    t("Dic"),
  ];
  const m = parseInt(period.slice(5, 7), 10);
  const month = names[m - 1] || period.slice(5, 7);
  const day = parseInt(period.slice(8, 10), 10);
  return day === 1 ? month : `${day} ${month}`;
}

/**
 * The quota's allowance and cap as lines, for a chart whose values measure up
 * to them. The allowance is always in view; a cap above it shows only when the
 * usage gets near. When both are the same figure, one line stands for both.
 */
function quotaReferences(
  { kind, included, cap }: Quota,
  t: (s: string) => string,
): Reference[] {
  // A balance's cap is a floor, not a ceiling to measure against.
  if (kind === "balance") return [];

  const references: Reference[] = [];
  if (included !== null && included !== cap)
    references.push({
      value: included,
      label: t("Incluido"),
      color: "var(--color-primary)",
      extendDomain: true,
    });
  if (cap !== null)
    references.push({
      value: cap,
      label: t("Límite"),
      color: "var(--color-muted-foreground)",
      extendDomain: included === null || included === cap,
    });
  return references;
}

function ProductUsage() {
  const { translate: t } = useTranslation();
  const { productId } = Route.useParams();
  const navigate = useNavigate();
  const quota = useQuotas()?.find((q) => q.id === productId);
  const { data: subscription } = useSubscription();
  // The day rows any daily range can show: the last 31 days hold the last 30
  // and the current billing cycle, a month long at most.
  const { data: dayUsage } = useUsage(
    "day",
    new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10),
  );
  const { data: cycleUsage } = useUsage("cycle");
  const [range, setRange] = useState<Range>("cycle");
  const [selectedView, setSelectedView] = useState<View>("period");

  if (!quota || !subscription) {
    return <SectionHeader title={t("Uso")} />;
  }

  const anchor = subscription.cycle_anchor;

  const segments = quotaSegments(quota, t);
  const amount = quotaAmount(quota, t, true);

  // A cycle's counter is the one that adds up toward its quota. Over 12
  // cycles each bar already is a cycle's total, so there is nothing left to
  // add.
  const isCycleCounter = quota.kind === "counter" && quota.interval === "cycle";
  const view = range === "12m" ? "period" : selectedView;

  // A balance or gauge is a level (credit left, storage held), charted as
  // such; a counter is a flow, charted as what each period used.
  const isLevel = quota.kind === "balance" || quota.kind === "gauge";
  const periods = rangePeriods(range, anchor);
  const usage = range === "12m" ? cycleUsage : dayUsage;
  const series = isLevel
    ? levelSeries(periods, usage, quota.id, quota.used)
    : fillSeries(periods, usage, quota.id);

  // Lines only where the values measure up to the quota: a level, a running
  // total or a cycle's total; a single day's count would sit far below them.
  const comparable =
    quota.kind === "gauge" ||
    (isCycleCounter && (view === "cumulative" || range === "12m"));

  return (
    <>
      <SectionHeader title={translateProductName(quota.name, t)} />
      <SectionBody>
        <QuotaAlert
          quota={quota}
          onUpgrade={() =>
            navigate({ to: "/settings/plans", hash: (prevHash) => prevHash! })
          }
        />
        <div className="flex flex-col gap-[24px] p-[10px]">
          <div className="flex flex-col gap-[8px]">
            <div className="text-[13px] text-muted-foreground">
              <span className="text-foreground text-[16px] font-medium">
                {amount.used}
              </span>
              {amount.rest}
            </div>
            <QuotaBar segments={segments} range={quotaRange(quota)} />
            <QuotaLegend segments={segments} />
            <p className="mt-[8px]">{productExplainer(quota.id, t)}</p>
          </div>

          <div className="flex flex-col gap-[16px]">
            <span className="text-[16px] text-foreground">{t("Uso")}</span>
            <UsageChart
              data={view === "cumulative" ? accumulate(series, anchor) : series}
              unit={quota.unit}
              periodLabel={range === "12m" ? t("Período") : t("Día")}
              formatLabel={
                range === "12m"
                  ? (p) => formatCycle(p, t)
                  : (p) => p.slice(8, 10)
              }
              area={isLevel || view === "cumulative"}
              references={comparable ? quotaReferences(quota, t) : []}
            />
            {/* Below the chart: it stays put whether or not a product has
                the view toggle. */}
            <div className="flex flex-col gap-[8px]">
              <PillToggle
                value={range}
                onChange={setRange}
                options={[
                  { value: "cycle", label: t("Este período") },
                  { value: "30d", label: t("30 días") },
                  { value: "12m", label: t("12 meses") },
                ]}
              />
              {isCycleCounter && (
                <PillToggle
                  value={view}
                  onChange={setSelectedView}
                  options={[
                    { value: "period", label: t("Por período") },
                    {
                      value: "cumulative",
                      label: t("Acumulado"),
                      disabled: range === "12m",
                      title:
                        range === "12m"
                          ? t("Cada período ya muestra su total")
                          : undefined,
                    },
                  ]}
                />
              )}
            </div>
          </div>
        </div>
      </SectionBody>
    </>
  );
}
