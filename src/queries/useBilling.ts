import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { quotaStatus } from "@/components/usage/quota";
import { invokeFunction, supabase } from "@/supabase/client";
import useBoundStore from "@/stores/useBoundStore";
import { queryKeys } from "./queryKeys";
import { payAtDodo } from "@/utils/dodo";

export function useProducts() {
  return useQuery({
    queryKey: queryKeys.billing.products(),
    queryFn: async () =>
      await supabase
        .schema("billing")
        .from("products")
        .select()
        .order("name")
        .throwOnError(),
    staleTime: 1000 * 60 * 60,
    select: (data) => data.data,
  });
}

/** The active plans with what each includes, cheapest first. */
export function usePlans() {
  return useQuery({
    queryKey: queryKeys.billing.plans(),
    queryFn: async () =>
      await supabase
        .schema("billing")
        .from("plans")
        .select("*, plans_products(*)")
        .eq("active", true)
        .order("price")
        .throwOnError(),
    staleTime: 1000 * 60 * 60,
    select: (data) => data.data,
  });
}

/**
 * The models offered on AI credits, by provider, cheapest input first: those
 * with a price in effect in billing.costs. The backend charges by that row and
 * refuses a model without one, so pricing a model is what offers it. A row
 * with no price withdraws it from its date on; once one is scheduled, the
 * model is no longer offered, though it is charged until that date.
 */
// The models offered on AI credits for a use, per provider, cheapest first.
export function useCreditModels(use: "agents" | "media") {
  return useQuery({
    queryKey: queryKeys.billing.models(),
    queryFn: async () =>
      await supabase
        .schema("billing")
        .from("costs")
        .select("provider, product, effective_at, pricing, offered_for")
        .eq("unit", "tokens")
        .order("effective_at", { ascending: false })
        .throwOnError(),
    staleTime: 1000 * 60 * 60,
    select: ({ data }) => {
      const now = Date.now();
      // Newest first, so the first row of a model in effect is its price.
      const current = new Map<string, (typeof data)[number]>();
      // A model leaves the list as soon as a row that takes it away is
      // scheduled, not on its date.
      const withdrawing = new Set<string>();
      const offered = (row: (typeof data)[number]) =>
        !!row.pricing && row.offered_for.includes(use);
      for (const row of data) {
        const key = `${row.provider}/${row.product}`;
        if (Date.parse(row.effective_at) > now) {
          if (!offered(row)) withdrawing.add(key);
        } else if (!current.has(key)) {
          current.set(key, row);
        }
      }

      const input = (row: (typeof data)[number]) =>
        (row.pricing as { input?: number } | null)?.input ?? 0;

      const models: Record<string, string[]> = {};
      for (const row of [...current.values()]
        .filter(
          (row) =>
            offered(row) && !withdrawing.has(`${row.provider}/${row.product}`),
        )
        .sort(
          (a, b) => input(a) - input(b) || a.product.localeCompare(b.product),
        )) {
        (models[row.provider] ??= []).push(row.product);
      }
      return models;
    },
  });
}

/** The active tiers with their caps, lowest level first. */
export function useTiers() {
  return useQuery({
    queryKey: queryKeys.billing.tiers(),
    queryFn: async () =>
      await supabase
        .schema("billing")
        .from("tiers")
        .select("*, tiers_products(*)")
        .eq("active", true)
        .order("level")
        .throwOnError(),
    staleTime: 1000 * 60 * 60,
    select: (data) => data.data,
  });
}

/**
 * The organization's usage rows for an interval, oldest first. `since` keeps
 * only the periods from that date on: day rows pile up past the API's row
 * limit, which would cut off the newest ones.
 */
export function useUsage(interval: string, since?: string) {
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useQuery({
    queryKey: queryKeys.billing.usage(orgId, interval, since),
    queryFn: async () => {
      let query = supabase
        .schema("billing")
        .from("usage")
        .select()
        .eq("organization_id", orgId!)
        .eq("interval", interval);
      if (since) query = query.gte("period", since);
      return await query.order("period").throwOnError();
    },
    enabled: !!orgId,
    select: (data) => data.data,
  });
}

