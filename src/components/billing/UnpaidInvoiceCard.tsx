import type { MouseEvent } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Receipt } from "lucide-react";
import NoticeCard from "@/components/NoticeCard";
import { balanceDue, money, outstanding } from "@/components/billing/invoice";
import { changeDay, planName } from "@/components/plans/plan";
import { useTranslation } from "@/hooks/useTranslation";
import { useCurrentAgent } from "@/queries/useAgents";
import {
  useInvoices,
  useSubscription,
  type Invoice,
} from "@/queries/useBilling";

/**
 * A warning card, shaped like a quota's, for an invoice its owners have to
 * pay: what is owed and until when, or, once its last day went by, that the
 * organization moved to the free plan for it, and all it owes. Every member
 * sees it; an owner pays from it, or goes back to the plan it lost, which pays
 * what is owed too.
 */
export default function UnpaidInvoiceCard({ invoice }: { invoice: Invoice }) {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const { data: agent } = useCurrentAgent();
  const { data: invoices } = useInvoices();
  const { data: subscription } = useSubscription();

  const isPaidPlan = (subscription?.plans?.price ?? 0) > 0;
  const lostPlanId = isPaidPlan ? null : invoice.ended_plan_id;

  const openInvoice = () =>
    navigate({
      to: "/settings/billing/$invoiceId",
      params: { invoiceId: invoice.id },
      hash: (prevHash) => prevHash!,
    });

  // The card itself opens the invoice.
  const openPlan = (event: MouseEvent) => {
    event.stopPropagation();
    void navigate({
      to: "/settings/plans/$planId",
      params: { planId: lostPlanId! },
      hash: (prevHash) => prevHash!,
    });
  };

  return (
    <NoticeCard
      className="bg-destructive/10"
      icon={<Receipt className="w-[24px] h-[24px] text-destructive" />}
      title={
        lostPlanId ? t("La organización pasó a Free") : t("Factura sin pagar")
      }
      actions={
        agent?.role === "owner" && (
          <>
            <button className="link">{t("Pagar")}</button>
            {lostPlanId && (
              <button onClick={openPlan} className="link">
                {`${t("Volver a")} ${planName(lostPlanId)}`}
              </button>
            )}
          </>
        )
      }
      onClick={() => void openInvoice()}
    >
      <p>
        {lostPlanId
          ? `${t("Quedó sin pagar:")} ${money(outstanding(invoices ?? []), invoice.currency)}`
          : `${t("Factura")} ${invoice.number}: ${money(balanceDue(invoice), invoice.currency)}`}
      </p>
      {!lostPlanId && (
        <p>
          {`${t("Pagala hasta el")} ${changeDay(invoice.due_on)}`}
          {isPaidPlan && ` ${t("o la organización pasa a Free")}`}
        </p>
      )}
    </NoticeCard>
  );
}
