import { createFileRoute } from "@tanstack/react-router";
import SectionBody from "@/components/SectionBody";
import SectionHeader from "@/components/SectionHeader";
import InvoiceItems from "@/components/billing/InvoiceItems";
import { billingDay, billingPeriod, money } from "@/components/billing/invoice";
import { useTranslation } from "@/hooks/useTranslation";
import { useUpcomingInvoice } from "@/queries/useBilling";

export const Route = createFileRoute("/_auth/settings/billing/upcoming")({
  component: UpcomingInvoice,
});

/** Where the current cycle's invoice is heading: its total and its lines. */
function UpcomingInvoice() {
  const { translate: t } = useTranslation();
  const { data: upcoming } = useUpcomingInvoice();

  return (
    <>
      <SectionHeader title={t("Próxima factura")} />
      {upcoming && (
        <SectionBody>
          <div className="px-[10px] pt-[8px] pb-[16px] flex flex-col gap-[4px]">
            <span className="text-[28px] text-foreground font-medium">
              {money(upcoming.subtotal, upcoming.currency)}
            </span>
            <span className="text-[14px] text-muted-foreground">
              {`${t("Se emite el")} ${billingDay(upcoming.period_end)} · ${t("Período")} ${billingPeriod(upcoming.period_start, upcoming.period_end)}`}
            </span>
            <span className="text-[14px] text-muted-foreground">
              {t(
                "Con lo usado hasta ahora: puede cambiar hasta que termine el período.",
              )}
            </span>
          </div>

          <InvoiceItems invoice={upcoming} />
        </SectionBody>
      )}
    </>
  );
}
