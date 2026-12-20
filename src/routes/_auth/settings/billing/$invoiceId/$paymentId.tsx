import { createFileRoute } from "@tanstack/react-router";
import SectionBody from "@/components/SectionBody";
import SectionHeader from "@/components/SectionHeader";
import { countryName } from "@/components/billing/countries";
import {
  billingDay,
  money,
  paymentMethod,
  paymentStatus,
} from "@/components/billing/invoice";
import { useTranslation } from "@/hooks/useTranslation";
import { useInvoices } from "@/queries/useBilling";
import useBoundStore from "@/stores/useBoundStore";

export const Route = createFileRoute(
  "/_auth/settings/billing/$invoiceId/$paymentId",
)({
  component: ReceiptPage,
});

/** A payment's receipt: what was paid, how and by whom. */
function ReceiptPage() {
  const { translate: t } = useTranslation();
  const language = useBoundStore((state) => state.ui.language);
  const { invoiceId, paymentId } = Route.useParams();
  const { data: invoices } = useInvoices();
  const invoice = invoices?.find((i) => i.id === invoiceId);
  const payment = invoice?.payments.find((p) => p.id === paymentId);

  if (!invoice || !payment) return <SectionHeader title={t("Recibo")} />;

  const field = (
    label: string,
    value: string | null | undefined,
    detail?: string,
  ) =>
    value && (
      <div>
        <div className="label mb-[2px]!">{label}</div>
        <div className="text-[16px] text-foreground break-words">{value}</div>
        {detail && (
          <div className="text-[14px] text-muted-foreground break-words">
            {detail}
          </div>
        )}
      </div>
    );

  return (
    <>
      <SectionHeader title={t("Recibo")} />
      <SectionBody>
        <div className="px-[10px] pt-[8px] pb-[16px] flex flex-col gap-[4px]">
          <span className="text-[28px] text-foreground font-medium">
            {money(payment.amount, invoice.currency)}
          </span>
          <span className="text-[14px] text-muted-foreground">
            {`${paymentStatus(payment, t)} · ${billingDay(payment.created_at)}`}
          </span>
        </div>

        <div className="px-[10px] pb-[16px] flex flex-col gap-[16px]">
          {field(t("Medio de pago"), paymentMethod(payment.method, t))}
          {field(t("Referencia"), payment.external_id)}
          {/* Whom the invoice it pays was made out to. */}
          {field(
            t("Recibido de"),
            invoice.bill_to_name,
            [
              invoice.bill_to_tax_id,
              invoice.bill_to_country &&
                countryName(invoice.bill_to_country, language),
            ]
              .filter(Boolean)
              .join(" · "),
          )}
        </div>
      </SectionBody>
    </>
  );
}
