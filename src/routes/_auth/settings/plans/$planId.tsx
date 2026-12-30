import { createFileRoute } from "@tanstack/react-router";
import Button from "@/components/Button";
import SectionBody from "@/components/SectionBody";
import SectionFooter from "@/components/SectionFooter";
import SectionHeader from "@/components/SectionHeader";
import SectionItem from "@/components/SectionItem";
import CheckoutNote, { BlockedNote } from "@/components/billing/CheckoutNote";
import InvoiceItems, { AmountRow } from "@/components/billing/InvoiceItems";
import { money } from "@/components/billing/invoice";
import { ProductIcon } from "@/components/usage/QuotaItem";
import { translateProductName } from "@/components/usage/quota";
import {
  changeDay,
  planName,
  planOffer,
  planPrice,
  planTier,
} from "@/components/plans/plan";
import { useTranslation } from "@/hooks/useTranslation";
import { useCurrentAgent } from "@/queries/useAgents";
import {
  useAccount,
  useChangePlan,
  useCheckout,
  usePlans,
  useProducts,
  useScheduledPlanChange,
  useSubscription,
  useTiers,
  useUpgradeInvoice,
} from "@/queries/useBilling";
import FormError from "@/components/FormError";

export const Route = createFileRoute("/_auth/settings/plans/$planId")({
  component: PlanDetail,
});

function PlanDetail() {
  const { translate: t } = useTranslation();
  const { planId } = Route.useParams();
  const { data: plans } = usePlans();
  const { data: products } = useProducts();
  const { data: tiers } = useTiers();
  const { data: subscription } = useSubscription();
  const { data: agent } = useCurrentAgent();
  const { data: scheduled } = useScheduledPlanChange();
  const { data: upgrade } = useUpgradeInvoice(planId);
  const { data: account } = useAccount();
  const changePlan = useChangePlan();
  const checkout = useCheckout();

  const plan = plans?.find((p) => p.id === planId);
  if (!plan || !subscription) {
    return <SectionHeader title={t("Planes")} />;
  }

  const current = plans?.find((p) => p.id === subscription.plan_id);
  const isCurrent = plan.id === current?.id;
  const isUpgrade = plan.price > (current?.price ?? 0);
  const tier = planTier(
    plan.min_tier,
    isCurrent || isUpgrade ? (subscription.tiers?.level ?? 0) : 0,
    tiers ?? [],
  );
  const name = planName(plan.id);
  const price = planPrice(plan, t);
  // A plan is money: the owner's call, like API keys and webhooks.
  const isOwner = agent?.role === "owner";
  const isSaved = !!account?.dodo_subscription_id;
  // The change waiting for the cycle's end, when it is this page's to show:
  // from the current plan or to this one.
  const pending =
    scheduled && (isCurrent || scheduled.to_plan_id === plan.id)
      ? scheduled
      : null;

  return (
    <>
      <SectionHeader title={name} />
      <SectionBody>
        <div className="px-[10px] pt-[8px] pb-[16px] flex flex-col gap-[4px]">
          <span className="text-[13px] text-muted-foreground">
            <span className="text-[28px] text-foreground font-medium">
              {price.amount}
            </span>{" "}
            {price.period}
          </span>
          {isCurrent && (
            <span className="text-[14px] text-primary">{t("Plan actual")}</span>
          )}
          {pending && (
            <span
              className={`text-[14px] ${isCurrent ? "text-muted-foreground" : "text-primary"}`}
            >
              {isCurrent &&
                `${t("Cambia a")} ${planName(pending.to_plan_id)} · `}
              {t("Desde el")} {changeDay(pending.effective_at)}
            </span>
          )}
        </div>

        {products?.map((product) => {
          const lines = planOffer(
            product,
            plan.plans_products.find((pp) => pp.product_id === product.id),
            tier?.tiers_products.find((tp) => tp.product_id === product.id),
            t,
          );
          if (!lines.length) return null;

          return (
            <SectionItem
              key={product.id}
              // Grows with its lines: h-auto! overrides SectionItem's own
              // h-[72px] whatever order the two land in.
              className="h-auto! min-h-[72px] py-[10px]"
              title={translateProductName(product.name, t)}
              description={
                <div className="flex flex-col gap-[2px] w-full whitespace-normal">
                  {lines.map((line) => (
                    <p key={line}>{line}</p>
                  ))}
                </div>
              }
              aside={
                <div className="p-[8px]">
                  <ProductIcon productId={product.id} />
                </div>
              }
            />
          );
        })}

        {/* An upgrade settles the plan in force: what it charges besides the
            new one, or takes off. The total is in the footer. */}
        {upgrade && !upgrade.blocked && upgrade.invoices_items.length > 1 && (
          <div className="mt-[8px] pt-[8px] border-t border-border">
            <InvoiceItems invoice={upgrade} />
          </div>
        )}
      </SectionBody>

      {pending ? (
        <SectionFooter>
          <PlanChangeError error={changePlan.error} />
          <Button
            type="button"
            className="secondary"
            onClick={() => current && changePlan.mutate(current.id)}
            loading={changePlan.isPending}
            disabled={!isOwner}
            disabledReason={t("Requiere permisos de propietario")}
          >
            {t("Cancelar el cambio")}
          </Button>
        </SectionFooter>
      ) : isCurrent ? null : isUpgrade ? (
        <SectionFooter>
          {upgrade?.blocked ? (
            <BlockedNote blocked={upgrade.blocked} />
          ) : (
            <>
              {upgrade && (
                <div className="text-[16px] text-foreground">
                  <AmountRow
                    label={t("Lo que pagás hoy")}
                    amount={money(upgrade.subtotal, upgrade.currency)}
                  />
                </div>
              )}
              <p className="hint">
                {isSaved
                  ? t(
                      "Se cobra ahora al medio de pago guardado y se renueva cada mes.",
                    )
                  : t(
                      "Empieza hoy y se renueva cada mes con el mismo medio de pago.",
                    )}
              </p>
              <CheckoutNote checkout={checkout} />
              <Button
                type="button"
                className="primary"
                onClick={() => checkout.mutate({ plan_id: plan.id })}
                loading={checkout.isPending}
                disabled={!isOwner}
                disabledReason={t("Requiere permisos de propietario")}
                // Nothing else is asked before it is charged.
                confirm={
                  isSaved && upgrade
                    ? `${t("¿Pagar")} ${money(upgrade.subtotal, upgrade.currency)}?`
                    : undefined
                }
              >
                {`${t("Mejorar a")} ${name}`}
              </Button>
            </>
          )}
        </SectionFooter>
      ) : (
        // A downgrade waits for the cycle's end, when its usage starts over.
        <SectionFooter>
          <PlanChangeError error={changePlan.error} />
          <Button
            type="button"
            className="primary"
            onClick={() => changePlan.mutate(plan.id)}
            loading={changePlan.isPending}
            disabled={!isOwner}
            disabledReason={t("Requiere permisos de propietario")}
            confirm={`${t("¿Cambiar el")} ${changeDay(subscription.cycle_end!)}?`}
          >
            {`${t("Cambiar a")} ${name}`}
          </Button>
        </SectionFooter>
      )}
    </>
  );
}

function PlanChangeError({ error }: { error: Error | null }) {
  const { translate: t } = useTranslation();
  if (!error) return null;

  return <FormError>{t("No se pudo cambiar el plan")}</FormError>;
}