export function useSubscription() {
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useQuery({
    queryKey: queryKeys.billing.subscription(orgId),
    queryFn: async () =>
      await supabase
        .schema("billing")
        .from("subscriptions")
        .select("*, cycle_start, cycle_end, tiers(*), plans(*)")
        .eq("organization_id", orgId!)
        // An organization can have none: billing does not apply to it.
        .maybeSingle()
        .throwOnError(),
    enabled: !!orgId,
    select: (data) => data.data,
  });
}

/**
 * The plan change waiting for the billing cycle to end, or null. Plan changes carry what they
 * charge, so only owners read them: for anyone else none waits.
 */
export function useScheduledPlanChange() {
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useQuery({
    queryKey: queryKeys.billing.scheduledChange(orgId),
    queryFn: async () =>
      await supabase
        .schema("billing")
        .from("subscription_changes")
        .select()
        .eq("organization_id", orgId!)
        .eq("status", "scheduled")
        .maybeSingle()
        .throwOnError(),
    enabled: !!orgId,
    select: (data) => data.data,
  });
}

/**
 * Moves the organization to a plan, through the billing edge function: a
 * cheaper one when the billing cycle ends; the current one cancels the change
 * waiting. A pricier one is paid first (useCheckout).
 */
export function useChangePlan() {
  const orgId = useBoundStore((state) => state.ui.activeOrgId);
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (plan_id: string) => {
      if (!orgId) throw new Error("No active organization");

      await invokeFunction("billing/plan", {
        method: "POST",
        body: { organization_id: orgId, plan_id },
      });
    },
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: queryKeys.billing.all(orgId),
      }),
  });
}

/** The HTTP status an edge function refused a request with. */
export function functionStatus(error: Error | null) {
  return (error as { context?: Response } | null)?.context?.status;
}

type Pays = { plan_id: string } | { invoice_id: string };

/** Whether what a payment is for was made: the plan moved, the invoice paid. */
async function isSettled(orgId: string, pays: Pays) {
  const billing = supabase.schema("billing");

  if ("plan_id" in pays) {
    const { data } = await billing
      .from("subscriptions")
      .select("plan_id")
      .eq("organization_id", orgId)
      .single()
      .throwOnError();

    return data.plan_id === pays.plan_id;
  }

  const { data } = await billing
    .from("invoices")
    .select("status")
    .eq("id", pays.invoice_id)
    .single()
    .throwOnError();

  return data.status === "paid";
}

/**
 * Pays an invoice at Dodo Payments: an unpaid one, or the one of an upgrade to
 * a plan (useUpgradeInvoice), calculated again as it is asked for. An upgrade
 * is charged to the saved payment method; with none, or when it is refused, a
 * checkout opens, and the one used there is saved for the invoices that
 * follow. The API settles it moments after, and this waits for it: "paid" once
 * it is, "confirming" when it takes long. When nothing was paid, "declined" if
 * a payment method was refused, "closed" otherwise.
 */
export function useCheckout() {
  const orgId = useBoundStore((state) => state.ui.activeOrgId);
  const language = useBoundStore((state) => state.ui.language);
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (pays: Pays) => {
      if (!orgId) throw new Error("No active organization");

      const checkout = await invokeFunction<{
        checkout_url: string | null;
        mode: "test" | "live";
        declined: boolean;
      }>("billing/checkout", {
        method: "POST",
        body: {
          organization_id: orgId,
          ...pays,
          language,
          theme: document.documentElement.classList.contains("dark")
            ? "dark"
            : "light",
        },
      });
      const { checkout_url, mode, declined } = checkout!;

      if (checkout_url) {
        const result = await payAtDodo({ checkout_url, mode });

        if (result !== "paid") return declined ? "declined" : result;
      }

      for (let attempt = 0; attempt < 30; attempt++) {
        if (await isSettled(orgId, pays)) return "paid" as const;
        await new Promise((resolve) => setTimeout(resolve, 2000));
      }

      return "confirming" as const;
    },
    onSuccess: async (result) => {
      if (result === "closed" || result === "declined") return;

      await queryClient.invalidateQueries({
        queryKey: queryKeys.billing.all(orgId),
      });
    },
  });
}

