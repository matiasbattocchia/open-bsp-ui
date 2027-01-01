import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Building2, CalendarClock, Receipt } from "lucide-react";
import SectionBody from "@/components/SectionBody";
import SectionHeader from "@/components/SectionHeader";
import SectionItem from "@/components/SectionItem";
import {
  balanceDue,
  billingDay,
  invoiceStatus,
  isBeingCharged,
  money,
} from "@/components/billing/invoice";
import { useTranslation } from "@/hooks/useTranslation";
import {
  useAccount,
  useInvoices,
  useUpcomingInvoice,
} from "@/queries/useBilling";

export const Route = createFileRoute("/_auth/settings/billing/")({
  component: Billing,
});

/**
 * Who the invoices are made out to, where the current cycle's is heading, then
 * the invoices, newest first.
 */
function Billing() {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const { data: account } = useAccount();
  const { data: invoices } = useInvoices();
  const { data: upcoming } = useUpcomingInvoice();

  return (
    <>
      <SectionHeader title={t("Facturación")} />
      <SectionBody>
        {account && (
          <SectionItem
            title={account.name}
            description={
              account.email ?? t("Completá los datos de facturación")
            }
            aside={
              <div className="p-[8px]">
                <Building2 className="w-[24px] h-[24px] text-muted-foreground" />
              </div>
            }
            onClick={() =>
              navigate({
                to: "/settings/billing/account",
                hash: (prevHash) => prevHash!,
              })
            }
          />
        )}

        {upcoming && (
          <SectionItem
            title={t("Próxima factura")}
            description={`${billingDay(upcoming.period_end)} · ${money(upcoming.subtotal, upcoming.currency)}`}
            aside={
              <div className="p-[8px]">
                <CalendarClock className="w-[24px] h-[24px] text-muted-foreground" />
              </div>
            }
            onClick={() =>
              navigate({
                to: "/settings/billing/upcoming",
                hash: (prevHash) => prevHash!,
              })
            }
          />
        )}

        <div className="label px-[10px] pt-[16px] mb-0!">{t("Facturas")}</div>

        {invoices?.length === 0 && (
          <p className="px-[10px] py-[16px] text-[14px] text-muted-foreground">
            {t("Todavía no hay facturas")}
          </p>
        )}

        {invoices?.map((invoice) => {
          const due = invoice.status === "issued" ? balanceDue(invoice) : 0;
          const toPay = due > 0 && !isBeingCharged(invoice);

          return (
            <SectionItem
              key={invoice.id}
              title={`${t("Factura")} ${invoice.number}`}
              description={
                <span className="truncate">
                  {`${billingDay(invoice.issued_at)} · ${money(invoice.subtotal, invoice.currency)}`}
                  {" · "}
                  {/* What asks for the owner's action, in the primary color. */}
                  <span className={toPay ? "text-primary" : undefined}>
                    {due > 0 && due < invoice.subtotal
                      ? `${t("Saldo pendiente")} ${money(due, invoice.currency)}`
                      : invoiceStatus(invoice, t)}
                  </span>
                </span>
              }
              aside={
                <div
                  className={`p-[8px] rounded-full ${toPay ? "bg-primary/10" : ""}`}
                >
                  <Receipt
                    className={`w-[24px] h-[24px] ${toPay ? "text-primary" : "text-muted-foreground"}`}
                  />
                </div>
              }
              onClick={() =>
                navigate({
                  to: "/settings/billing/$invoiceId",
                  params: { invoiceId: invoice.id },
                  hash: (prevHash) => prevHash!,
                })
              }
            />
          );
        })}
      </SectionBody>
    </>
  );
}
