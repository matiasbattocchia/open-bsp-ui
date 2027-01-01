import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Banknote, Receipt } from "lucide-react";
import Button from "@/components/Button";
import FormError from "@/components/FormError";
import SectionBody from "@/components/SectionBody";
import SectionFooter from "@/components/SectionFooter";
import SectionHeader from "@/components/SectionHeader";
import SectionItem from "@/components/SectionItem";
import CheckoutNote from "@/components/billing/CheckoutNote";
import InvoiceItems, { AmountRow } from "@/components/billing/InvoiceItems";
import { countryName } from "@/components/billing/countries";
import {
  balanceDue,
  billedTo,
  billingDay,
  billingPeriod,
  invoiceStatus,
  isBeingCharged,
  money,
  paymentMethod,
  paymentStatus,
} from "@/components/billing/invoice";
import { useTranslation } from "@/hooks/useTranslation";
import { useCurrentAgent } from "@/queries/useAgents";
import {
  useAccount,
  useCheckout,
  useInvoices,
  useReissueInvoice,
} from "@/queries/useBilling";
import useBoundStore from "@/stores/useBoundStore";

export const Route = createFileRoute("/_auth/settings/billing/$invoiceId/")({
  component: InvoicePage,
});

/**
 * An invoice: who it is made out to, its lines and the payments made to it,
 * each a receipt. An owner pays an unpaid one, unless its charge is on its way;
 * and reissues it when the billing details changed after it was issued.
 */
function InvoicePage() {
  const { translate: t } = useTranslation();
  const language = useBoundStore((state) => state.ui.language);
  const navigate = useNavigate();
  const { invoiceId } = Route.useParams();
  const { data: invoices } = useInvoices();
  const { data: account } = useAccount();
  const { data: agent } = useCurrentAgent();
  const reissue = useReissueInvoice();
  const checkout = useCheckout();
  const invoice = invoices?.find((i) => i.id === invoiceId);

  if (!invoice) return <SectionHeader title={t("Factura")} />;

  const due = invoice.status === "issued" ? balanceDue(invoice) : 0;
  const replacement =
    invoice.replaced_by && invoices?.find((i) => i.id === invoice.replaced_by);
  // What reissuing changes is who the invoice is made out to, and a payment
  // made to it would go with it: only an unpaid one, made out to other
  // details than the account's.
  const canReissue =
    agent?.role === "owner" &&
    invoice.status === "issued" &&
    !invoice.payments.some((p) => p.status === "succeeded") &&
    !!account &&
    (account.name !== invoice.bill_to_name ||
      account.tax_id !== invoice.bill_to_tax_id ||
      account.country !== invoice.bill_to_country);

  return (
    <>
      <SectionHeader title={`${t("Factura")} ${invoice.number}`} />
      <SectionBody>
        <div className="px-[10px] pt-[8px] pb-[16px] flex flex-col gap-[4px]">
          <span className="text-[28px] text-foreground font-medium">
            {money(invoice.subtotal, invoice.currency)}
          </span>
          <span
            className={`text-[14px] ${due && !isBeingCharged(invoice) ? "text-primary" : "text-muted-foreground"}`}
          >
            {invoiceStatus(invoice, t)}
            {due > 0 &&
              due < invoice.subtotal &&
              ` · ${t("Saldo pendiente")} ${money(due, invoice.currency)}`}
          </span>
          <span className="text-[14px] text-muted-foreground">
            {[
              `${t("Emitida el")} ${billingDay(invoice.issued_at)}`,
              invoice.awaits_payment &&
                !invoice.ended_plan_id &&
                `${t("Vencimiento")} ${billingDay(invoice.due_on)}`,
              invoice.period_start &&
                invoice.period_end &&
                `${t("Período")} ${billingPeriod(invoice.period_start, invoice.period_end)}`,
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </div>

        {replacement && (
          <SectionItem
            title={`${t("Reemplazada por la factura")} ${replacement.number}`}
            description={billedTo(replacement, language)}
            aside={
              <div className="p-[8px]">
                <Receipt className="w-[24px] h-[24px] text-muted-foreground" />
              </div>
            }
            onClick={() =>
              navigate({
                to: "/settings/billing/$invoiceId",
                params: { invoiceId: replacement.id },
                hash: (prevHash) => prevHash!,
              })
            }
          />
        )}

        {invoice.bill_to_name && (
          <div className="px-[10px] pb-[16px]">
            <div className="label mb-[2px]!">{t("Facturada a")}</div>
            <div className="text-[16px] text-foreground break-words">
              {invoice.bill_to_name}
            </div>
            <div className="text-[14px] text-muted-foreground break-words">
              {[
                invoice.bill_to_tax_id,
                invoice.bill_to_country &&
                  countryName(invoice.bill_to_country, language),
              ]
                .filter(Boolean)
                .join(" · ")}
            </div>
          </div>
        )}

        <InvoiceItems invoice={invoice} />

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
              title={
                <AmountRow
                  label={paymentMethod(payment.method, t)}
                  amount={money(payment.amount, invoice.currency)}
                />
              }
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

      {agent?.role === "owner" && due > 0 && (
        <SectionFooter>
          {canReissue && (
            <>
              <p className="hint">
                {t(
                  "Los datos de facturación cambiaron después de emitirla. Reemitirla la anula y emite otra con los datos actuales, los mismos conceptos y un número nuevo.",
                )}
              </p>
              {reissue.error && (
                <FormError>{t("No se pudo reemitir la factura")}</FormError>
              )}
              <Button
                className="secondary"
                loading={reissue.isPending}
                confirm={t("Anular y reemitir")}
                onClick={() =>
                  reissue.mutate(invoice.id, {
                    onSuccess: (newId) =>
                      newId &&
                      navigate({
                        to: "/settings/billing/$invoiceId",
                        params: { invoiceId: newId },
                        hash: (prevHash) => prevHash!,
                        replace: true,
                      }),
                  })
                }
              >
                {t("Reemitir con los datos actuales")}
              </Button>
            </>
          )}
          {isBeingCharged(invoice) ? (
            <p className="hint">
              {t("Se cobra automáticamente al medio de pago guardado.")}
            </p>
          ) : (
            <>
              <p className="hint">
                {t("Las próximas facturas se cobran al mismo medio de pago.")}
              </p>
              <CheckoutNote checkout={checkout} />
              <Button
                className="primary"
                loading={checkout.isPending}
                onClick={() => checkout.mutate({ invoice_id: invoice.id })}
              >
                {`${t("Pagar")} ${money(due, invoice.currency)}`}
              </Button>
            </>
          )}
        </SectionFooter>
      )}
    </>
  );
}