/**
 * Who the organization's invoices are made out to, or null until it moves to
 * a paid plan: every member reads it, its owners write it. Issuing an invoice
 * copies it, so an edit reaches only the invoices issued after.
 */
export function useAccount() {
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useQuery({
    queryKey: queryKeys.billing.account(orgId),
    queryFn: async () =>
      await supabase
        .schema("billing")
        .from("accounts")
        .select()
        .eq("organization_id", orgId!)
        .maybeSingle()
        .throwOnError(),
    enabled: !!orgId,
    select: (data) => data.data,
  });
}

export type Account = NonNullable<ReturnType<typeof useAccount>["data"]>;

/** What the owners write of an account: the rest is the system's. */
export type AccountValues = Pick<
  Account,
  "name" | "email" | "tax_id" | "country"
>;

/** Saves what the owners write of the organization's account. */
export function useUpdateAccount() {
  const orgId = useBoundStore((state) => state.ui.activeOrgId);
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (values: AccountValues) => {
      if (!orgId) throw new Error("No active organization");

      await supabase
        .schema("billing")
        .from("accounts")
        .update(values)
        .eq("organization_id", orgId)
        .throwOnError();
    },
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: queryKeys.billing.account(orgId),
      }),
  });
}

/**
 * The organization's invoices, newest first, with their lines and payments,
 * and whether each is the owners' to pay (`awaits_payment`): not one that is
 * about to be charged. Every member reads them.
 */
export function useInvoices() {
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useQuery({
    queryKey: queryKeys.billing.invoices(orgId),
    queryFn: async () =>
      await supabase
        .schema("billing")
        .from("invoices")
        .select("*, awaits_payment, invoices_items(*), payments(*)")
        .eq("organization_id", orgId!)
        .order("issued_at", { ascending: false })
        .order("number", { ascending: false })
        .throwOnError(),
    enabled: !!orgId,
    select: (data) => data.data,
  });
}

export type Invoice = NonNullable<
  ReturnType<typeof useInvoices>["data"]
>[number];

/**
 * Where the current cycle's invoice is heading, or null when it would charge
 * nothing: what it would be with nothing more used. It is issued the day the
 * cycle ends (`period_end`).
 */
export function useUpcomingInvoice() {
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useQuery({
    queryKey: queryKeys.billing.upcomingInvoice(orgId),
    queryFn: async () =>
      await supabase
        .schema("billing")
        .rpc("upcoming_invoice", { _organization_id: orgId! })
        .maybeSingle()
        .throwOnError(),
    enabled: !!orgId,
    // Its lines are invoice lines, not written yet.
    select: ({ data }) =>
      data && {
        ...data,
        invoices_items: data.items as unknown as Invoice["invoices_items"],
      },
  });
}

/**
 * What moving to a pricier plan would charge now, or null for a plan that is
 * not: the new plan, and what settles the one in force, unpaid invoices
 * included. `blocked` says why it has to wait: an invoice is being charged
 * (`charging`), or was paid in part (`partly_paid`).
 */
export function useUpgradeInvoice(planId: string) {
  const orgId = useBoundStore((state) => state.ui.activeOrgId);

  return useQuery({
    queryKey: queryKeys.billing.upgradeInvoice(orgId, planId),
    queryFn: async () =>
      await supabase
        .schema("billing")
        .rpc("upgrade_invoice", { _organization_id: orgId!, _plan_id: planId })
        .maybeSingle()
        .throwOnError(),
    enabled: !!orgId,
    // It moves with every message.
    staleTime: 0,
    select: ({ data }) =>
      data && {
        ...data,
        invoices_items: data.items as unknown as Invoice["invoices_items"],
      },
  });
}

/**
 * Reissues an unpaid invoice to the account as it is now: the invoice is
 * voided and points to its replacement, whose id this returns. Owners only.
 */
export function useReissueInvoice() {
  const orgId = useBoundStore((state) => state.ui.activeOrgId);
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (invoiceId: string) => {
      const { data } = await supabase
        .schema("billing")
        .rpc("reissue_invoice", { _invoice_id: invoiceId })
        .throwOnError();

      return data;
    },
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: queryKeys.billing.invoices(orgId),
      }),
  });
}

