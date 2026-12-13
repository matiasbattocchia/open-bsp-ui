import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Receipt } from "lucide-react";
import SectionBody from "@/components/SectionBody";
import SectionHeader from "@/components/SectionHeader";
import SectionItem from "@/components/SectionItem";
import { countryName } from "@/components/billing/countries";
import {
  balanceDue,
  billingDay,
  invoiceStatus,
  money,
  paymentMethod,
  paymentStatus,
} from "@/components/billing/invoice";
import { useTranslation } from "@/hooks/useTranslation";
import { useAccount, useInvoices } from "@/queries/useBilling";
import useBoundStore from "@/stores/useBoundStore";

export const Route = createFileRoute(
  "/_auth/settings/billing/$invoiceId/$paymentId",
)({
  component: ReceiptPage,
});

/** A payment's receipt: what was paid, how, by whom, and for which invoice. */
function ReceiptPage() {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const language = useBoundStore((state) => state.ui.language);
  const { invoiceId, paymentId } = Route.useParams();
  const { data: invoices } = useInvoices();
  const { data: account } = useAccount();
  const invoice = invoices?.find((i) => i.id === invoiceId);
  const payment = invoice?.payments.find((p) => p.id === paymentId);

  if (!invoice || !payment) return <SectionHeader title={t("Recibo")} />;

  // Who paid: the payment's account, or else who the invoice is made out to.
  // The organization reads only the account it pays with now: one that paid
  // before goes unnamed.
  const payerId = payment.account_id ?? invoice.account_id;
  const payer = account && account.id === payerId ? account : null;
  const due = invoice.status === "issued" ? balanceDue(invoice) : 0;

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
          {payer &&
            field(
              t("Recibido de"),
              payer.name,
              [
                payer.tax_id,
                payer.country && countryName(payer.country, language),
              ]
                .filter(Boolean)
                .join(" · "),
            )}
        </div>

        <SectionItem
          title={`${t("Factura")} ${invoice.number}`}
          description={
            <span className={`truncate ${due ? "text-primary" : ""}`}>
              {due > 0 && due < invoice.subtotal
                ? `${t("Saldo pendiente")} ${money(due, invoice.currency)}`
                : invoiceStatus(invoice, t)}
            </span>
          }
          aside={
            <div className="p-[8px]">
              <Receipt className="w-[24px] h-[24px] text-muted-foreground" />
            </div>
          }
          onClick={() =>
            navigate({
              to: "/settings/billing/$invoiceId",
              params: { invoiceId },
              hash: (prevHash) => prevHash!,
            })
          }
        />
      </SectionBody>
    </>
  );
}
