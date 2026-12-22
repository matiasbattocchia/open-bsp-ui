import { BadgePercent, CreditCard } from "lucide-react";
import SectionItem from "@/components/SectionItem";
import {
  itemDetail,
  itemTitle,
  money,
  sortedItems,
} from "@/components/billing/invoice";
import { ProductIcon } from "@/components/usage/QuotaItem";
import { useTranslation } from "@/hooks/useTranslation";
import type { Invoice } from "@/queries/useBilling";

/** A row's amount on its right, as on a receipt. */
export function AmountRow({
  label,
  amount,
}: {
  label: string;
  amount: string;
}) {
  return (
    <div className="flex justify-between gap-[12px]">
      <span className="truncate">{label}</span>
      <span className="shrink-0">{amount}</span>
    </div>
  );
}

/** An invoice's lines, the ones of an upcoming one alike. */
export default function InvoiceItems({
  invoice,
}: {
  invoice: Pick<Invoice, "invoices_items" | "currency">;
}) {
  const { translate: t } = useTranslation();

  return sortedItems(invoice).map((item, index) => (
    <SectionItem
      key={index}
      title={
        <AmountRow
          label={itemTitle(item, t)}
          amount={money(item.amount, invoice.currency)}
        />
      }
      description={itemDetail(item, invoice.currency)}
      aside={
        <div className="p-[8px] text-muted-foreground">
          {item.product_id ? (
            <ProductIcon productId={item.product_id} />
          ) : item.type === "discount" ? (
            <BadgePercent className="w-[24px] h-[24px]" />
          ) : (
            <CreditCard className="w-[24px] h-[24px]" />
          )}
        </div>
      }
    />
  ));
}
