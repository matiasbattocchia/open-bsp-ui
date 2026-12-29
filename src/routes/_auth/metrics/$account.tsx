import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import dayjs from "dayjs";
import "dayjs/locale/es";
import "dayjs/locale/pt";
import SectionHeader from "@/components/SectionHeader";
import SectionBody from "@/components/SectionBody";
import PillToggle from "@/components/PillToggle";
import UsageChart from "@/components/usage/UsageChart";
import MetricTile from "@/components/metrics/MetricTile";
import PostItem from "@/components/metrics/PostItem";
import Audience from "@/components/metrics/Audience";
import { useAccountsByKey } from "@/components/AccountFilter";
import { accountLabel } from "@/components/ConnectionIssue";
import { useTranslation } from "@/hooks/useTranslation";
import { formatNumber } from "@/i18n/numbers";
import {
  type PostWithMetrics,
  useAccountAudience,
  useAccountMetrics,
  useAccountPosts,
} from "@/queries/useMetrics";
import useBoundStore from "@/stores/useBoundStore";
import {
  ACCOUNT_METRICS,
  type AccountMetric,
  type MetricRow,
  aggregate,
  compact,
  daySeries,
  levelSeries,
  metricLabel,
  postMetrics,
  readsMetrics,
} from "@/utils/metrics";

export const Route = createFileRoute("/_auth/metrics/$account")({
  component: AccountMetrics,
});

type Range = "7" | "30" | "90";
type Order = "recent" | "views";

/**
 * An account's metrics over its last 7, 30 or 90 days: its figures, the one
 * chosen day by day, its posts with their values (each opens its chat beside),
 * and who follows it.
 */
