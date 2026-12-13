import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Building2, Receipt } from "lucide-react";
import SectionBody from "@/components/SectionBody";
import SectionHeader from "@/components/SectionHeader";
import SectionItem from "@/components/SectionItem";
import {
  balanceDue,
  billingDay,
  invoiceStatus,
  money,
} from "@/components/billing/invoice";
import { useTranslation } from "@/hooks/useTranslation";
import { useAccount, useInvoices } from "@/queries/useBilling";

export const Route = createFileRoute("/_auth/settings/billing/")({
  component: Billing,
});

/** Who the invoices are made out to, then the invoices, newest first. */
function Billing() {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const { data: account } = useAccount();
  const { data: invoices } = useInvoices();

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

        <div className="label px-[10px] pt-[16px] mb-0!">{t("Facturas")}</div>

        {invoices?.length === 0 && (
          <p className="px-[10px] py-[16px] text-[14px] text-muted-foreground">
            {t("Todavía no hay facturas")}
          </p>
        )}

        {invoices?.map((invoice) => {
          const due = invoice.status === "issued" ? balanceDue(invoice) : 0;

          return (
            <SectionItem
              key={invoice.id}
              title={`${t("Factura")} ${invoice.number}`}
              description={
                <span className="truncate">
                  {[
                    invoice.issued_at && billingDay(invoice.issued_at),
                    money(invoice.subtotal, invoice.currency),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  {" · "}
                  {/* What asks for the owner's action, in the primary color. */}
                  <span className={due ? "text-primary" : undefined}>
                    {due > 0 && due < invoice.subtotal
                      ? `${t("Saldo pendiente")} ${money(due, invoice.currency)}`
                      : invoiceStatus(invoice, t)}
                  </span>
                </span>
              }
              aside={
                <div
                  className={`p-[8px] rounded-full ${due ? "bg-primary/10" : ""}`}
                >
                  <Receipt
                    className={`w-[24px] h-[24px] ${due ? "text-primary" : "text-muted-foreground"}`}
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
