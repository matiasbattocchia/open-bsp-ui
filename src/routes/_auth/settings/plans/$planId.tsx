import { createFileRoute } from "@tanstack/react-router";
import Button from "@/components/Button";
import SectionBody from "@/components/SectionBody";
import SectionFooter from "@/components/SectionFooter";
import SectionHeader from "@/components/SectionHeader";
import SectionItem from "@/components/SectionItem";
import CheckoutNote from "@/components/billing/CheckoutNote";
import { money, outstanding } from "@/components/billing/invoice";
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
  functionStatus,
  useChangePlan,
  useCheckout,
  useInvoices,
  usePlans,
  useProducts,
  useScheduledPlanChange,
  useSubscription,
  useTiers,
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
  const { data: invoices } = useInvoices();
  const changePlan = useChangePlan();
  const checkout = useCheckout();

  const plan = plans?.find((p) => p.id === planId);
  if (!plan || !subscription) {
    return <SectionHeader title={t("Planes")} />;
  }

  const current = plans?.find((p) => p.id === subscription.plan_id);
  const isCurrent = plan.id === current?.id;
  const isUpgrade = plan.price > (current?.price ?? 0);
  // Moving off a free plan is paid upfront, with what is owed from before;
  // an upgrade between paid plans goes on the next invoice.
  const isCheckout = isUpgrade && !current?.price;
  const owed = outstanding(invoices ?? []);
  const tier = planTier(
    plan.min_tier,
    isCurrent || isUpgrade ? (subscription.tiers?.level ?? 0) : 0,
    tiers ?? [],
  );
  const name = planName(plan.id);
  const price = planPrice(plan, t);
  // A plan is money: the owner's call, like API keys and webhooks.
  const isOwner = agent?.role === "owner";
  // The change waiting for the 1st, when it is this page's to show: from the
  // current plan or to this one.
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
      ) : isCurrent ? null : isCheckout ? (
        <SectionFooter>
          <p className="hint">
            {t("Se renueva cada mes con el mismo medio de pago.")}
          </p>
          {owed > 0 && (
            <p className="hint">
              {`${t("Incluye lo que quedó sin pagar:")} ${money(owed, plan.currency)}`}
            </p>
          )}
          <CheckoutNote checkout={checkout} />
          <Button
            type="button"
            className="primary"
            onClick={() => checkout.mutate(plan.id)}
            loading={checkout.isPending}
            disabled={!isOwner}
            disabledReason={t("Requiere permisos de propietario")}
          >
            {`${t("Mejorar a")} ${name}`}
          </Button>
        </SectionFooter>
      ) : isUpgrade ? (
        <SectionFooter>
          <p className="hint">
            {t(
              "Empieza ahora. La diferencia por los días que quedan del período va en la próxima factura.",
            )}
          </p>
          <PlanChangeError error={changePlan.error} />
          <Button
            type="button"
            className="primary"
            onClick={() => changePlan.mutate(plan.id)}
            loading={changePlan.isPending}
            disabled={!isOwner}
            disabledReason={t("Requiere permisos de propietario")}
            confirm={t("¿Mejorar ahora?")}
          >
            {`${t("Mejorar a")} ${name}`}
          </Button>
        </SectionFooter>
      ) : (
        // A downgrade waits for the 1st, when the month's usage starts over.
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

  return (
    <FormError>
      {functionStatus(error) === 402
        ? t("Hay una factura sin pagar: pagala primero en Facturación.")
        : t("No se pudo cambiar el plan")}
    </FormError>
  );
}