function AccountMetrics() {
  const { translate: t, currentLanguage } = useTranslation();
  const { account: key } = Route.useParams();
  const navigate = useNavigate();
  const row = useAccountsByKey().get(key);
  const [range, setRange] = useState<Range>("30");
  const [chosen, setChosen] = useState<string>();
  const [order, setOrder] = useState<Order>("recent");

  const reads = !!row && readsMetrics(row);
  const account =
    row && reads ? { service: row.service, address: row.address } : undefined;
  const days = Number(range);
  const { data: metrics } = useAccountMetrics(account, days);
  const { data: posts } = useAccountPosts(account, days);
  const { data: audience } = useAccountAudience(account);

  if (!row) return <SectionHeader title={t("Métricas")} />;

  const seriesOf = (m: AccountMetric) =>
    m.lifetime
      ? levelSeries(metrics?.totals ?? [], m.metric)
      : daySeries(metrics?.daily ?? [], m.metric);
  const tiles = (ACCOUNT_METRICS[row.service] ?? []).flatMap((m) => {
    const series = seriesOf(m);
    const total = aggregate(series, m.aggregate);
    return total ? [{ ...m, series, total }] : [];
  });
  const selected = tiles.find((tile) => tile.metric === chosen) ?? tiles[0];

  const note = (tile: (typeof tiles)[number]) =>
    tile.aggregate === "average"
      ? t("por día")
      : tile.aggregate === "level" && tile.total.change !== undefined
        ? `${tile.total.change >= 0 ? "+" : ""}${formatNumber(tile.total.change)}`
        : undefined;

  const viewsMetric = postMetrics(row.service, "post")[0];
  const viewsOf = (item: PostWithMetrics) =>
    Number(item.values.get(viewsMetric)?.value ?? -1);
  const listed =
    order === "views"
      ? [...(posts ?? [])].sort((a, b) => viewsOf(b) - viewsOf(a))
      : (posts ?? []);

  // A post may be outside the chats the app has loaded: it goes in with it.
  const open = ({ post, publication }: PostWithMetrics) => {
    const chat = useBoundStore.getState().chat;
    if (!chat.conversations.has(publication.id)) {
      chat.pushConversations([publication]);
    }
    if (!chat.messages.get(publication.id)?.has(post.id)) {
      chat.pushMessages([post]);
    }
    void navigate({ hash: publication.id });
  };

  const activity = hourly(metrics?.activity ?? []);
  const empty =
    metrics && posts && !tiles.length && !posts.length && !audience?.length;

  return (
    <>
      <SectionHeader title={accountLabel(row)} />
      <SectionBody>
        {!reads ? (
          <div className="text-muted-foreground text-center py-[40px] px-[20px]">
            {row.service === "instagram"
              ? t(
                  "Instagram aún no da acceso a las métricas de esta cuenta. Cuando lo haga, vuelve a conectarla para leerlas.",
                )
              : t(
                  "Esta cuenta no dio acceso a sus métricas: vuelve a conectarla para leerlas.",
                )}
          </div>
        ) : (
          <div className="flex flex-col gap-[24px] p-[10px]">
            <PillToggle
              value={range}
              onChange={setRange}
              options={[
                { value: "7", label: t("7 días") },
                { value: "30", label: t("30 días") },
                { value: "90", label: t("90 días") },
              ]}
            />

            {empty && (
              <div className="text-muted-foreground text-center py-[20px]">
                {t(
                  "Aún no hay métricas: se leen al conectar la cuenta y luego una vez al día.",
                )}
              </div>
            )}

            {selected && (
              <div className="flex flex-col gap-[16px]">
                <div className="grid grid-cols-[repeat(auto-fill,minmax(108px,1fr))] gap-[8px]">
                  {tiles.map((tile) => (
                    <MetricTile
                      key={tile.metric}
                      label={metricLabel(tile.metric, t)}
                      value={
                        tile.aggregate === "level"
                          ? formatNumber(tile.total.value)
                          : compact(tile.total.value)
                      }
                      note={note(tile)}
                      selected={tile.metric === selected.metric}
                      onClick={() => setChosen(tile.metric)}
                    />
                  ))}
                </div>
                <div className="flex flex-col gap-[8px]">
                  <span className="text-[16px] text-foreground">
                    {metricLabel(selected.metric, t)}
                  </span>
                  <UsageChart
                    data={selected.series}
                    unit="count"
                    periodLabel={t("Día")}
                    formatLabel={(day) =>
                      dayjs(day).locale(currentLanguage).format("D MMM")
                    }
                    area={selected.aggregate === "level"}
                    fitted={selected.aggregate === "level"}
                  />
                </div>
              </div>
            )}

            {!!posts?.length && (
              <div className="flex flex-col gap-[8px]">
                <div className="flex items-center justify-between gap-[8px]">
                  <span className="text-[16px] text-foreground">
                    {t("Publicaciones")}
                  </span>
                  <PillToggle
                    value={order}
                    onChange={setOrder}
                    options={[
                      { value: "recent", label: t("Recientes") },
                      { value: "views", label: t("Más vistas") },
                    ]}
                  />
                </div>
                <div className="flex flex-col -mx-[10px]">
                  {listed.map((item) => (
                    <PostItem
                      key={item.post.id}
                      item={item}
                      onOpen={() => open(item)}
                    />
                  ))}
                </div>
              </div>
            )}

            {!!activity.length && (
              <div className="flex flex-col gap-[8px]">
                <span className="text-[16px] text-foreground">
                  {t("Cuándo está activa tu audiencia")}
                </span>
                <UsageChart
                  data={activity}
                  unit="count"
                  periodLabel={t("Hora")}
                  formatLabel={(hour) => `${hour} h`}
                />
              </div>
            )}

            {!!audience?.length && (
              <div className="flex flex-col gap-[12px]">
                <span className="text-[16px] text-foreground">
                  {t("Quién te sigue")}
                </span>
                <Audience rows={audience} />
              </div>
            )}
          </div>
        )}
      </SectionBody>
    </>
  );
}

/** TikTok's audience by hour of the day, averaged over the range's days. */
function hourly(rows: MetricRow[]): { period: string; quantity: number }[] {
  const hours = new Map<number, number[]>();
  for (const row of rows) {
    const hour = Number(row.breakdown);
    hours.set(hour, [...(hours.get(hour) ?? []), Number(row.value)]);
  }
  return [...hours]
    .sort(([a], [b]) => a - b)
    .map(([hour, values]) => ({
      period: String(hour),
      quantity: Math.round(
        values.reduce((sum, value) => sum + value, 0) / values.length,
      ),
    }));
}
