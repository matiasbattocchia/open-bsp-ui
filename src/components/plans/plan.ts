import { fmt, unitLabel } from "@/components/usage/quota";
import { formatNumber } from "@/i18n/numbers";
import useBoundStore from "@/stores/useBoundStore";

type Translate = (s: string) => string;

type Product = { id: string; kind: string; unit: string };
type PlanProduct = {
  product_id: string;
  interval: string;
  included: number | null;
  unit_price: number | null;
};
type TierProduct = { product_id: string; interval: string; cap: number | null };
type Tier = { level: number; tiers_products: TierProduct[] };

/**
 * The day a plan change takes effect, as a day and a month in the app's
 * language ("1 de enero", "January 1"). UTC, like the billing months.
 */
export function changeDay(at: string | Date) {
  return new Date(at).toLocaleDateString(useBoundStore.getState().ui.language, {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
}

/** The 1st of next month (UTC): when a downgrade made now takes effect. */
export function nextFirst(now = new Date()) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
}

/** Plans carry no display name: the id, capitalized, stands in for it. */
export function planName(id: string) {
  return id.charAt(0).toUpperCase() + id.slice(1);
}

/**
 * A plan's price as the usage pages show figures: the amount, then its period
 * apart ("$5", "/ mes") so it can be set in a quieter style. Whole prices
 * carry no cents.
 */
export function planPrice(
  { price, billing_cycle }: { price: number; billing_cycle: string | null },
  t: Translate,
) {
  if (price <= 0) return { amount: t("Gratis"), period: "" };
  return {
    amount: `$${formatNumber(price, { minimumFractionDigits: price % 1 !== 0 ? 2 : 0, maximumFractionDigits: 2 })}`,
    period: billing_cycle === "month" ? `/ ${t("mes")}` : "",
  };
}

/**
 * The tier a plan runs on, whose caps it gets: the plan's minimum tier, or
 * `keptLevel` when that is higher. An upgrade keeps the organization's tier
 * when it is above the plan's (one granted by hand); a downgrade takes the
 * plan's own, as billing.apply_subscription_changes makes them.
 */
export function planTier<T extends Tier>(
  minTier: number,
  keptLevel: number,
  tiers: T[],
) {
  const level = Math.max(minTier, keptLevel);
  return tiers.filter((tier) => tier.level <= level).at(-1);
}

/**
 * What a plan offers for one product, a line per fact: what is included,
 * what usage past it costs, and how far it can go (the tier's cap). A balance
 * is a grant of credit, and its cap a floor, not something to show. Nothing
 * for a product neither the plan nor the tier mentions.
 */
export function planOffer(
  product: Product,
  planProduct: PlanProduct | undefined,
  tierProduct: TierProduct | undefined,
  t: Translate,
): string[] {
  if (!planProduct && !tierProduct) return [];

  const { kind, unit } = product;
  const lines: string[] = [];
  const perMonth = (interval: string | undefined) =>
    interval === "month" ? " " + t("por mes") : "";

  const included = planProduct?.included ?? null;
  if (included !== null && included > 0) {
    lines.push(
      kind === "balance"
        ? `${fmt(included, unit)} ${t("de crédito, por única vez")}`
        : `${fmt(included, unit)}${unitLabel(unit)} ${t("incluidos")}${perMonth(planProduct?.interval)}`,
    );
  }

  const unitPrice = planProduct?.unit_price ?? null;
  if (unitPrice !== null) {
    const price = `$${formatNumber(unitPrice, { maximumFractionDigits: 4 })}`;
    lines.push(
      `${t("Excedente")}: ${price} ${unit === "count" ? t("c/u") : `${t("por")} ${unit.toUpperCase()}`}`,
    );
  }

  if (kind !== "balance" && tierProduct) {
    const cap = tierProduct.cap;
    if (cap === null) lines.push(t("Ilimitado"));
    else if (included === null || cap > included)
      lines.push(
        `${t("Hasta")} ${fmt(cap, unit)}${unitLabel(unit)}${perMonth(tierProduct.interval)}`,
      );
  }

  return lines;
}