export function useTierLimits() {
  const orgId = useBoundStore((state) => state.ui.activeOrgId);
  const { data: subscription } = useSubscription();
  const tierId = subscription?.tier_id;

  return useQuery({
    queryKey: queryKeys.billing.tierLimits(orgId),
    queryFn: async () =>
      await supabase
        .schema("billing")
        .from("tiers_products")
        .select("*, products(*)")
        .eq("tier_id", tierId!)
        .throwOnError(),
    enabled: !!orgId && !!tierId,
    select: (data) => data.data,
  });
}

export function usePlanProducts() {
  const orgId = useBoundStore((state) => state.ui.activeOrgId);
  const { data: subscription } = useSubscription();
  const planId = subscription?.plan_id;

  return useQuery({
    queryKey: queryKeys.billing.planProducts(orgId),
    queryFn: async () =>
      await supabase
        .schema("billing")
        .from("plans_products")
        .select()
        .eq("plan_id", planId!)
        .throwOnError(),
    enabled: !!orgId && !!planId,
    select: (data) => data.data,
  });
}

/**
 * Whether the organization can connect one more account: its connected
 * accounts against the tier's cap. No cap (billing not set up, or a null cap)
 * is unlimited, the same rule billing.check_limit applies when the account is
 * created. Optimistic while loading: the database has the final word.
 */
export function useCanConnectAccount() {
  const { data: usage } = useUsage("lifetime");
  const { data: tierLimits } = useTierLimits();

  const cap = tierLimits?.find(
    (tl) => tl.product_id === "organizations_addresses",
  )?.cap;

  if (cap == null) return true;

  const used =
    usage?.find((u) => u.product_id === "organizations_addresses")?.quantity ??
    0;

  return used + 1 <= cap;
}

/**
 * Whether the organization has met a product's cap, by quotaStatus — the rule
 * billing.check_limit blocks with. False while loading or without a quota:
 * the database has the final word.
 */
export function useQuotaReached(productId: string) {
  const quota = useQuotas()?.find((q) => q.id === productId);
  return !!quota && quotaStatus(quota) === "capped";
}

/**
 * Refetches the organization's usage, for when the database refused something
 * the cached usage said had room: the quotas catch up and lock what they cap.
 */
export function useRefreshUsage() {
  const orgId = useBoundStore((state) => state.ui.activeOrgId);
  const queryClient = useQueryClient();

  return () =>
    queryClient.invalidateQueries({
      queryKey: queryKeys.billing.allUsage(orgId),
    });
}

/** A refusal by billing.check_limit (HTTP 402), as the database words it. */
export function isQuotaError(error: unknown) {
  return (
    error instanceof Object &&
    "message" in error &&
    typeof error.message === "string" &&
    /Usage limit reached for|Insufficient balance for/.test(error.message)
  );
}

/**
 * One quota per product the tier limits, with what the organization used in
 * the tier's interval, the plan's allowance and the tier's cap (null =
 * unlimited), and for a cycle's quota the day it renews: when the billing
 * cycle ends. Products without a tier row have no quota and are left out.
 */
export function useQuotas() {
  const { data: products } = useProducts();
  const { data: subscription } = useSubscription();
  const { data: cycleUsage } = useUsage("cycle");
  const { data: lifetimeUsage } = useUsage("lifetime");
  const { data: tierLimits } = useTierLimits();
  const { data: planProducts } = usePlanProducts();

  if (!products || !subscription || !tierLimits) return undefined;

  return products.flatMap((product) => {
    const tier = tierLimits.find((tl) => tl.product_id === product.id);
    if (!tier) return [];

    const row =
      tier.interval === "lifetime"
        ? lifetimeUsage?.find((u) => u.product_id === product.id)
        : cycleUsage?.find(
            (u) =>
              u.product_id === product.id &&
              u.period === subscription.cycle_start,
          );

    return {
      id: product.id,
      name: product.name,
      kind: product.kind,
      unit: product.unit,
      interval: tier.interval,
      used: row?.quantity ?? 0,
      included:
        planProducts?.find((pp) => pp.product_id === product.id)?.included ??
        null,
      cap: tier.cap,
      renews: tier.interval === "cycle" ? subscription.cycle_end : null,
    };
  });
}

export type Quota = NonNullable<ReturnType<typeof useQuotas>>[number];
