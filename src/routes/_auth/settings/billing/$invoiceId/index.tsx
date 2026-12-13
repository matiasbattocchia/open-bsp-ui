import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Banknote, CreditCard } from "lucide-react";
import SectionBody from "@/components/SectionBody";
import SectionHeader from "@/components/SectionHeader";
import SectionItem from "@/components/SectionItem";
import {
  balanceDue,
  billingDay,
  billingPeriod,
  invoiceStatus,
  itemDetail,
  itemTitle,
  money,
  paymentMethod,
  paymentStatus,
  sortedItems,
} from "@/components/billing/invoice";
import { ProductIcon } from "@/components/usage/QuotaItem";
import { useTranslation } from "@/hooks/useTranslation";
import { useInvoices } from "@/queries/useBilling";

export const Route = createFileRoute("/_auth/settings/billing/$invoiceId/")({
  component: InvoicePage,
});

/** An invoice's lines and the payments made to it, each a receipt. */
function InvoicePage() {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const { invoiceId } = Route.useParams();
  const { data: invoices } = useInvoices();
  const invoice = invoices?.find((i) => i.id === invoiceId);

  if (!invoice) return <SectionHeader title={t("Factura")} />;

  const due = invoice.status === "issued" ? balanceDue(invoice) : 0;
  // A row's amount on its right, as on a receipt.
  const row = (label: string, amount: string) => (
    <div className="flex justify-between gap-[12px]">
      <span className="truncate">{label}</span>
      <span className="shrink-0">{amount}</span>
    </div>
  );

  return (
    <>
      <SectionHeader title={`${t("Factura")} ${invoice.number}`} />
      <SectionBody>
        <div className="px-[10px] pt-[8px] pb-[16px] flex flex-col gap-[4px]">
          <span className="text-[28px] text-foreground font-medium">
            {money(invoice.subtotal, invoice.currency)}
          </span>
          <span
            className={`text-[14px] ${due ? "text-primary" : "text-muted-foreground"}`}
          >
            {invoiceStatus(invoice, t)}
            {due > 0 &&
              due < invoice.subtotal &&
              ` · ${t("Saldo pendiente")} ${money(due, invoice.currency)}`}
          </span>
          <span className="text-[14px] text-muted-foreground">
            {[
              invoice.issued_at &&
                `${t("Emitida el")} ${billingDay(invoice.issued_at)}`,
              invoice.period_start &&
                invoice.period_end &&
                `${t("Período")} ${billingPeriod(invoice.period_start, invoice.period_end)}`,
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </div>

        {sortedItems(invoice).map((item) => (
          <SectionItem
            key={item.id}
            title={row(
              itemTitle(item, t),
              money(item.amount, invoice.currency),
            )}
            description={itemDetail(item, invoice.currency)}
            aside={
              <div className="p-[8px] text-muted-foreground">
                {item.product_id ? (
                  <ProductIcon productId={item.product_id} />
                ) : (
                  <CreditCard className="w-[24px] h-[24px]" />
                )}
              </div>
            }
          />
        ))}

        <div className="label px-[10px] pt-[16px] mb-0!">{t("Pagos")}</div>

        {invoice.payments.length === 0 && (
          <p className="px-[10px] py-[16px] text-[14px] text-muted-foreground">
            {t("Todavía no hay pagos")}
          </p>
        )}

        {[...invoice.payments]
          .sort((a, b) => a.created_at.localeCompare(b.created_at))
          .map((payment) => (
            <SectionItem
              key={payment.id}
              title={row(
                paymentMethod(payment.method, t),
                money(payment.amount, invoice.currency),
              )}
              description={[
                billingDay(payment.created_at),
                paymentStatus(payment, t),
                payment.external_id,
              ]
                .filter(Boolean)
                .join(" · ")}
              aside={
                <div className="p-[8px]">
                  <Banknote className="w-[24px] h-[24px] text-muted-foreground" />
                </div>
              }
              onClick={() =>
                navigate({
                  to: "/settings/billing/$invoiceId/$paymentId",
                  params: { invoiceId, paymentId: payment.id },
                  hash: (prevHash) => prevHash!,
                })
              }
            />
          ))}
      </SectionBody>
    </>
  );
}
